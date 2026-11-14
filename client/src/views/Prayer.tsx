import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { loadMonthlyPrayers, loadPrayerTimes } from "../offline";
import {
Card, ErrorState, GhostButton, Loading, SectionTitle, formatCountdown,
nextPrayer, prayerLabel, useApp, useNow, PRAYER_ORDER,
} from "../shared";

export function PrayerView() {
  const { t, prefs, go } = useApp();
  const now = useNow(1000);
  const [tab, setTab] = useState<"today" | "monthly">("today");
  const today = useQuery({ queryKey: ["prayers", prefs.city, prefs.method, prefs.school, prefs.useCoords, prefs.latitude], queryFn: () => loadPrayerTimes() });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <GhostButton active={tab === "today"} onClick={() => setTab("today")}>{t.today}</GhostButton>
        <GhostButton active={tab === "monthly"} onClick={() => setTab("monthly")}>Monthly Timetable</GhostButton>
        <GhostButton onClick={() => go({ view: "settings" })}>Location &amp; Method ⚙</GhostButton>
      </div>

      {tab === "today" && (
        <>
          {today.isPending && <Loading />}
          {today.error && <ErrorState onRetry={() => today.refetch()} />}
          {today.data && (
            <>
              <Card>
                <div className="text-center">
                  <p className="text-sm text-[var(--dim)]">
                    {today.data.weekdayEn}, {today.data.gregorianReadable} · {prefs.city}, {prefs.country}
                  </p>
                  <p className="mt-1 font-medium text-[var(--accent-bright)]">
                    {today.data.hijri.day} {today.data.hijri.monthEn} {today.data.hijri.year} AH
                    <span className="font-arabic"> · {today.data.hijri.monthAr}</span>
                  </p>
                  {(() => {
                    const next = nextPrayer(today.data.timings, now);
                    return next ? (
                      <p className="mt-3">
                        <span className="text-sm text-[var(--dim)]">{t.nextPrayer}: </span>
                        <span className="font-display text-2xl font-bold text-[var(--text)]">{prayerLabel(next.name, t)}</span>
                        <span className="block text-3xl font-bold tabular-nums text-[var(--accent-bright)]">
                          {formatCountdown(next.target, now)}
                        </span>
                      </p>
                    ) : null;
                  })()}
                </div>
              </Card>
              <ul className="divide-y divide-[var(--border)] rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
                {PRAYER_ORDER.map((name) => {
                  const next = nextPrayer(today.data!.timings, now);
                  const active = next?.name === name && !next.tomorrow;
                  const mins = (() => {
                    const v = today.data!.timings[name];
                    if (!v) return null;
                    const [h = 0, m = 0] = v.split(":").map(Number);
                    return h * 60 + m;
                  })();
                  const passed = mins != null && mins <= now.getHours() * 60 + now.getMinutes();
                  return (
                    <li key={name} className={`flex items-center justify-between px-4 py-3 ${active ? "bg-[var(--surface-2)]" : ""}`}>
                      <span className={`font-medium ${active ? "text-[var(--accent-bright)]" : "text-[var(--text)]"}`}>
                        {prayerLabel(name, t)} <span className="text-xs text-[var(--dim)]">({name})</span>
                      </span>
                      <span className={`text-lg font-semibold tabular-nums ${passed && !active ? "text-[var(--dim)]" : "text-[var(--text)]"}`}>
                        {today.data!.timings[name] ?? "—"}
                        {active && <span className="ms-2 rounded-full bg-[var(--accent)] px-2 py-0.5 text-xs font-bold text-[var(--accent-ink)]">NEXT</span>}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <p className="text-center text-xs text-[var(--dim)]">
                {today.data.methodName} · Asr: {prefs.school === 1 ? "Hanafi" : "Standard (Shafi'i, Maliki, Hanbali)"} · Timezone {today.data.timezone} · Times by Aladhan API
              </p>
              <Card>
                <SectionTitle>Prayer reminders</SectionTitle>
                <p className="text-sm text-[var(--dim)]">
                  Reminder preferences are in Settings. While this app is open, the countdown above always shows the
                  next prayer; enable “Prayer reminders” in Settings to also get a browser notification at prayer time
                  (browser support varies, and notifications only fire while the app is open in this browser).
                </p>
              </Card>
            </>
          )}
        </>
      )}

      {tab === "monthly" && <MonthlyTable />}
    </div>
  );
}

function MonthlyTable() {
  const { prefs } = useApp();
  const base = new Date();
  const [offset, setOffset] = useState(0);
  const view = new Date(base.getFullYear(), base.getMonth() + offset, 1);
  const year = view.getFullYear();
  const month = view.getMonth() + 1;
  const data = useQuery({
    queryKey: ["monthly", year, month, prefs.city, prefs.method, prefs.school, prefs.useCoords, prefs.latitude],
    queryFn: () => loadMonthlyPrayers(year, month),
  });
  const todayStr = `${String(base.getDate()).padStart(2, "0")}-${String(base.getMonth() + 1).padStart(2, "0")}-${base.getFullYear()}`;
  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <button type="button" aria-label="Previous month" onClick={() => setOffset((o) => o - 1)} className="rounded-full border border-[var(--border)] px-3 py-2 text-[var(--text)]">←</button>
        <h3 className="font-display text-lg font-bold text-[var(--text)]">
          {view.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
        </h3>
        <button type="button" aria-label="Next month" onClick={() => setOffset((o) => o + 1)} className="rounded-full border border-[var(--border)] px-3 py-2 text-[var(--text)]">→</button>
      </div>
      {data.isPending && <Loading />}
      {data.error && <ErrorState onRetry={() => data.refetch()} />}
      {data.data && (
        <div className="space-y-2">
          {data.data.days.map((d) => {
            const isToday = d.gregorianDate === todayStr;
            return (
              <div
                key={d.gregorianDate}
                className={`rounded-[var(--radius)] border px-3 py-2 ${
                  isToday ? "border-[var(--accent)] bg-[var(--surface-2)]" : "border-[var(--border)] bg-[var(--surface)]"
                }`}
              >
                <div className="mb-1 flex items-baseline justify-between">
                  <span className="font-semibold text-[var(--text)]">{d.gregorianDay} {d.gregorianDate.slice(3)}</span>
                  <span className="text-xs text-[var(--accent-bright)]">{d.hijriDay} {d.hijriMonthEn}</span>
                </div>
                <div className="grid grid-cols-3 gap-x-2 gap-y-1 text-sm tabular-nums text-[var(--text)] sm:grid-cols-6">
                  {PRAYER_ORDER.map((p) => (
                    <span key={p} className="flex justify-between gap-1 sm:flex-col sm:justify-start">
                      <span className="text-xs text-[var(--dim)]">{p}</span>
                      <span>{d.timings[p] ?? "—"}</span>
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
