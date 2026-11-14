// Offline support for Noor e Islam.
//
// The whole app saves itself on the device AUTOMATICALLY — the user never
// has to download anything. Two on-device stores:
//  - localStorage ("noor-cache:*") for small JSON payloads: preferences,
//    bookmarks, the daily content, prayer times, duas, names, constants…
//    Every successful load is written through; when a load fails (no
//    connection / server unreachable) the saved copy is served instead, so
//    the app keeps working offline with the last synced data.
//  - IndexedDB ("noor-e-islam-offline") for the large payloads: Quran
//    Surahs and Juz, and Hadith sections.
//
// autoOfflineSync (wired up in App, runs shortly after every online open)
// saves EVERYTHING the app can show, not just the Quran:
//  - all 114 Surahs and all 30 Juz (Arabic + Urdu + English, exactly as
//    served by the verified source);
//  - every Hadith section of all six collections (English, plus Urdu where
//    the source publishes an Urdu edition — Arabic text rides along);
//  - today's AND tomorrow's daily content and prayer times (the caches are
//    day-keyed, so without tomorrow's copy a new day offline was an error),
//    plus the monthly timetables for this month and next;
//  - the current Hijri calendar month, its neighbours and Ramadan's month,
//    the fasting log, the Islamic-occasion date conversions, the Qibla
//    bearing for the saved location, tasbeeh state and reading progress.
// Downloads run a few at a time in parallel so the sync finishes within a
// single online session instead of stalling halfway; anything already
// saved is skipped, so an interrupted sync resumes where it stopped.
// There is no download button anywhere in the app.
//
// Quran search also works offline: when the search action is unreachable,
// the English (Asad) text of the Surahs saved on the device is searched
// locally (see searchLocalQuran).
//
// Tasbeeh counts tapped out offline are queued on the device and synced to
// the account the next time the app is online (see flushTasbeehQueue,
// wired up in App).

import { useEffect, useState } from "react";
import { api, type ApiResponse } from "./api";

type SurahData = ApiResponse<typeof api, "getSurah">;
type JuzData = ApiResponse<typeof api, "getJuz">;
type HadithSectionData = ApiResponse<typeof api, "getHadithSection">;

// ---------------------------------------------------------------------------
// localStorage cache (small payloads)
// ---------------------------------------------------------------------------

const LS_PREFIX = "noor-cache:";

export function lsGet<T>(key: string): T | undefined {
  try {
    const raw = localStorage.getItem(LS_PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : undefined;
  } catch {
    return undefined;
  }
}

export function lsSet(key: string, value: unknown): void {
  try {
    localStorage.setItem(LS_PREFIX + key, JSON.stringify(value));
  } catch {
    // Storage full or unavailable (private mode) — caching is best-effort.
  }
}

/** Network-first load with an on-device fallback: fresh data is saved on
 *  success; if the fetch fails, the last saved copy is returned instead. */
export async function cachedLoad<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
  try {
    const fresh = await fetcher();
    lsSet(key, fresh);
    return fresh;
  } catch (err) {
    const saved = lsGet<T>(key);
    if (saved !== undefined) return saved;
    throw err;
  }
}

function localDayKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function dayKeyOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return localDayKey(d);
}

/** "DD-MM-YYYY" for a YYYY-MM-DD day key (the prayer API's date format). */
function dayKeyToApiDate(key: string): string {
  const [y = "", m = "", d = ""] = key.split("-");
  return `${d}-${m}-${y}`;
}

// ---------------------------------------------------------------------------
// IndexedDB store (large payloads: Quran surahs / juz, hadith sections)
// ---------------------------------------------------------------------------

const DB_NAME = "noor-e-islam-offline";
const STORE = "content";
let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  if (!dbPromise) {
    dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  return dbPromise;
}

function idbOp<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  return openDb().then(
    (db) =>
      new Promise<T | undefined>((resolve) => {
        if (!db) {
          resolve(undefined);
          return;
        }
        try {
          const store = db.transaction(STORE, mode).objectStore(STORE);
          const req = run(store);
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => resolve(undefined);
        } catch {
          resolve(undefined);
        }
      }),
  );
}

export function idbGet<T>(key: string): Promise<T | undefined> {
  return idbOp<T>("readonly", (s) => s.get(key) as IDBRequest<T>);
}

export async function idbSet(key: string, value: unknown): Promise<void> {
  await idbOp("readwrite", (s) => s.put(value, key));
}

export async function idbDel(key: string): Promise<void> {
  await idbOp("readwrite", (s) => s.delete(key));
}

async function idbAllKeys(): Promise<string[]> {
  const keys = await idbOp<IDBValidKey[]>("readonly", (s) => s.getAllKeys());
  return (keys ?? []).map((k) => String(k));
}

/** Same network-first pattern as cachedLoad, backed by IndexedDB. */
export async function idbCachedLoad<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
  try {
    const fresh = await fetcher();
    void idbSet(key, fresh);
    return fresh;
  } catch (err) {
    const saved = await idbGet<T>(key);
    if (saved !== undefined) return saved;
    throw err;
  }
}

// ---------------------------------------------------------------------------
// Typed loaders used by the views
// ---------------------------------------------------------------------------

const surahKey = (n: number) => `surah:${n}`;

export function loadSurah(number: number): Promise<SurahData> {
  return idbCachedLoad(surahKey(number), () => api.getSurah({ number }));
}

export function loadJuz(juz: number): Promise<JuzData> {
  return idbCachedLoad(`juz:${juz}`, () => api.getJuz({ juz }));
}

export function loadDaily() {
  // Day-keyed like the prayer times: yesterday's daily ayah/hadith/dua and
  // prayer timings must never be served as today's when offline. The local
  // day is also sent to the server: its clock is hours behind the user's,
  // so without it the daily cache was keyed to the wrong day and the first
  // open of every morning recomputed everything from the live sources.
  const day = localDayKey();
  return cachedLoad(`daily:${day}`, () => api.getDailyContent({ force: false, clientDay: day }));
}

export function loadDuas(category: string) {
  return cachedLoad(`duas:${category}`, () => api.getDuas({ category }));
}

export function loadPrayerTimes() {
  // Keyed by local day: yesterday's saved times are never served as today's.
  return cachedLoad(`prayers:${localDayKey()}`, () => api.getPrayerTimes({}));
}

export function loadMonthlyPrayers(year: number, month: number) {
  return cachedLoad(`monthly:${year}-${month}`, () => api.getMonthlyPrayers({ year, month }));
}

export function loadHijriCalendar(hijriYear: number, hijriMonth: number) {
  return cachedLoad(`hijri-cal:${hijriYear}-${hijriMonth}`, () =>
    api.getHijriCalendar({ hijriYear, hijriMonth }),
  );
}

export function loadFasting(days: string[]) {
  return cachedLoad(`fasting:${days.join(",")}`, () => api.getFasting({ days }));
}

export function loadHadithSections(collection: string) {
  return cachedLoad(`hadith-sections:${collection}`, () => api.getHadithSections({ collection }));
}

export function loadHadithSection(collection: string, section: number, language: "en" | "ur"): Promise<HadithSectionData> {
  return idbCachedLoad(`hadith:${collection}:${section}:${language}`, () =>
    api.getHadithSection({ collection, section, language }),
  );
}

export function loadQibla(latitude: number, longitude: number) {
  // Rounded coordinates: the same saved bearing is reused for nearby points.
  const key = `qibla:${latitude.toFixed(3)},${longitude.toFixed(3)}`;
  return cachedLoad(key, () => api.getQibla({ latitude, longitude }));
}

// ---------------------------------------------------------------------------
// Offline Quran search — scans the English (Asad) text of the Surahs saved
// on this device. Used when the live search action is unreachable, so the
// Search tab keeps working without internet once the Quran is saved.
// Returns null when no Surah is saved yet (nothing to search).
// ---------------------------------------------------------------------------

type SearchData = ApiResponse<typeof api, "searchQuran">;

export async function searchLocalQuran(keyword: string): Promise<SearchData | null> {
  const needle = keyword.trim().toLowerCase();
  if (needle.length < 2) return null;
  const saved = await downloadedSurahs();
  if (saved.length === 0) return null;
  const matches: SearchData["matches"] = [];
  for (const n of saved) {
    const surah = await idbGet<SurahData>(surahKey(n));
    if (!surah) continue;
    for (const a of surah.ayahs) {
      if (a.english.toLowerCase().includes(needle)) {
        matches.push({ surah: n, surahName: surah.englishName, ayah: a.numberInSurah, text: a.english });
        if (matches.length >= 50) return { count: matches.length, matches };
      }
    }
  }
  return { count: matches.length, matches };
}

// ---------------------------------------------------------------------------
// Full-Quran automatic offline saving (runs in the background via
// autoOfflineSync below; there is no manual download step)
// ---------------------------------------------------------------------------

export async function downloadedSurahs(): Promise<number[]> {
  const keys = await idbAllKeys();
  return keys
    .filter((k) => k.startsWith("surah:"))
    .map((k) => Number(k.slice("surah:".length)))
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= 114)
    .sort((a, b) => a - b);
}

export interface DownloadProgress {
  done: number;
  total: number;
  failed: number[];
}

/** Runs tasks a few at a time: the old strictly-sequential sync needed
 *  several minutes of the app sitting open and usually stalled halfway —
 *  the user saw "only half of it works offline". A small pool finishes the
 *  whole sync inside one ordinary online session. */
async function runPool<T>(items: T[], size: number, task: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const workers = Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) {
      const item = items[next++];
      if (item !== undefined) await task(item).catch(() => undefined);
    }
  });
  await Promise.all(workers);
}

export async function downloadAllSurahs(
  onProgress: (p: DownloadProgress) => void,
): Promise<DownloadProgress> {
  const have = new Set(await downloadedSurahs());
  const failed: number[] = [];
  let done = have.size;
  onProgress({ done, total: 114, failed: [] });
  const missing = Array.from({ length: 114 }, (_, i) => i + 1).filter((n) => !have.has(n));
  await runPool(missing, 4, async (n) => {
    try {
      const data = await api.getSurah({ number: n });
      await idbSet(surahKey(n), data);
      done += 1;
    } catch {
      failed.push(n);
    }
    onProgress({ done, total: 114, failed: [...failed] });
  });
  return { done, total: 114, failed };
}

const juzKey = (j: number) => `juz:${j}`;

export async function downloadedJuz(): Promise<number[]> {
  const keys = await idbAllKeys();
  return keys
    .filter((k) => k.startsWith("juz:"))
    .map((k) => Number(k.slice("juz:".length)))
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= 30)
    .sort((a, b) => a - b);
}

async function downloadAllJuz(): Promise<void> {
  const have = new Set(await downloadedJuz());
  const missing = Array.from({ length: 30 }, (_, i) => i + 1).filter((j) => !have.has(j));
  await runPool(missing, 4, async (j) => {
    const data = await api.getJuz({ juz: j });
    await idbSet(juzKey(j), data);
  });
}

/** How many Hadith sections are saved on the device (any language). */
export async function downloadedHadithCount(): Promise<number> {
  const keys = await idbAllKeys();
  return keys.filter((k) => k.startsWith("hadith:")).length;
}

/**
 * Saves every Hadith section of every collection: the section list first
 * (localStorage), then each section's hadiths (IndexedDB) — English for all
 * collections, plus Urdu wherever the source publishes an Urdu edition.
 * The Arabic text is part of every section payload, so it comes along.
 * Sections already saved are skipped, so this resumes across opens.
 */
async function syncHadith(
  collections: { id: string }[],
): Promise<void> {
  for (const c of collections) {
    const list = await loadHadithSections(c.id).catch(() => undefined);
    if (!list) continue;
    const jobs: { section: number; language: "en" | "ur" }[] = [];
    for (const s of list.sections) {
      jobs.push({ section: s.number, language: "en" });
      if (list.hasUrdu) jobs.push({ section: s.number, language: "ur" });
    }
    await runPool(jobs, 3, async (job) => {
      const key = `hadith:${c.id}:${job.section}:${job.language}`;
      if ((await idbGet(key)) !== undefined) return;
      const data = await api.getHadithSection({ collection: c.id, section: job.section, language: job.language });
      await idbSet(key, data);
    });
  }
}

let autoSyncRunning = false;

/**
 * Automatic offline saving — no user action, no download button.
 * Called by App shortly after the app opens (and again when the device
 * comes back online). Quietly saves EVERYTHING on this device:
 *  - reference payloads: Surah list, constants, 99 Names, duas of every
 *    category, articles, videos, public settings, tasbeeh state, reading
 *    progress;
 *  - today's and tomorrow's daily content and prayer times (day-keyed
 *    caches — tomorrow's copies are what make a brand-new day work
 *    offline), plus the monthly timetables for this month and next;
 *  - the Hijri calendar for the current month, its neighbours and
 *    Ramadan, the Ramadan fasting log, the Islamic occasions' Gregorian
 *    dates for this Hijri year, and the Qibla bearing for the saved
 *    location;
 *  - the complete Quran (all 114 Surahs and all 30 Juz) and every Hadith
 *    section of the six collections, in IndexedDB.
 * Best-effort throughout: anything that fails is retried on the next open,
 * and anything already saved is skipped, so an interrupted sync resumes
 * where it stopped.
 */
export async function autoOfflineSync(): Promise<void> {
  if (autoSyncRunning) return;
  if (typeof navigator !== "undefined" && !navigator.onLine) return;
  autoSyncRunning = true;
  try {
    // Reference payloads (fast).
    await cachedLoad("surah-list", () => api.getSurahList({})).catch(() => undefined);
    const constants = await cachedLoad("constants", () => api.getConstants({})).catch(() => undefined);
    await cachedLoad("names", () => api.getNames({})).catch(() => undefined);
    await cachedLoad("articles", () => api.listArticles({})).catch(() => undefined);
    await cachedLoad("videos", () => api.listVideos({})).catch(() => undefined);
    await cachedLoad("public-settings", () => api.getPublicSettings({})).catch(() => undefined);
    await cachedLoad("tasbeeh", () => api.getTasbeeh({})).catch(() => undefined);
    await cachedLoad("progress", () => api.getProgress({})).catch(() => undefined);
    for (const category of constants?.duaCategories ?? []) {
      await loadDuas(category).catch(() => undefined);
    }

    // Daily content + prayer times for today AND tomorrow.
    const daily = await loadDaily().catch(() => undefined);
    const tomorrow = dayKeyOffset(1);
    await cachedLoad(`daily:${tomorrow}`, () =>
      api.getDailyContent({ force: false, clientDay: tomorrow }),
    ).catch(() => undefined);
    await loadPrayerTimes().catch(() => undefined);
    await cachedLoad(`prayers:${tomorrow}`, () =>
      api.getPrayerTimes({ date: dayKeyToApiDate(tomorrow) }),
    ).catch(() => undefined);

    // Monthly timetables: this month and next (the Prayer tab's month view,
    // and a deep well of offline prayer times).
    const now = new Date();
    await loadMonthlyPrayers(now.getFullYear(), now.getMonth() + 1).catch(() => undefined);
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    await loadMonthlyPrayers(nextMonth.getFullYear(), nextMonth.getMonth() + 1).catch(() => undefined);

    // Hijri calendar: current month, its neighbours, and Ramadan of this
    // Hijri year — plus the fasting log and occasion conversions that hang
    // off those months.
    const hijri = daily?.hijri;
    if (hijri) {
      const hy = Number(hijri.year);
      const hm = hijri.monthNumber;
      if (Number.isInteger(hy) && hm >= 1 && hm <= 12) {
        await loadHijriCalendar(hy, hm).catch(() => undefined);
        const prev = hm === 1 ? { y: hy - 1, m: 12 } : { y: hy, m: hm - 1 };
        const next = hm === 12 ? { y: hy + 1, m: 1 } : { y: hy, m: hm + 1 };
        await loadHijriCalendar(prev.y, prev.m).catch(() => undefined);
        await loadHijriCalendar(next.y, next.m).catch(() => undefined);
        const ramadan = await loadHijriCalendar(hy, 9).catch(() => undefined);
        const ramadanDays = ramadan?.days ?? [];
        if (ramadanDays.length > 0) {
          const dayKeys = ramadanDays.map((d) => d.gregorianDate.split("-").reverse().join("-"));
          await loadFasting(dayKeys).catch(() => undefined);
        }
        for (const o of constants?.occasions ?? []) {
          const hd = `${String(o.day).padStart(2, "0")}-${String(o.month).padStart(2, "0")}-${hy}`;
          await cachedLoad(`convert:${hd}`, () => api.convertHijri({ hijriDate: hd })).catch(() => undefined);
        }
      }
    }

    // Qibla bearing for the location saved in preferences, if it has
    // coordinates (device location or a preset city).
    const prefsCache = lsGet<{ preferences?: { latitude?: string | null; longitude?: string | null } }>("preferences");
    const plat = prefsCache?.preferences?.latitude ? Number(prefsCache.preferences.latitude) : NaN;
    const plng = prefsCache?.preferences?.longitude ? Number(prefsCache.preferences.longitude) : NaN;
    if (!Number.isNaN(plat) && !Number.isNaN(plng)) {
      await loadQibla(plat, plng).catch(() => undefined);
    }

    // The big libraries: complete Quran (Surahs, then Juz), then Hadith.
    await downloadAllSurahs(() => {});
    await downloadAllJuz().catch(() => undefined);
    if (constants?.hadithCollections?.length) {
      await syncHadith(constants.hadithCollections).catch(() => undefined);
    }
  } catch {
    // Background saving must never surface an error in the UI.
  } finally {
    autoSyncRunning = false;
  }
}

export async function removeAllDownloads(): Promise<void> {
  const keys = await idbAllKeys();
  for (const k of keys) {
    if (k.startsWith("surah:") || k.startsWith("juz:") || k.startsWith("hadith:")) await idbDel(k);
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function storageUsage(): Promise<{ usage: number; quota: number } | null> {
  try {
    if (typeof navigator !== "undefined" && navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      return { usage: est.usage ?? 0, quota: est.quota ?? 0 };
    }
  } catch {
    // estimate unavailable — not critical.
  }
  return null;
}

// ---------------------------------------------------------------------------
// Tasbeeh offline queue (synced when the connection returns)
// ---------------------------------------------------------------------------

export interface PendingTasbeeh {
  dhikr: string;
  add: number;
  target: number;
}

const QUEUE_KEY = "tasbeeh-queue";

export function queueTasbeeh(entry: PendingTasbeeh): void {
  const q = lsGet<PendingTasbeeh[]>(QUEUE_KEY) ?? [];
  q.push(entry);
  lsSet(QUEUE_KEY, q);
}

export function pendingTasbeehCount(): number {
  return (lsGet<PendingTasbeeh[]>(QUEUE_KEY) ?? []).length;
}

let flushing = false;

/** Sends queued offline tasbeeh counts to the account. Returns true when at
 *  least one entry synced (callers then refresh the tasbeeh history). */
export async function flushTasbeehQueue(): Promise<boolean> {
  if (flushing) return false;
  const queue = lsGet<PendingTasbeeh[]>(QUEUE_KEY) ?? [];
  if (queue.length === 0) return false;
  flushing = true;
  try {
    const remaining: PendingTasbeeh[] = [];
    let synced = false;
    for (const entry of queue) {
      try {
        await api.addTasbeeh(entry);
        synced = true;
      } catch {
        remaining.push(entry);
      }
    }
    lsSet(QUEUE_KEY, remaining);
    return synced;
  } finally {
    flushing = false;
  }
}

// ---------------------------------------------------------------------------
// Online / offline status
// ---------------------------------------------------------------------------

export function useOnline(): boolean {
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator === "undefined" ? true : navigator.onLine,
  );
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  return online;
}
