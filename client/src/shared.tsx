import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { ApiResponse } from "./api";
import type { api } from "./api";
import { STRINGS, type Lang, type Strings } from "./i18n";

export type View =
  | "home" | "quran" | "prayer" | "qibla" | "tasbeeh" | "duas" | "hadith"
  | "names" | "calendar" | "ramadan" | "zakat" | "media" | "stories"
  | "bookmarks" | "settings" | "admin";

export interface NavState {
  view: View;
  surah?: number;
  juz?: number;
  duaCategory?: string;
  hadithCollection?: string;
  mediaCategory?: string;
  storyCategory?: string;
}

interface AppCtxValue {
  nav: NavState;
  go: (n: NavState) => void;
  prefs: Prefs;
  t: Strings;
  lang: Lang;
  savePrefs: (p: Prefs) => void;
}

export type Prefs = ApiResponse<typeof api, "getPreferences">["preferences"];
export type PrayerData = ApiResponse<typeof api, "getPrayerTimes">;
export type DailyData = ApiResponse<typeof api, "getDailyContent">;
export type Constants = ApiResponse<typeof api, "getConstants">;

export const AppCtx = createContext<AppCtxValue | null>(null);

export function useApp(): AppCtxValue {
  const ctx = useContext(AppCtx);
  if (!ctx) throw new Error("AppCtx missing");
  return ctx;
}

export function useNow(intervalMs = 1000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

/** Parse "HH:MM" into minutes since midnight. */
export function toMinutes(hhmm: string): number {
  const [h = 0, m = 0] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export const PRAYER_ORDER = ["Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"] as const;

export interface NextPrayer {
  name: string;
  time: string;
  target: Date;
  tomorrow: boolean;
}

/** Next prayer from a timings record, relative to `now`. */
export function nextPrayer(timings: Record<string, string>, now: Date): NextPrayer | null {
  const cur = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  for (const name of PRAYER_ORDER) {
    const t = timings[name];
    if (!t) continue;
    const mins = toMinutes(t);
    if (mins > cur) {
      const target = new Date(now);
      target.setHours(Math.floor(mins / 60), mins % 60, 0, 0);
      return { name, time: t, target, tomorrow: false };
    }
  }
  const fajr = timings["Fajr"];
  if (!fajr) return null;
  const mins = toMinutes(fajr);
  const target = new Date(now);
  target.setDate(target.getDate() + 1);
  target.setHours(Math.floor(mins / 60), mins % 60, 0, 0);
  return { name: "Fajr", time: fajr, target, tomorrow: true };
}

export function formatCountdown(target: Date, now: Date): string {
  const diff = Math.max(0, Math.floor((target.getTime() - now.getTime()) / 1000));
  const h = Math.floor(diff / 3600);
  const m = Math.floor((diff % 3600) / 60);
  const s = diff % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

/** Fraction of the day elapsed between previous and next prayer (for the ring). */
export function dayProgress(timings: Record<string, string>, now: Date): number {
  const cur = now.getHours() * 60 + now.getMinutes();
  const fajr = timings["Fajr"] ? toMinutes(timings["Fajr"]) : 0;
  const isha = timings["Isha"] ? toMinutes(timings["Isha"]) : 24 * 60;
  if (cur <= fajr) return 0;
  if (cur >= isha) return 1;
  return (cur - fajr) / Math.max(1, isha - fajr);
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-end justify-between gap-3">
      <h2 className="font-display text-xl font-bold text-[var(--text)]">{children}</h2>
      {action}
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section
      className={`rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm ${className}`}
    >
      {children}
    </section>
  );
}

export function Loading({ label }: { label?: string }) {
  const { t } = useApp();
  return (
    <div className="flex items-center justify-center gap-3 py-10 text-[var(--dim)]" role="status">
      <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-[var(--accent)] border-t-transparent" />
      <span>{label ?? t.loading}</span>
    </div>
  );
}

export function ErrorState({ onRetry }: { onRetry?: () => void }) {
  const { t } = useApp();
  return (
    <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5 text-center">
      <p className="text-sm text-[var(--dim)]">{t.errorLoad}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 rounded-full bg-[var(--accent)] px-5 py-2 text-sm font-semibold text-[var(--accent-ink)]"
        >
          {t.retry}
        </button>
      )}
    </div>
  );
}

export function GoldButton({
  children, onClick, ariaLabel, className = "",
}: {
  children: ReactNode; onClick?: () => void; ariaLabel?: string; className?: string;
}) {
  return (
    <button
      aria-label={ariaLabel}
      onClick={onClick}
      className={`rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--accent-ink)] transition hover:bg-[var(--accent-bright)] ${className}`}
    >
      {children}
    </button>
  );
}

export function GhostButton({
  children, onClick, ariaLabel, className = "", active = false,
}: {
  children: ReactNode; onClick?: () => void; ariaLabel?: string; className?: string; active?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-full border px-4 py-2 text-sm font-medium transition ${
        active
          ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]"
          : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]"
      } ${className}`}
    >
      {children}
    </button>
  );
}

export function BookmarkButton({
  kind, refKey, title, snippet,
}: {
  kind: string; refKey: string; title: string; snippet: string;
}) {
  const { bookmarks, toggleBookmark } = useBookmarkState();
  const active = bookmarks.some((b) => b.kind === kind && b.ref === refKey);
  return (
    <button
      type="button"
      aria-label={active ? `Remove bookmark ${title}` : `Bookmark ${title}`}
      aria-pressed={active}
      onClick={() => toggleBookmark.mutate({ kind, ref: refKey, title, snippet })}
      className={`rounded-full border px-3 py-1.5 text-base leading-none ${
        active
          ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]"
          : "border-[var(--border)] text-[var(--dim)]"
      }`}
    >
      {active ? "★" : "☆"}
    </button>
  );
}

// Bookmarks are provided through a tiny module-level hook backed by
// react-query in App; components import useBookmarkState from App instead.
// This indirection keeps shared.tsx free of query wiring.
import type { UseMutationResult } from "@tanstack/react-query";
export interface BookmarkState {
  bookmarks: { kind: string; ref: string }[];
  toggleBookmark: UseMutationResult<{ bookmarked: boolean }, Error, { kind: string; ref: string; title: string; snippet: string }>;
}
export const BookmarkCtx = createContext<BookmarkState | null>(null);
export function useBookmarkState(): BookmarkState {
  const ctx = useContext(BookmarkCtx);
  if (!ctx) throw new Error("BookmarkCtx missing");
  return ctx;
}

export function prayerLabel(name: string, t: Strings): string {
  switch (name) {
    case "Fajr": return t.fajr;
    case "Sunrise": return t.sunrise;
    case "Dhuhr": return t.dhuhr;
    case "Asr": return t.asr;
    case "Maghrib": return t.maghrib;
    case "Isha": return t.isha;
    default: return name;
  }
}

export { STRINGS };
