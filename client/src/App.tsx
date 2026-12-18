import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "./safe-area";
import { api } from "./api";
import {
AppCtx, BookmarkCtx, nextPrayer, type NavState, type Prefs, type View,
} from "./shared";
import { STRINGS, RTL_LANGS, type Lang } from "./i18n";
import { autoOfflineSync, cachedLoad, flushTasbeehQueue, loadDaily, useOnline } from "./offline";
import { HomeView } from "./views/Home";
import { QuranView } from "./views/Quran";
import { PrayerView } from "./views/Prayer";
import { QiblaView } from "./views/Qibla";
import { TasbeehView } from "./views/Tasbeeh";
import { DuasView } from "./views/Duas";
import { HadithView } from "./views/Hadith";
import { NamesView } from "./views/Names";
import { CalendarView, RamadanView } from "./views/Calendar";
import { ZakatView } from "./views/Zakat";
import { MediaView, StoriesView } from "./views/Media";
import { BookmarksView, SettingsView } from "./views/Account";
import { AdminView } from "./views/Admin";

function CrescentMark() {
  return (
    <svg width="34" height="34" viewBox="0 0 48 48" aria-hidden className="shrink-0">
      <path
        d="M30.5 6.5A17 17 0 1 0 42 29.6 13.5 13.5 0 0 1 30.5 6.5Z"
        fill="none" stroke="var(--accent)" strokeWidth="2.4"
      />
      <path
        d="M35 15l1.7 3.8L40.5 20.5l-3.8 1.7L35 26l-1.7-3.8L29.5 20.5l3.8-1.7Z"
        fill="var(--accent)"
      />
    </svg>
  );
}

const PRIMARY: { view: View; icon: string; key: "home" | "quran" | "prayer" | "duas" }[] = [
  { view: "home", icon: "🏠", key: "home" },
  { view: "quran", icon: "📖", key: "quran" },
  { view: "prayer", icon: "🕌", key: "prayer" },
  { view: "duas", icon: "🤲", key: "duas" },
];

const MORE_ITEMS: { view: View; icon: string; label: string }[] = [
  { view: "qibla", icon: "🧭", label: "qibla" },
  { view: "tasbeeh", icon: "📿", label: "tasbeeh" },
  { view: "hadith", icon: "📜", label: "hadith" },
  { view: "names", icon: "✦", label: "names" },
  { view: "calendar", icon: "📅", label: "calendar" },
  { view: "ramadan", icon: "🌙", label: "ramadan" },
  { view: "zakat", icon: "⚖", label: "zakat" },
  { view: "media", icon: "🎬", label: "media" },
  { view: "stories", icon: "📚", label: "stories" },
  { view: "bookmarks", icon: "★", label: "bookmarks" },
  { view: "settings", icon: "⚙", label: "settings" },
];

export function App() {
  const queryClient = useQueryClient();
  const [nav, setNav] = useState<NavState>({ view: "home" });
  const [moreOpen, setMoreOpen] = useState(false);
  const logoTapsRef = useRef<number[]>([]);

  // Preferences and bookmarks are cached on the device: with no connection
  // the app still opens with the last saved copy instead of an error screen.
  // retry: 1 — the whole app waits on preferences, so a failing backend
  // must reach the Retry state quickly instead of spinning through the
  // default multi-retry backoff (which looked like the app never opens).
  const prefsQuery = useQuery({
    queryKey: ["preferences"],
    queryFn: () => cachedLoad("preferences", () => api.getPreferences({})),
    retry: 1,
  });
  const bookmarksQuery = useQuery({
    queryKey: ["bookmarks"],
    queryFn: () => cachedLoad("bookmarks", () => api.listBookmarks({})),
    retry: 1,
  });
  // Admin-set display name for the header (blank = the default brand).
  const pubSettings = useQuery({
    queryKey: ["public-settings"],
    queryFn: () => cachedLoad("public-settings", () => api.getPublicSettings({})),
    retry: 1,
  });
  const toggleBookmark = useMutation({
    mutationFn: (args: { kind: string; ref: string; title: string; snippet: string }) => api.toggleBookmark(args),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["bookmarks"] }),
  });
  const savePrefsMutation = useMutation({
    mutationFn: (p: Prefs) => api.savePreferences({ preferences: p }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["preferences"] });
      queryClient.invalidateQueries({ queryKey: ["daily"] });
      queryClient.invalidateQueries({ queryKey: ["prayers"] });
    },
  });

  // Offline status + sync: tasbeeh counts queued while offline are sent to
  // the account as soon as the connection returns.
  const online = useOnline();
  useEffect(() => {
    if (!online) return;
    let cancelled = false;
    void flushTasbeehQueue().then((synced) => {
      if (synced && !cancelled) queryClient.invalidateQueries({ queryKey: ["tasbeeh"] });
    });
    return () => { cancelled = true; };
  }, [online, queryClient]);

  // Automatic offline saving: the whole app saves itself on this device in
  // the background — the complete Quran, duas, names and reference lists —
  // so everything keeps working without internet and the user never has to
  // download anything. Starts a few seconds after the app opens (and again
  // when the connection returns, resuming whatever is still missing).
  const prefsReady = Boolean(prefsQuery.data);
  useEffect(() => {
    if (!online || !prefsReady) return;
    const id = setTimeout(() => { void autoOfflineSync(); }, 2500);
    return () => clearTimeout(id);
  }, [online, prefsReady]);

  const prefs: Prefs | null = prefsQuery.data?.preferences ?? null;
  const lang: Lang = (prefs?.language as Lang) || "en";
  const t = STRINGS[lang] ?? STRINGS.en;

  // Apply theme + direction.
  useEffect(() => {
    if (!prefs) return;
    const root = document.documentElement;
    if (prefs.theme === "light") root.dataset.theme = "light";
    else delete root.dataset.theme;
  }, [prefs?.theme, prefs]);

  const go = (n: NavState) => {
    setNav(n);
    setMoreOpen(false);
    window.scrollTo({ top: 0 });
  };

  // Header logo: a single tap goes home. Five rapid taps within
  // 2 seconds open the Admin Panel sign-in (no visible entry for it).
  const onLogoTap = () => {
    const now = Date.now();
    const taps = [...logoTapsRef.current.filter((t) => now - t < 2000), now];
    if (taps.length >= 5) {
      logoTapsRef.current = [];
      go({ view: "admin" });
      return;
    }
    logoTapsRef.current = taps;
    go({ view: "home" });
  };

  // Prayer reminder: while the app is open and the preference is on, fire a
  // browser notification when a prayer time arrives.
  const daily = useQuery({
    queryKey: ["daily"],
    queryFn: () => loadDaily(),
    enabled: Boolean(prefs?.notifyPrayer),
  });
  const firedRef = useRef<string>("");
  useEffect(() => {
    if (!prefs?.notifyPrayer || !daily.data?.prayers) return;
    if (!("Notification" in window)) return;
    if (Notification.permission === "default") {
      void Notification.requestPermission().catch(() => {});
    }
    const check = () => {
      if (!daily.data?.prayers) return;
      const now = new Date();
      const next = nextPrayer(daily.data.prayers.timings, now);
      if (!next) return;
      const key = `${now.toDateString()}-${next.name}`;
      // Fire when within 30s after the prayer time of the *previous* prayer boundary:
      // simpler: when countdown to next is within the last minute before it.
      const msLeft = next.target.getTime() - now.getTime();
      if (msLeft <= 0 && msLeft > -30000 && firedRef.current !== key) {
        firedRef.current = key;
        if (Notification.permission === "granted") {
          new Notification("Noor e Islam", { body: `It is time for ${next.name} (${next.time}).` });
        }
      }
    };
    const id = setInterval(check, 5000);
    return () => clearInterval(id);
  }, [prefs?.notifyPrayer, daily.data]);

  const ctxValue = useMemo(() => {
    if (!prefs) return null;
    return {
      nav,
      go,
      prefs,
      t,
      lang,
      savePrefs: (p: Prefs) => savePrefsMutation.mutate(p),
    };
  }, [nav, prefs, t, lang]);

  if (!prefs || !ctxValue) {
    return (
      <div className="min-h-screen" style={{ background: "var(--bg-grad)", backgroundColor: "var(--bg)" }}>
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        <div className="mx-auto max-w-3xl px-4 py-16">
          {prefsQuery.error ? (
            <div className="text-center">
              <p className="text-[var(--text)]">
                Noor e Islam could not load your preferences. Please check your connection and try again.
              </p>
              <button
                type="button"
                onClick={() => void prefsQuery.refetch()}
                className="mt-4 rounded-full bg-[var(--accent)] px-5 py-2 text-sm font-semibold text-[var(--accent-ink)]"
              >
                Retry
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-center gap-3 py-10 text-[var(--dim)]" role="status">
              <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-[var(--accent)] border-t-transparent" />
              <span>Loading Noor e Islam…</span>
            </div>
          )}
        </div>
      </div>
    );
  }

  const dir = RTL_LANGS.includes(lang) ? "rtl" : "ltr";
  const inMore = MORE_ITEMS.some((i) => i.view === nav.view);

  const viewTitle: Record<View, string> = {
    home: t.home, quran: t.quran, prayer: t.prayer, qibla: t.qibla, tasbeeh: t.tasbeeh,
    duas: t.duas, hadith: t.hadith, names: t.names, calendar: t.calendar, ramadan: t.ramadan,
    zakat: t.zakat, media: t.media, stories: t.stories, bookmarks: t.bookmarks,
    settings: t.settings, admin: t.admin,
  };

  return (
    <AppCtx.Provider value={ctxValue}>
      <BookmarkCtx.Provider
        value={{
          bookmarks: (bookmarksQuery.data?.bookmarks ?? []).map((b) => ({ kind: b.kind, ref: b.ref })),
          toggleBookmark,
        }}
      >
        <div
          dir={dir}
          lang={lang}
          className="min-h-screen text-[var(--text)]"
          style={{ background: "var(--bg-grad)", backgroundColor: "var(--bg)" }}
        >
          <SafeAreaTopScrim backgroundColor="var(--bg)" />

          {/* Header */}
          <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg)]/95 pt-safe backdrop-blur">
            <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-2">
              <button type="button" onClick={onLogoTap} className="flex items-center gap-2" aria-label="Noor e Islam — home">
                <CrescentMark />
                <span className="text-start">
                  {pubSettings.data?.appName ? (
                    <span className="font-display block text-lg font-bold leading-tight tracking-wide text-[var(--text)]">
                      {pubSettings.data.appName}
                    </span>
                  ) : (
                    <span className="font-display block text-lg font-bold leading-tight tracking-wide text-[var(--text)]">
                      NOOR <span className="text-[var(--accent-bright)]">E</span> ISLAM
                    </span>
                  )}
                  <span className="block text-[11px] leading-tight text-[var(--dim)]">نورِ اسلام · {viewTitle[nav.view]}</span>
                </span>
              </button>
              <nav className="ms-auto hidden flex-wrap items-center justify-end gap-1 md:flex" aria-label="Main">
                {PRIMARY.map((p) => (
                  <button
                    key={p.view}
                    type="button"
                    aria-current={nav.view === p.view ? "page" : undefined}
                    onClick={() => go({ view: p.view })}
                    className={`rounded-full px-3 py-2 text-sm font-medium ${
                      nav.view === p.view ? "bg-[var(--accent)] text-[var(--accent-ink)]" : "text-[var(--text)] hover:bg-[var(--surface-2)]"
                    }`}
                  >
                    {t[p.key]}
                  </button>
                ))}
                {MORE_ITEMS.map((i) => (
                  <button
                    key={i.view}
                    type="button"
                    aria-current={nav.view === i.view ? "page" : undefined}
                    onClick={() => go({ view: i.view })}
                    className={`rounded-full px-3 py-2 text-sm font-medium ${
                      nav.view === i.view ? "bg-[var(--accent)] text-[var(--accent-ink)]" : "text-[var(--text)] hover:bg-[var(--surface-2)]"
                    }`}
                  >
                    {t[i.label as keyof typeof t] ?? i.label}
                  </button>
                ))}
              </nav>
            </div>
          </header>

          {!online && (
            <div role="status" className="border-b border-[var(--accent)] bg-[var(--surface-2)] px-4 py-2 text-center text-sm font-medium text-[var(--text)]">
              📴 {t.offlineBanner}
            </div>
          )}

          <main className="mx-auto w-full max-w-5xl px-4 pb-28 pt-4 md:pb-10">
            {nav.view === "home" && <HomeView />}
            {nav.view === "quran" && <QuranView />}
            {nav.view === "prayer" && <PrayerView />}
            {nav.view === "qibla" && <QiblaView />}
            {nav.view === "tasbeeh" && <TasbeehView />}
            {nav.view === "duas" && <DuasView />}
            {nav.view === "hadith" && <HadithView />}
            {nav.view === "names" && <NamesView />}
            {nav.view === "calendar" && <CalendarView />}
            {nav.view === "ramadan" && <RamadanView />}
            {nav.view === "zakat" && <ZakatView />}
            {nav.view === "media" && <MediaView />}
            {nav.view === "stories" && <StoriesView />}
            {nav.view === "bookmarks" && <BookmarksView />}
            {nav.view === "settings" && <SettingsView />}
            {nav.view === "admin" && <AdminView />}
          </main>

          {/* Mobile bottom nav */}
          <nav
            className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[var(--bg)]/97 pb-safe backdrop-blur md:hidden"
            aria-label="Main"
          >
            <div className="grid grid-cols-5">
              {PRIMARY.map((p) => (
                <button
                  key={p.view}
                  type="button"
                  aria-current={nav.view === p.view ? "page" : undefined}
                  onClick={() => go({ view: p.view })}
                  className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${
                    nav.view === p.view ? "text-[var(--accent-bright)]" : "text-[var(--dim)]"
                  }`}
                >
                  <span className="text-xl" aria-hidden>{p.icon}</span>
                  {t[p.key]}
                </button>
              ))}
              <button
                type="button"
                aria-expanded={moreOpen}
                onClick={() => setMoreOpen((o) => !o)}
                className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${
                  inMore || moreOpen ? "text-[var(--accent-bright)]" : "text-[var(--dim)]"
                }`}
              >
                <span className="text-xl" aria-hidden>☰</span>
                {t.more}
              </button>
            </div>
          </nav>

          {/* More sheet */}
          {moreOpen && (
            <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label={t.more}>
              <button type="button" aria-label="Close menu" className="absolute inset-0 bg-black/50" onClick={() => setMoreOpen(false)} />
              <div className="absolute inset-x-0 bottom-0 rounded-t-3xl border-t border-[var(--accent)] bg-[var(--surface)] p-4 pb-safe">
                <div className="grid grid-cols-4 gap-2">
                  {MORE_ITEMS.map((i) => (
                    <button
                      key={i.view}
                      type="button"
                      onClick={() => go({ view: i.view })}
                      className={`flex flex-col items-center gap-1 rounded-[var(--radius)] border px-1 py-3 text-center ${
                        nav.view === i.view ? "border-[var(--accent)] bg-[var(--surface-2)]" : "border-[var(--border)]"
                      }`}
                    >
                      <span className="text-2xl" aria-hidden>{i.icon}</span>
                      <span className="text-xs font-medium text-[var(--text)]">{t[i.label as keyof typeof t] ?? i.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </BookmarkCtx.Provider>
    </AppCtx.Provider>
  );
}
