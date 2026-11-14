import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import { cachedLoad, loadDaily, loadFasting, loadHijriCalendar } from "../offline";
import {
Card, ErrorState, GhostButton, Loading, SectionTitle, useApp,
} from "../shared";

const HIJRI_MONTHS = [
  "Muharram", "Safar", "Rabi' al-Awwal", "Rabi' al-Thani", "Jumada al-Ula",
  "Jumada al-Akhirah", "Rajab", "Sha'ban", "Ramadan", "Shawwal",
  "Dhul-Qa'dah", "Dhul-Hijjah",
];

export function CalendarView() {
  const { prefs, savePrefs } = useApp();
  const daily = useQuery({ queryKey: ["daily"], queryFn: () => loadDaily() });
  const todayHijri = daily.data?.hijri;
  const [year, setYear] = useState<number | null>(null);
  const [month, setMonth] = useState<number | null>(null);
  const hy = year ?? (todayHijri ? Number(todayHijri.year) : 1448);
  const hm = month ?? (todayHijri?.monthNumber || 1);

  const cal = useQuery({
    queryKey: ["hijri-cal", hy, hm, prefs.city, prefs.method],
    queryFn: () => loadHijriCalendar(hy, hm),
    enabled: daily.isSuccess,
  });
  const constants = useQuery({ queryKey: ["constants"], queryFn: () => cachedLoad("constants", () => api.getConstants({})) });

  const step = (delta: number) => {
    let y = hy; let m = hm + delta;
    if (m < 1) { m = 12; y -= 1; }
    if (m > 12) { m = 1; y += 1; }
    setYear(y); setMonth(m);
  };

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex items-center justify-between gap-2">
          <button type="button" aria-label="Previous Hijri month" onClick={() => step(-1)} className="rounded-full border border-[var(--border)] px-3 py-2 text-[var(--text)]">←</button>
          <div className="text-center">
            <h2 className="font-display text-xl font-bold text-[var(--text)]">
              {cal.data?.monthEn || HIJRI_MONTHS[hm - 1]} {hy} AH
            </h2>
            {cal.data?.monthAr && <p className="font-arabic text-lg text-[var(--accent-bright)]">{cal.data.monthAr}</p>}
            {todayHijri && (
              <p className="text-sm text-[var(--dim)]">
                Today: {todayHijri.day} {todayHijri.monthEn} {todayHijri.year} AH
                {prefs.hijriAdjust !== 0 && ` (adjustment ${prefs.hijriAdjust > 0 ? "+" : ""}${prefs.hijriAdjust} applied in your settings)`}
              </p>
            )}
          </div>
          <button type="button" aria-label="Next Hijri month" onClick={() => step(1)} className="rounded-full border border-[var(--border)] px-3 py-2 text-[var(--text)]">→</button>
        </div>
        <label className="mt-3 flex items-center justify-center gap-2 text-sm text-[var(--text)]">
          Hijri date adjustment
          <select
            aria-label="Hijri date adjustment in days"
            value={prefs.hijriAdjust}
            onChange={(e) => savePrefs({ ...prefs, hijriAdjust: Number(e.target.value) })}
            className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[var(--text)]"
          >
            {[-2, -1, 0, 1, 2].map((v) => (
              <option key={v} value={v}>{v > 0 ? `+${v}` : v} day{v === 0 ? "s" : ""}</option>
            ))}
          </select>
        </label>
      </Card>

      {cal.isPending && <Loading />}
      {cal.error && <ErrorState onRetry={() => cal.refetch()} />}
      {cal.data && (
        <div className="grid grid-cols-7 gap-1" role="grid" aria-label={`${cal.data.monthEn} ${hy} Hijri calendar`}>
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
            <div key={d} className="py-1 text-center text-xs font-semibold text-[var(--dim)]">{d}</div>
          ))}
          {(() => {
            const first = cal.data.days[0];
            const lead = first ? new Date(`${first.gregorianDate.split("-").reverse().join("-")}T00:00:00`).getDay() : 0;
            return Array.from({ length: lead }, (_, i) => <div key={`pad-${i}`} />);
          })()}
          {cal.data.days.map((d) => {
            const isToday = todayHijri && d.hijriDate === todayHijri.date;
            return (
              <div
                key={d.hijriDate}
                className={`rounded-lg border px-1 py-2 text-center ${
                  isToday ? "border-[var(--accent)] bg-[var(--surface-2)]" : "border-[var(--border)] bg-[var(--surface)]"
                }`}
                title={`${d.gregorianReadable}${d.holiday ? ` — ${d.holiday}` : ""}`}
              >
                <div className={`font-bold ${isToday ? "text-[var(--accent-bright)]" : "text-[var(--text)]"}`}>{d.hijriDay}</div>
                <div className="text-[10px] leading-tight text-[var(--dim)]">{d.gregorianDate.slice(0, 5)}</div>
                {d.holiday && <div className="text-[10px] leading-tight text-[var(--accent-bright)]">★</div>}
              </div>
            );
          })}
        </div>
      )}

      <Card>
        <SectionTitle>Important Islamic dates — {hy} AH</SectionTitle>
        <OccasionList hijriYear={hy} occasions={constants.data?.occasions ?? []} />
      </Card>
      <p className="text-center text-xs text-[var(--dim)]">
        Calendar and conversions by the Aladhan API (Umm al-Qura based HJCoSA method). Local moon sighting may differ by a day — follow your local announcements for Ramadan and Eid.
      </p>
    </div>
  );
}

function OccasionList({ hijriYear, occasions }: { hijriYear: number; occasions: { name: string; month: number; day: number; note: string }[] }) {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? occasions : occasions.slice(0, 5);
  return (
    <div>
      <ul className="divide-y divide-[var(--border)]">
        {shown.map((o) => (
          <OccasionRow key={o.name} hijriYear={hijriYear} occasion={o} />
        ))}
      </ul>
      {occasions.length > 5 && (
        <button type="button" onClick={() => setExpanded((e) => !e)} className="mt-2 text-sm text-[var(--accent-bright)] underline">
          {expanded ? "Show fewer" : `Show all ${occasions.length} occasions`}
        </button>
      )}
    </div>
  );
}

function OccasionRow({ hijriYear, occasion }: { hijriYear: number; occasion: { name: string; month: number; day: number; note: string } }) {
  const hijriDate = `${String(occasion.day).padStart(2, "0")}-${String(occasion.month).padStart(2, "0")}-${hijriYear}`;
  const conv = useQuery({
    queryKey: ["h2g", hijriDate],
    queryFn: () => cachedLoad(`convert:${hijriDate}`, () => api.convertHijri({ hijriDate })),
  });
  return (
    <li className="flex items-center justify-between gap-3 py-2">
      <div>
        <p className="font-medium text-[var(--text)]">{occasion.name}</p>
        <p className="text-xs text-[var(--dim)]">{occasion.note}</p>
      </div>
      <div className="text-end">
        <p className="text-sm font-semibold text-[var(--accent-bright)]">{occasion.day} {HIJRI_MONTHS[occasion.month - 1]}</p>
        <p className="text-xs text-[var(--dim)]">{conv.data ? conv.data.gregorianReadable : conv.isPending ? "…" : ""}</p>
      </div>
    </li>
  );
}

export function RamadanView() {
  const { prefs, go } = useApp();
  const daily = useQuery({ queryKey: ["daily"], queryFn: () => loadDaily() });
  const pubSettings = useQuery({ queryKey: ["public-settings"], queryFn: () => cachedLoad("public-settings", () => api.getPublicSettings({})) });
  const hijri = daily.data?.hijri;
  const hijriYear = hijri ? Number(hijri.year) : 1448;
  const isRamadan = hijri?.monthNumber === 9;

  const cal = useQuery({
    queryKey: ["hijri-cal", hijriYear, 9, prefs.city, prefs.method],
    queryFn: () => loadHijriCalendar(hijriYear, 9),
  });

  const dayKeys = useMemo(
    () => (cal.data?.days ?? []).map((d) => d.gregorianDate.split("-").reverse().join("-")),
    [cal.data],
  );
  const fasting = useQuery({
    queryKey: ["fasting", dayKeys.join(",")],
    queryFn: () => loadFasting(dayKeys),
    enabled: dayKeys.length > 0,
  });
  const keptMap = useMemo(() => {
    const m = new Map<string, boolean>();
    for (const e of fasting.data?.entries ?? []) m.set(e.day, e.kept);
    return m;
  }, [fasting.data]);

  const setFast = (dayIso: string, kept: boolean) => {
    void api.setFasting({ day: dayIso, kept }).then(() => fasting.refetch());
  };

  const keptCount = [...keptMap.values()].filter(Boolean).length;

  return (
    <div className="space-y-4">
      <div className="geo-pattern rounded-[var(--radius)] border border-[var(--accent)] bg-[var(--emerald)] p-5 text-center">
        <p className="font-arabic text-3xl text-[#e7c65a]">رَمَضَان</p>
        <h2 className="font-display mt-1 text-2xl font-bold text-[#f3ecd9]">
          Ramadan {hijriYear} AH {isRamadan ? "— in progress" : ""}
        </h2>
        {daily.data?.prayers && (
          <p className="mt-1 text-sm text-[#f3ecd9]">
            Today — Sehri ends (Fajr): {daily.data.prayers.timings["Fajr"]} · Iftar (Maghrib): {daily.data.prayers.timings["Maghrib"]}
          </p>
        )}
        {keptCount > 0 && <p className="mt-1 text-sm text-[#e7c65a]">Fasts kept so far: {keptCount}</p>}
      </div>

      <Card>
        <SectionTitle>Ramadan duas &amp; notes</SectionTitle>
        <ul className="list-disc space-y-2 ps-5 text-sm leading-relaxed text-[var(--text)]">
          <li>
            <span className="font-medium">Dua at iftar:</span>{" "}
            <span dir="rtl" lang="ar" className="font-arabic text-lg">ذَهَبَ الظَّمَأُ وَابْتَلَّتِ الْعُرُوقُ وَثَبَتَ الْأَجْرُ إِنْ شَاءَ اللَّهُ</span>
            <span className="block text-[var(--dim)]">
              “The thirst has gone, the veins are moistened, and the reward is confirmed, if Allah wills.” (Sunan Abu Dawud 2357)
            </span>
          </li>
          <li>
            <span className="font-medium">Laylatul Qadr</span> is sought in the odd nights of the last ten nights of
            Ramadan (Sahih al-Bukhari 2017). The dua taught for it:{" "}
            <span dir="rtl" lang="ar" className="font-arabic text-lg">اللَّهُمَّ إِنَّكَ عَفُوٌّ تُحِبُّ الْعَفْوَ فَاعْفُ عَنِّي</span>
            <span className="block text-[var(--dim)]">
              “O Allah, You are Pardoning and You love pardon, so pardon me.” (Jami' at-Tirmidhi 3513)
            </span>
          </li>
          <li>Sehri (suhoor) time ends at Fajr; Iftar is at Maghrib — both shown daily from your location's prayer times.</li>
        </ul>
        {pubSettings.data?.ramadanNote && (
          <p className="mt-3 rounded-lg border border-[var(--accent)] bg-[var(--surface-2)] px-3 py-2 text-sm leading-relaxed text-[var(--text)]">
            {pubSettings.data.ramadanNote}
          </p>
        )}
        {pubSettings.data?.qadrNote && (
          <p className="mt-2 rounded-lg border border-[var(--border)] px-3 py-2 text-sm leading-relaxed text-[var(--text)]">
            <span className="font-medium">Laylatul Qadr:</span> {pubSettings.data.qadrNote}
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <GhostButton onClick={() => go({ view: "duas", duaCategory: "Morning Azkar" })}>Ramadan azkar</GhostButton>
          <GhostButton onClick={() => go({ view: "calendar" })}>Open calendar</GhostButton>
        </div>
      </Card>

      <Card>
        <SectionTitle>Fasting tracker — Ramadan {hijriYear}</SectionTitle>
        <p className="mb-3 text-sm text-[var(--dim)]">
          Tap a day to mark whether you kept the fast. Days are the Gregorian dates of Ramadan this year for {prefs.city}.
        </p>
        {cal.isPending && <Loading />}
        {cal.error && <ErrorState onRetry={() => cal.refetch()} />}
        {cal.data && (
          <div className="grid grid-cols-5 gap-2 sm:grid-cols-6">
            {cal.data.days.map((d, i) => {
              const iso = d.gregorianDate.split("-").reverse().join("-");
              const kept = keptMap.get(iso);
              return (
                <button
                  key={d.hijriDate}
                  type="button"
                  aria-pressed={kept === true}
                  aria-label={`Ramadan day ${i + 1}, ${d.gregorianReadable}, fast ${kept === true ? "kept" : kept === false ? "missed" : "not marked"}`}
                  onClick={() => setFast(iso, kept === undefined ? true : !kept)}
                  className={`rounded-lg border px-1 py-2 text-center ${
                    kept === true
                      ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]"
                      : kept === false
                        ? "border-[var(--danger)] text-[var(--danger)]"
                        : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
                  }`}
                >
                  <span className="block text-base font-bold">{i + 1}</span>
                  <span className="block text-[10px] opacity-80">{d.gregorianDate.slice(0, 5)}</span>
                  <span className="block text-[10px]">{kept === true ? "Kept ✓" : kept === false ? "Missed" : "—"}</span>
                </button>
              );
            })}
          </div>
        )}
        <p className="mt-2 text-xs text-[var(--dim)]">Tap a day to mark the fast as kept; tap a kept day to change it to missed, and tap again to switch back.</p>
      </Card>
    </div>
  );
}
