import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, type ApiResponse } from "../api";
import { cachedLoad, loadDaily, loadPrayerTimes } from "../offline";
import {
BookmarkButton, Card, ErrorState, Loading, SectionTitle, dayProgress,
formatCountdown, nextPrayer, prayerLabel, useApp, useNow, PRAYER_ORDER,
} from "../shared";
import heroImg from "../assets/hero.webp";

type Daily = ApiResponse<typeof api, "getDailyContent">;

const QUICK: { view: string; icon: string; key: "quran" | "qibla" | "tasbeeh" | "hadith" | "names" | "calendar" | "ramadan" | "zakat" }[] = [
  { view: "quran", icon: "📖", key: "quran" },
  { view: "qibla", icon: "🧭", key: "qibla" },
  { view: "tasbeeh", icon: "📿", key: "tasbeeh" },
  { view: "hadith", icon: "📜", key: "hadith" },
  { view: "names", icon: "✦", key: "names" },
  { view: "calendar", icon: "🌙", key: "calendar" },
  { view: "ramadan", icon: "🌙", key: "ramadan" },
  { view: "zakat", icon: "⚖", key: "zakat" },
];

export function HomeView() {
  const { go, t, prefs } = useApp();
  const now = useNow(1000);
  const daily = useQuery({ queryKey: ["daily"], queryFn: () => loadDaily(), retry: 1 });
  // The home screen must never be held hostage by the daily-content call:
  // if it fails (or returns without prayer times), the standalone
  // prayer-times call — a separate, simpler request — still fills in the
  // countdown, the prayer list and the Hijri date, and only the daily
  // cards are missing. Previously any daily failure replaced the whole
  // home screen with an error, which read as "the app doesn't work".
  const needFallback = daily.isError || (daily.data != null && !daily.data.prayers);
  const fallbackPrayers = useQuery({
    queryKey: ["prayers"],
    queryFn: () => loadPrayerTimes(),
    enabled: needFallback,
    retry: 1,
  });
  const pubSettings = useQuery({ queryKey: ["public-settings"], queryFn: () => cachedLoad("public-settings", () => api.getPublicSettings({})) });
  const [noticeDismissed, setNoticeDismissed] = useState<string>(() => {
    try { return localStorage.getItem("noor-notice-dismissed") ?? ""; } catch { return ""; }
  });
  const articles = useQuery({ queryKey: ["articles"], queryFn: () => cachedLoad("articles", () => api.listArticles({})) });
  const videos = useQuery({ queryKey: ["videos"], queryFn: () => cachedLoad("videos", () => api.listVideos({})) });
  const progress = useQuery({ queryKey: ["progress"], queryFn: () => cachedLoad("progress", () => api.getProgress({})) });
  const surahList = useQuery({ queryKey: ["surah-list"], queryFn: () => cachedLoad("surah-list", () => api.getSurahList({})) });

  if (daily.isPending) return <Loading />;
  if (!daily.data && fallbackPrayers.isPending && needFallback) return <Loading />;
  if (!daily.data && !fallbackPrayers.data) {
    return (
      <ErrorState
        onRetry={() => {
          void daily.refetch();
          void fallbackPrayers.refetch();
        }}
      />
    );
  }
  const baseDaily: Daily = daily.data ?? {
    day: "",
    ayah: null,
    hadith: null,
    dua: null,
    hijri: fallbackPrayers.data!.hijri,
    prayers: fallbackPrayers.data!,
    computedAt: "",
  };
  // Daily payload arrived but its prayer-times part failed: fill it (and a
  // missing Hijri date) from the standalone prayer-times call.
  const d: Daily = baseDaily.prayers
    ? baseDaily
    : {
        ...baseDaily,
        prayers: fallbackPrayers.data ?? null,
        hijri: baseDaily.hijri ?? fallbackPrayers.data?.hijri ?? null,
      };
  const timings = d.prayers?.timings ?? {};
  const next = d.prayers ? nextPrayer(timings, now) : null;
  const progressPct = d.prayers ? Math.round(dayProgress(timings, now) * 100) : 0;
  const isRamadan = d.hijri?.monthNumber === 9;

  return (
    <div className="space-y-5">
      {/* Hero */}
      <div className="relative overflow-hidden rounded-[var(--radius)] border border-[var(--border)]">
        <img src={heroImg} alt="" className="h-44 w-full object-cover sm:h-56" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#06231a]/95 via-[#06231a]/35 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-4">
          <p className="font-arabic text-2xl text-[#e7c65a]">السَّلَامُ عَلَيْكُمْ</p>
          <p className="text-sm text-[#f3ecd9]/90">{t.greeting} — {prefs.city}, {prefs.country}</p>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-[#f3ecd9]">
            <span>{d.prayers?.gregorianReadable ?? ""}</span>
            {d.hijri && (
              <span className="font-medium text-[#e7c65a]">
                {d.hijri.day} {d.hijri.monthEn} {d.hijri.year} AH
              </span>
            )}
          </div>
        </div>
      </div>

      {pubSettings.data?.banner ? (
        <div className="geo-pattern rounded-[var(--radius)] border border-[var(--accent)] bg-[var(--surface-2)] px-4 py-3 text-center text-sm font-medium text-[var(--text)]">
          {pubSettings.data.banner}
        </div>
      ) : null}
      {pubSettings.data?.announcement ? (
        <p className="text-center text-sm text-[var(--dim)]">{pubSettings.data.announcement}</p>
      ) : null}
      {pubSettings.data?.maintenanceNote ? (
        <p role="status" className="rounded-[var(--radius)] border border-[var(--danger)] bg-[var(--surface)] px-4 py-2 text-center text-sm text-[var(--text)]">
          ⚠ {pubSettings.data.maintenanceNote}
        </p>
      ) : null}
      {(pubSettings.data?.announcements ?? []).map((a) => (
        <div key={a.id} className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
          {a.title && <p className="font-display font-bold text-[var(--accent-bright)]">{a.title}</p>}
          <p className="text-sm leading-relaxed text-[var(--text)]">{a.body}</p>
        </div>
      ))}
      {pubSettings.data?.notice && pubSettings.data.notice.id !== noticeDismissed && (
        <div className="rounded-[var(--radius)] border border-[var(--accent)] bg-[var(--emerald)] px-4 py-3" role="status">
          <div className="flex items-start justify-between gap-3">
            <div>
              {pubSettings.data.notice.title && (
                <p className="font-display font-bold text-[#e7c65a]">📢 {pubSettings.data.notice.title}</p>
              )}
              <p className="text-sm leading-relaxed text-[#f3ecd9]">{pubSettings.data.notice.body}</p>
            </div>
            <button
              type="button"
              aria-label="Dismiss notice"
              onClick={() => {
                const id = pubSettings.data!.notice!.id;
                setNoticeDismissed(id);
                try { localStorage.setItem("noor-notice-dismissed", id); } catch { /* private mode */ }
              }}
              className="shrink-0 rounded-full border border-[#e7c65a]/50 px-2.5 py-1 text-sm text-[#f3ecd9]"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Countdown + prayer times */}
      <Card>
        <div className="flex flex-col items-center gap-5 sm:flex-row sm:gap-8">
          <div className="relative h-40 w-40 shrink-0" role="img" aria-label={next ? `${t.nextPrayer}: ${next.name} at ${next.time}` : t.nextPrayer}>
            <div
              className="gold-ring h-full w-full rounded-full"
              style={{ ["--pct" as string]: `${progressPct}%` }}
            />
            <div className="absolute inset-[10px] flex flex-col items-center justify-center rounded-full bg-[var(--surface)] text-center">
              <span className="text-xs uppercase tracking-wide text-[var(--dim)]">{t.nextPrayer}</span>
              <span className="font-display text-2xl font-bold text-[var(--accent-bright)]">
                {next ? prayerLabel(next.name, t) : "—"}
              </span>
              <span className="text-lg font-semibold tabular-nums text-[var(--text)]">
                {next ? formatCountdown(next.target, now) : "--:--:--"}
              </span>
              <span className="text-xs text-[var(--dim)]">{next ? `${next.time}${next.tomorrow ? " +1d" : ""}` : ""}</span>
            </div>
          </div>
          <ul className="grid w-full grid-cols-2 gap-2 sm:grid-cols-3">
            {PRAYER_ORDER.map((name) => {
              const isNext = next?.name === name && !next.tomorrow;
              return (
                <li
                  key={name}
                  className={`rounded-lg border px-3 py-2 ${
                    isNext
                      ? "border-[var(--accent)] bg-[var(--surface-2)]"
                      : "border-[var(--border)]"
                  }`}
                >
                  <div className="text-xs text-[var(--dim)]">{prayerLabel(name, t)}</div>
                  <div className={`text-lg font-semibold tabular-nums ${isNext ? "text-[var(--accent-bright)]" : "text-[var(--text)]"}`}>
                    {timings[name] ?? "—"}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
        {d.prayers && (
          <p className="mt-3 text-center text-xs text-[var(--dim)]">
            {d.prayers.methodName} · {d.prayers.timezone} · Aladhan API
          </p>
        )}
        <div className="mt-2 text-center">
          <button type="button" onClick={() => go({ view: "prayer" })} className="text-sm font-medium text-[var(--accent-bright)] underline">
            {t.prayerTimes} →
          </button>
        </div>
      </Card>

      {isRamadan && (
        <button
          type="button"
          onClick={() => go({ view: "ramadan" })}
          className="geo-pattern block w-full rounded-[var(--radius)] border border-[var(--accent)] bg-[var(--emerald)] px-4 py-4 text-start"
        >
          <span className="font-display text-lg font-bold text-[#e7c65a]">Ramadan Mubarak 🌙</span>
          <span className="block text-sm text-[#f3ecd9]">
            Sehri ends {timings["Fajr"] ?? "—"} · Iftar at {timings["Maghrib"] ?? "—"} — open the Ramadan tracker →
          </span>
        </button>
      )}

      {/* Quick access */}
      <div>
        <SectionTitle>{t.quickAccess}</SectionTitle>
        <div className="grid grid-cols-4 gap-2">
          {QUICK.map((q) => (
            <button
              key={q.view + q.key}
              type="button"
              onClick={() => go({ view: q.view as never })}
              className="flex flex-col items-center gap-1 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-1 py-3 text-center transition hover:border-[var(--accent)]"
            >
              <span className="text-2xl" aria-hidden>{q.icon}</span>
              <span className="text-xs font-medium text-[var(--text)]">{t[q.key]}</span>
            </button>
          ))}
        </div>
      </div>

      {progress.data && (progress.data.surah > 1 || progress.data.ayah > 1) && (
        <button
          type="button"
          onClick={() => go({ view: "quran", surah: progress.data!.surah })}
          className="block w-full rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-start"
        >
          <span className="text-sm text-[var(--dim)]">{t.continueReading}</span>
          <span className="block font-medium text-[var(--text)]">
            Surah {progress.data.surah}, Ayah {progress.data.ayah} →
          </span>
        </button>
      )}

      {/* Featured Surah (picked in the Admin Panel) */}
      {(pubSettings.data?.featuredSurah ?? 0) > 0 && (() => {
        const n = pubSettings.data!.featuredSurah;
        const s = (surahList.data?.surahs ?? []).find((x) => x.number === n);
        return (
          <button
            type="button"
            onClick={() => go({ view: "quran", surah: n })}
            className="geo-pattern block w-full rounded-[var(--radius)] border border-[var(--accent)] bg-[var(--surface-2)] px-4 py-3 text-start"
          >
            <span className="text-xs font-semibold uppercase tracking-wide text-[var(--accent-bright)]">★ Featured Surah</span>
            <span className="mt-0.5 flex items-baseline justify-between gap-2">
              <span className="font-medium text-[var(--text)]">
                {n}. {s?.englishName ?? "Surah"} {s ? `— ${s.translation} · ${s.ayahs} ayahs` : ""}
              </span>
              {s && <span dir="rtl" lang="ar" className="font-arabic text-xl text-[var(--accent-bright)]">{s.arabicName}</span>}
            </span>
          </button>
        );
      })()}

      {/* Daily ayah */}
      {d.ayah && (
        <Card>
          <div className="flex items-start justify-between gap-2">
            <SectionTitle>{t.dailyAyah}</SectionTitle>
            <BookmarkButton kind="ayah" refKey={`${d.ayah.surah}:${d.ayah.ayah}`} title={d.ayah.reference} snippet={d.ayah.english.slice(0, 120)} />
          </div>
          <p dir="rtl" lang="ar" className="font-arabic text-2xl leading-loose text-[var(--text)]">
            {d.ayah.arabic}
          </p>
          {prefs.showEnglish && <p className="mt-3 text-[var(--text)]">{d.ayah.english}</p>}
          {prefs.showUrdu && (
            <p dir="rtl" lang="ur" className="mt-2 leading-relaxed text-[var(--dim)]">{d.ayah.urdu}</p>
          )}
          <div className="mt-3 flex items-center justify-between">
            <span className="text-sm font-medium text-[var(--accent-bright)]">{d.ayah.reference}</span>
            <button type="button" onClick={() => go({ view: "quran", surah: d.ayah!.surah })} className="text-sm text-[var(--accent-bright)] underline">
              {t.readQuran} →
            </button>
          </div>
          <p className="mt-1 text-xs text-[var(--dim)]">{t.source}: AlQuran Cloud (Uthmani text, Asad &amp; Jalandhry translations)</p>
        </Card>
      )}

      {/* Daily hadith */}
      {d.hadith && (
        <Card>
          <div className="flex items-start justify-between gap-2">
            <SectionTitle>{t.dailyHadith}</SectionTitle>
            <BookmarkButton kind="hadith" refKey={`${d.hadith.collection}:${d.hadith.hadithNumber}`} title={d.hadith.reference} snippet={d.hadith.text.slice(0, 120)} />
          </div>
          <p className="leading-relaxed text-[var(--text)]">{d.hadith.text}</p>
          <p className="mt-3 text-sm font-medium text-[var(--accent-bright)]">{d.hadith.reference}</p>
          {d.hadith.sectionName && <p className="text-xs text-[var(--dim)]">Book: {d.hadith.sectionName}</p>}
        </Card>
      )}

      {/* Daily dua */}
      {d.dua && (
        <Card>
          <div className="flex items-start justify-between gap-2">
            <SectionTitle>{t.dailyDua}</SectionTitle>
            <BookmarkButton kind="dua" refKey={d.dua.id} title={d.dua.title || d.dua.category} snippet={d.dua.english.slice(0, 120)} />
          </div>
          <p dir="rtl" lang="ar" className="font-arabic text-2xl leading-loose text-[var(--text)]">{d.dua.arabic}</p>
          {prefs.showEnglish && <p className="mt-3 text-[var(--text)]">{d.dua.english}</p>}
          {prefs.showUrdu && <p dir="rtl" lang="ur" className="mt-2 leading-relaxed text-[var(--dim)]">{d.dua.urdu}</p>}
          <div className="mt-3 flex items-center justify-between">
            <span className="text-xs text-[var(--dim)]">{d.dua.reference}</span>
            <button type="button" onClick={() => go({ view: "duas", duaCategory: d.dua!.category })} className="text-sm text-[var(--accent-bright)] underline">
              {t.duas} →
            </button>
          </div>
        </Card>
      )}

      {/* Articles preview */}
      {articles.data && articles.data.articles.length > 0 && (
        <div>
          <SectionTitle action={
            <button type="button" onClick={() => go({ view: "stories" })} className="text-sm text-[var(--accent-bright)] underline">
              {t.stories} →
            </button>
          }>
            {t.stories} &amp; Articles
          </SectionTitle>
          <div className="space-y-2">
            {articles.data.articles.slice(0, 3).map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => go({ view: "stories", storyCategory: a.category })}
                className="block w-full rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-start"
              >
                <span className="text-xs font-medium uppercase tracking-wide text-[var(--accent-bright)]">{a.category}</span>
                <span className="block font-medium text-[var(--text)]">{a.title}</span>
                <span className="line-clamp-2 text-sm text-[var(--dim)]">{a.body}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Videos preview */}
      {videos.data && videos.data.videos.length > 0 && (
        <div>
          <SectionTitle action={
            <button type="button" onClick={() => go({ view: "media" })} className="text-sm text-[var(--accent-bright)] underline">
              {t.media} →
            </button>
          }>
            {t.media}
          </SectionTitle>
          <div className="space-y-2">
            {videos.data.videos.slice(0, 3).map((v) => (
              <a
                key={v.id}
                href={v.url}
                target="_blank"
                rel="noreferrer"
                className="block rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3"
              >
                <span className="text-xs font-medium uppercase tracking-wide text-[var(--accent-bright)]">{v.category}</span>
                <span className="block font-medium text-[var(--text)]">▶ {v.title}</span>
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
