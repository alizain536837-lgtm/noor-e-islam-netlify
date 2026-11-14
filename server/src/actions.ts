// Noor e Islam — server actions.
//
// Verified religious texts (Quran, Hadith) are proxied live from their
// published sources and never stored or altered here. Prayer times,
// Hijri dates, Qibla bearings and the 99 Names come from the Aladhan
// API. The database holds only user state and admin-managed content.

import { defineAction, z, type ActionsModule, type Ctx } from "./sdk-shim";
import { and, desc, eq } from "drizzle-orm";
import * as schema from "./schema";
import {
ARTICLE_CATEGORIES,
BUILTIN_DUAS,
CALC_METHODS,
DUA_CATEGORIES,
HADITH_COLLECTIONS,
ISLAMIC_OCCASIONS,
NAME_URDU_MEANINGS,
PRESET_CITIES,
RECITERS,
TASBEEH_PRESETS,
VIDEO_CATEGORIES,
} from "./refdata";

const ALADHAN = "https://api.aladhan.com/v1";
const ALQURAN = "https://api.alquran.cloud/v1";
const HADITH_CDN = "https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1";

async function fetchJson(url: string): Promise<any> {
  // Hard 8s ceiling per source call: a slow or hung upstream must fail fast
  // so the caller can fall back, instead of stalling the whole request (and
  // the app's home screen) indefinitely.
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(url, { headers: { accept: "application/json" }, signal: ctrl.signal });
    if (!res.ok) throw new Error(`Source returned ${res.status} for ${url}`);
    return res.json();
  } finally {
    clearTimeout(timer);
  }
}

function stripTz(t: string): string {
  return t.replace(/\s*\([^)]*\)\s*$/, "").trim();
}

const PRAYER_KEYS = ["Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"] as const;

function shapeTimings(data: any) {
  const timings: Record<string, string> = {};
  for (const k of PRAYER_KEYS) timings[k] = stripTz(String(data.timings?.[k] ?? ""));
  timings["Imsak"] = stripTz(String(data.timings?.["Imsak"] ?? ""));
  const h = data.date?.hijri ?? {};
  return {
    timings,
    hijri: {
      day: String(h.day ?? ""),
      monthNumber: Number(h.month?.number ?? 0),
      monthEn: String(h.month?.en ?? ""),
      monthAr: String(h.month?.ar ?? ""),
      year: String(h.year ?? ""),
      weekdayAr: String(h.weekday?.ar ?? ""),
      date: String(h.date ?? ""),
    },
    gregorianReadable: String(data.date?.readable ?? ""),
    gregorianDate: String(data.date?.gregorian?.date ?? ""),
    weekdayEn: String(data.date?.gregorian?.weekday?.en ?? ""),
    timezone: String(data.meta?.timezone ?? ""),
    methodName: String(data.meta?.method?.name ?? ""),
  };
}

type Db = ReturnType<Ctx["db"]>;

async function getPrefs(db: Db) {
  const rows = await db.select().from(schema.preferences).limit(1);
  if (rows[0]) return rows[0];
  const now = new Date();
  // First run: seed the preferences from the admin's default prayer
  // settings when the admin has set them (Admin → Default prayer settings).
  const seed: Record<string, unknown> = { id: 1, updatedAt: now };
  const dCity = await getSetting(db, "default_city");
  const dCountry = await getSetting(db, "default_country");
  const dMethod = Number((await getSetting(db, "default_method")) ?? "");
  const dSchool = Number((await getSetting(db, "default_school")) ?? "");
  const dHijri = Number((await getSetting(db, "default_hijri_adjust")) ?? "");
  if (dCity) seed.city = dCity;
  if (dCountry) seed.country = dCountry;
  if (Number.isInteger(dMethod) && dMethod >= 0 && dMethod <= 20) seed.method = dMethod;
  if (dSchool === 0 || dSchool === 1) seed.school = dSchool;
  if (Number.isInteger(dHijri) && dHijri >= -2 && dHijri <= 2) seed.hijriAdjust = dHijri;
  await db.insert(schema.preferences).values(seed as typeof schema.preferences.$inferInsert);
  const again = await db.select().from(schema.preferences).limit(1);
  const row = again[0];
  if (!row) throw new Error("preferences row could not be created");
  return row;
}

async function logAudit(db: Db, action: string, detail: string) {
  await db.insert(schema.auditLogs).values({ action, detail }).catch(() => {});
}

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function getSetting(db: Db, key: string): Promise<string | null> {
  const rows = await db.select().from(schema.settings).where(eq(schema.settings.key, key)).limit(1);
  return rows[0]?.value ?? null;
}

async function setSetting(db: Db, key: string, value: string) {
  await db
    .insert(schema.settings)
    .values({ key, value })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value } });
}

async function requireAdmin(db: Db, passcode: string): Promise<boolean> {
  const stored = await getSetting(db, "admin_pass_hash");
  if (!stored) return false;
  return (await sha256(passcode)) === stored;
}

// Deterministic daily pick: same content all day, rotates daily.
function dayIndex(date: Date): number {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  return Math.floor((date.getTime() - start) / 86400000);
}

// prayersDateStr is DD-MM-YYYY for the day being computed (the *client's*
// local day when the request carries one), so the prayer times inside the
// daily payload belong to the same day as the ayah/hadith picks.
async function computeDaily(db: Db, day: string, date: Date, prayersDateStr?: string) {
  const idx = dayIndex(date);
  const prefs = await getPrefs(db);

  // Admin-scheduled content for this exact day wins over the standing
  // overrides, which win over the automatic rotation.
  const schedRows = await db.select().from(schema.scheduledContent).where(eq(schema.scheduledContent.day, day)).limit(1);
  const sched = schedRows[0] ?? null;

  // The three source calls run in PARALLEL, not one after another: the home
  // screen waits on this payload, and sequential fetches (previously up to
  // ~25s worst case with a hung source) made the app look broken on open.
  // Each part still fails independently to null.

  // Daily ayah: deterministic global ayah number, fetched from the
  // verified source in Arabic + Urdu + English.
  const ayahPromise = (async (): Promise<any> => {
    try {
      const override = sched?.ayahRef || (await getSetting(db, "daily_ayah_override"));
      if (override && /^\d+:\d+$/.test(override)) {
        const [s, a] = override.split(":").map(Number);
        const data = await fetchJson(`${ALQURAN}/ayah/${s}:${a}/editions/quran-uthmani,ur.jalandhry,en.asad`);
        const [ar, ur, en] = data.data;
        return {
          surah: s, ayah: a,
          surahName: ar.surah.englishName,
          arabic: ar.text, urdu: ur.text, english: en.text,
          reference: `${ar.surah.englishName} ${s}:${a}`,
        };
      }
      const globalNo = ((idx * 37) % 6236) + 1;
      const data = await fetchJson(`${ALQURAN}/ayah/${globalNo}/editions/quran-uthmani,ur.jalandhry,en.asad`);
      const [ar, ur, en] = data.data;
      return {
        surah: ar.surah.number, ayah: ar.numberInSurah,
        surahName: ar.surah.englishName,
        arabic: ar.text, urdu: ur.text, english: en.text,
        reference: `${ar.surah.englishName} ${ar.surah.number}:${ar.numberInSurah}`,
      };
    } catch { return null; }
  })();

  // Daily hadith: rotate sections of Sahih al-Bukhari (English + Arabic).
  const hadithPromise = (async (): Promise<any> => {
    try {
      const hOverride = sched?.hadithRef || (await getSetting(db, "daily_hadith_override"));
      let collection = "bukhari";
      let section = (idx % 30) + 1;
      let pick = idx;
      if (hOverride && /^(\w+):(\d+):(\d+)$/.test(hOverride)) {
        const m = hOverride.match(/^(\w+):(\d+):(\d+)$/)!;
        collection = m[1]!; section = Number(m[2]); pick = Number(m[3]);
      }
      const eng = await fetchJson(`${HADITH_CDN}/editions/eng-${collection}/sections/${section}.json`);
      const list = eng.hadiths ?? [];
      if (list.length > 0) {
        const h = list[pick % list.length];
        return {
          collection,
          collectionName: eng.metadata?.name ?? collection,
          sectionName: eng.metadata?.section?.[String(section)] ?? "",
          hadithNumber: h.hadithnumber,
          text: h.text,
          reference: `${eng.metadata?.name ?? collection}, Book ${h.reference?.book ?? section}, Hadith ${h.hadithnumber}`,
        };
      }
      return null;
    } catch { return null; }
  })();

  // Hijri date via prayer-times call for the user's location.
  const prayersPromise = (async (): Promise<any> => {
    try {
      return await fetchPrayers(prefs, prayersDateStr);
    } catch { return null; /* UI falls back to the standalone prayer-times call */ }
  })();

  const [ayah, hadith, prayers] = await Promise.all([ayahPromise, hadithPromise, prayersPromise]);

  // Daily dua: rotates through the built-in set, unless the admin pinned a
  // specific dua (built-in or admin-added) as the daily-dua override.
  let dua: (typeof BUILTIN_DUAS)[number] | null = BUILTIN_DUAS[idx % BUILTIN_DUAS.length] ?? null;
  const duaOverride = sched?.duaId || (await getSetting(db, "daily_dua_override"));
  if (duaOverride) {
    const builtin = BUILTIN_DUAS.find((d) => d.id === duaOverride);
    if (builtin) {
      dua = builtin;
    } else if (duaOverride.startsWith("custom-")) {
      const cid = Number(duaOverride.slice("custom-".length));
      if (Number.isInteger(cid) && cid > 0) {
        const rows = await db.select().from(schema.customDuas).where(eq(schema.customDuas.id, cid)).limit(1);
        const c = rows[0];
        if (c) {
          dua = {
            id: `custom-${c.id}`, category: c.category, title: c.title, arabic: c.arabic,
            urdu: c.urdu, english: c.english, reference: c.reference, repeat: 1,
          };
        }
      }
    }
  }
  const hijri = prayers?.hijri ?? null;

  return { day, ayah, hadith, dua, hijri, prayers, computedAt: new Date().toISOString() };
}

async function fetchPrayers(prefs: any, dateStr?: string) {
  const date = dateStr ?? new Date().toLocaleDateString("en-GB").split("/").join("-");
  // dateStr expected DD-MM-YYYY
  let url: string;
  if (prefs.useCoords && prefs.latitude && prefs.longitude) {
    const [d, m, y] = date.split("-").map(Number);
    const ts = Math.floor(Date.UTC(y!, m! - 1, d!, 12) / 1000);
    url = `${ALADHAN}/timings/${ts}?latitude=${prefs.latitude}&longitude=${prefs.longitude}&method=${prefs.method}&school=${prefs.school}`;
  } else {
    url = `${ALADHAN}/timingsByCity/${date}?city=${encodeURIComponent(prefs.city)}&country=${encodeURIComponent(prefs.country)}&method=${prefs.method}&school=${prefs.school}`;
  }
  const data = await fetchJson(url);
  if (data.code !== 200) throw new Error("Prayer time source error");
  return shapeTimings(data.data);
}

const prefsShape = z.object({
  city: z.string(), country: z.string(),
  latitude: z.string().nullable(), longitude: z.string().nullable(),
  useCoords: z.boolean(),
  method: z.number(), school: z.number(),
  language: z.string(), theme: z.string(), reciter: z.string(),
  showUrdu: z.boolean(), showEnglish: z.boolean(),
  arabicFontSize: z.number(), hijriAdjust: z.number(),
  notifyPrayer: z.boolean(), notifyDaily: z.boolean(), tasbeehVibrate: z.boolean(),
});

function toPrefsShape(p: any): z.infer<typeof prefsShape> {
  return {
    city: p.city, country: p.country,
    latitude: p.latitude ?? null, longitude: p.longitude ?? null,
    useCoords: p.useCoords === 1,
    method: p.method, school: p.school,
    language: p.language, theme: p.theme, reciter: p.reciter,
    showUrdu: p.showUrdu === 1, showEnglish: p.showEnglish === 1,
    arabicFontSize: p.arabicFontSize, hijriAdjust: p.hijriAdjust,
    notifyPrayer: p.notifyPrayer === 1, notifyDaily: p.notifyDaily === 1,
    tasbeehVibrate: p.tasbeehVibrate === 1,
  };
}

const prayerResponse = z.object({
  timings: z.record(z.string(), z.string()),
  hijri: z.object({
    day: z.string(), monthNumber: z.number(), monthEn: z.string(),
    monthAr: z.string(), year: z.string(), weekdayAr: z.string(), date: z.string(),
  }),
  gregorianReadable: z.string(), gregorianDate: z.string(),
  weekdayEn: z.string(), timezone: z.string(), methodName: z.string(),
});

const dailyResponse = z.object({
  day: z.string(),
  ayah: z.object({
    surah: z.number(), ayah: z.number(), surahName: z.string(),
    arabic: z.string(), urdu: z.string(), english: z.string(), reference: z.string(),
  }).nullable(),
  hadith: z.object({
    collection: z.string(), collectionName: z.string(), sectionName: z.string(),
    hadithNumber: z.number(), text: z.string(), reference: z.string(),
  }).nullable(),
  dua: z.object({
    id: z.string(), category: z.string(), title: z.string(), arabic: z.string(),
    urdu: z.string(), english: z.string(), reference: z.string(), repeat: z.number(),
  }).nullable(),
  hijri: prayerResponse.shape.hijri.nullable(),
  prayers: prayerResponse.nullable(),
  computedAt: z.string(),
});

export const Actions = {
  getPreferences: defineAction({
    description: "Returns the user's saved app preferences (location, prayer settings, language, theme).",
    request: z.object({}),
    response: z.object({ preferences: prefsShape }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      return { preferences: toPrefsShape(await getPrefs(db)) };
    },
  }),

  savePreferences: defineAction({
    description: "Saves the user's app preferences.",
    request: z.object({ preferences: prefsShape }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      const p = args.preferences;
      await getPrefs(db);
      await db
        .update(schema.preferences)
        .set({
          city: p.city, country: p.country,
          latitude: p.latitude, longitude: p.longitude,
          useCoords: p.useCoords ? 1 : 0,
          method: p.method, school: p.school,
          language: p.language, theme: p.theme, reciter: p.reciter,
          showUrdu: p.showUrdu ? 1 : 0, showEnglish: p.showEnglish ? 1 : 0,
          arabicFontSize: p.arabicFontSize, hijriAdjust: p.hijriAdjust,
          notifyPrayer: p.notifyPrayer ? 1 : 0, notifyDaily: p.notifyDaily ? 1 : 0,
          tasbeehVibrate: p.tasbeehVibrate ? 1 : 0,
          updatedAt: new Date(),
        })
        .where(eq(schema.preferences.id, 1));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  getConstants: defineAction({
    description: "Returns static reference lists: preset cities, calculation methods, reciters, dua categories, tasbeeh presets, hadith collections, Islamic occasions, and content categories (built-in merged with admin-added).",
    request: z.object({}),
    response: z.object({
      cities: z.array(z.object({ city: z.string(), country: z.string(), latitude: z.number(), longitude: z.number() })),
      methods: z.array(z.object({ id: z.number(), name: z.string() })),
      reciters: z.array(z.object({ id: z.string(), name: z.string() })),
      duaCategories: z.array(z.string()),
      tasbeehPresets: z.array(z.object({ arabic: z.string(), transliteration: z.string() })),
      hadithCollections: z.array(z.object({ id: z.string(), name: z.string(), arabic: z.string() })),
      occasions: z.array(z.object({ name: z.string(), month: z.number(), day: z.number(), note: z.string() })),
      articleCategories: z.array(z.string()),
      videoCategories: z.array(z.string()),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const custom = await db.select().from(schema.contentCategories).catch(() => []);
      const merge = (base: readonly string[], kind: string) => {
        const out = [...base];
        for (const c of custom) if (c.kind === kind && !out.includes(c.name)) out.push(c.name);
        return out;
      };
      return {
        cities: PRESET_CITIES,
        methods: CALC_METHODS,
        reciters: RECITERS,
        duaCategories: merge(DUA_CATEGORIES, "dua"),
        tasbeehPresets: TASBEEH_PRESETS,
        hadithCollections: HADITH_COLLECTIONS,
        occasions: ISLAMIC_OCCASIONS,
        articleCategories: merge(ARTICLE_CATEGORIES, "article"),
        videoCategories: merge(VIDEO_CATEGORIES, "video"),
      };
    },
  }),

  getPrayerTimes: defineAction({
    description: "Returns today's (or a given DD-MM-YYYY date's) prayer times and Hijri date for the saved location from the Aladhan API.",
    request: z.object({ date: z.string().regex(/^\d{2}-\d{2}-\d{4}$/).optional() }),
    response: prayerResponse,
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const prefs = await getPrefs(db);
      return fetchPrayers(prefs, args.date);
    },
  }),

  getMonthlyPrayers: defineAction({
    description: "Returns a full Gregorian month of daily prayer times for the saved location.",
    request: z.object({ year: z.number().int(), month: z.number().int().min(1).max(12) }),
    response: z.object({
      days: z.array(z.object({
        gregorianDay: z.string(), gregorianDate: z.string(), hijriDay: z.string(),
        hijriMonthEn: z.string(), timings: z.record(z.string(), z.string()),
      })),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const prefs = await getPrefs(db);
      let url: string;
      if (prefs.useCoords && prefs.latitude && prefs.longitude) {
        url = `${ALADHAN}/calendar/${args.year}/${args.month}?latitude=${prefs.latitude}&longitude=${prefs.longitude}&method=${prefs.method}&school=${prefs.school}`;
      } else {
        url = `${ALADHAN}/calendarByCity/${args.year}/${args.month}?city=${encodeURIComponent(prefs.city)}&country=${encodeURIComponent(prefs.country)}&method=${prefs.method}&school=${prefs.school}`;
      }
      const data = await fetchJson(url);
      if (data.code !== 200) throw new Error("Calendar source error");
      return {
        days: (data.data as any[]).map((d) => {
          const shaped = shapeTimings(d);
          return {
            gregorianDay: String(d.date.gregorian.day),
            gregorianDate: shaped.gregorianDate,
            hijriDay: shaped.hijri.day,
            hijriMonthEn: shaped.hijri.monthEn,
            timings: shaped.timings,
          };
        }),
      };
    },
  }),

  getHijriCalendar: defineAction({
    description: "Returns one Hijri month (year + month) with each day's Gregorian date, weekday and prayer times for the saved location.",
    request: z.object({ hijriYear: z.number().int(), hijriMonth: z.number().int().min(1).max(12) }),
    response: z.object({
      days: z.array(z.object({
        hijriDay: z.string(), hijriDate: z.string(), gregorianDate: z.string(),
        gregorianReadable: z.string(), weekdayEn: z.string(), holiday: z.string(),
        timings: z.record(z.string(), z.string()),
      })),
      monthEn: z.string(), monthAr: z.string(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const prefs = await getPrefs(db);
      let url: string;
      if (prefs.useCoords && prefs.latitude && prefs.longitude) {
        url = `${ALADHAN}/hijriCalendar/${args.hijriYear}/${args.hijriMonth}?latitude=${prefs.latitude}&longitude=${prefs.longitude}&method=${prefs.method}&school=${prefs.school}`;
      } else {
        url = `${ALADHAN}/hijriCalendarByCity/${args.hijriYear}/${args.hijriMonth}?city=${encodeURIComponent(prefs.city)}&country=${encodeURIComponent(prefs.country)}&method=${prefs.method}&school=${prefs.school}`;
      }
      const data = await fetchJson(url);
      if (data.code !== 200) throw new Error("Hijri calendar source error");
      const days = (data.data as any[]).map((d) => {
        const shaped = shapeTimings(d);
        return {
          hijriDay: shaped.hijri.day,
          hijriDate: shaped.hijri.date,
          gregorianDate: shaped.gregorianDate,
          gregorianReadable: shaped.gregorianReadable,
          weekdayEn: shaped.weekdayEn,
          holiday: Array.isArray(d.date?.hijri?.holidays) ? String(d.date.hijri.holidays[0] ?? "") : "",
          timings: shaped.timings,
        };
      });
      const first = (data.data as any[])[0];
      return {
        days,
        monthEn: String(first?.date?.hijri?.month?.en ?? ""),
        monthAr: String(first?.date?.hijri?.month?.ar ?? ""),
      };
    },
  }),

  convertHijri: defineAction({
    description: "Converts a Hijri date (DD-MM-YYYY) to its Gregorian date via the Aladhan API.",
    request: z.object({ hijriDate: z.string().regex(/^\d{2}-\d{2}-\d{4}$/) }),
    response: z.object({ gregorianDate: z.string(), gregorianReadable: z.string(), weekdayEn: z.string() }),
    async handler(_ctx, args) {
      const data = await fetchJson(`${ALADHAN}/hToG/${args.hijriDate}`);
      const g = data.data?.gregorian ?? {};
      return {
        gregorianDate: String(g.date ?? ""),
        gregorianReadable: String(data.data?.gregorian ? `${g.day} ${g.month?.en ?? ""} ${g.year}` : ""),
        weekdayEn: String(g.weekday?.en ?? ""),
      };
    },
  }),

  getQibla: defineAction({
    description: "Returns the Qibla bearing (degrees from north) for given coordinates from the Aladhan API.",
    request: z.object({ latitude: z.number(), longitude: z.number() }),
    response: z.object({ direction: z.number(), kaabaLatitude: z.number(), kaabaLongitude: z.number() }),
    async handler(_ctx, args) {
      const data = await fetchJson(`${ALADHAN}/qibla/${args.latitude}/${args.longitude}`);
      if (data.code !== 200) throw new Error("Qibla source error");
      return {
        direction: Number(data.data.direction),
        kaabaLatitude: Number(data.data.latitude),
        kaabaLongitude: Number(data.data.longitude),
      };
    },
  }),

  getSurahList: defineAction({
    description: "Returns the list of all 114 Surahs (Arabic name, English name, translation, ayah count, revelation type) from AlQuran Cloud.",
    request: z.object({}),
    response: z.object({
      surahs: z.array(z.object({
        number: z.number(), arabicName: z.string(), englishName: z.string(),
        translation: z.string(), ayahs: z.number(), revelation: z.string(),
      })),
    }),
    async handler() {
      const data = await fetchJson(`${ALQURAN}/meta`);
      const refs = data.data?.surahs?.references ?? [];
      return {
        surahs: refs.map((s: any) => ({
          number: s.number, arabicName: s.name, englishName: s.englishName,
          translation: s.englishNameTranslation, ayahs: s.numberOfAyahs,
          revelation: s.revelationType,
        })),
      };
    },
  }),

  getSurah: defineAction({
    description: "Returns one Surah's ayahs with verified Arabic text (Uthmani), Urdu (Jalandhry) and English (Asad) translations from AlQuran Cloud.",
    request: z.object({ number: z.number().int().min(1).max(114) }),
    response: z.object({
      number: z.number(), arabicName: z.string(), englishName: z.string(),
      translation: z.string(), revelation: z.string(),
      ayahs: z.array(z.object({
        numberInSurah: z.number(), globalNumber: z.number(), juz: z.number(),
        arabic: z.string(), urdu: z.string(), english: z.string(),
      })),
    }),
    async handler(_ctx, args) {
      const data = await fetchJson(`${ALQURAN}/surah/${args.number}/editions/quran-uthmani,ur.jalandhry,en.asad`);
      const [ar, ur, en] = data.data;
      return {
        number: ar.number, arabicName: ar.name, englishName: ar.englishName,
        translation: ar.englishNameTranslation, revelation: ar.revelationType,
        ayahs: ar.ayahs.map((a: any, i: number) => ({
          numberInSurah: a.numberInSurah, globalNumber: a.number, juz: a.juz,
          arabic: a.text,
          urdu: ur.ayahs[i]?.text ?? "",
          english: en.ayahs[i]?.text ?? "",
        })),
      };
    },
  }),

  getJuz: defineAction({
    description: "Returns all ayahs of one Juz (1-30) with Arabic text and English translation from AlQuran Cloud.",
    request: z.object({ juz: z.number().int().min(1).max(30) }),
    response: z.object({
      juz: z.number(),
      ayahs: z.array(z.object({
        globalNumber: z.number(), numberInSurah: z.number(), arabic: z.string(),
        english: z.string(), surahNumber: z.number(), surahEnglishName: z.string(),
      })),
    }),
    async handler(_ctx, args) {
      // The multi-edition juz endpoint (…/juz/{n}/editions/a,b) returns 404
      // from AlQuran Cloud; the single-edition endpoints work, so fetch the
      // Arabic and English editions separately, in parallel.
      const [arRes, enRes] = await Promise.all([
        fetchJson(`${ALQURAN}/juz/${args.juz}/quran-uthmani`),
        fetchJson(`${ALQURAN}/juz/${args.juz}/en.asad`),
      ]);
      const ar = arRes.data;
      const en = enRes.data;
      return {
        juz: ar.number,
        ayahs: ar.ayahs.map((a: any, i: number) => ({
          globalNumber: a.number, numberInSurah: a.numberInSurah,
          arabic: a.text, english: en.ayahs[i]?.text ?? "",
          surahNumber: a.surah.number, surahEnglishName: a.surah.englishName,
        })),
      };
    },
  }),

  searchQuran: defineAction({
    description: "Searches the English translation (Asad) of the Quran for a keyword via AlQuran Cloud.",
    request: z.object({ keyword: z.string().min(2).max(60) }),
    response: z.object({
      count: z.number(),
      matches: z.array(z.object({
        surah: z.number(), surahName: z.string(), ayah: z.number(), text: z.string(),
      })),
    }),
    async handler(_ctx, args) {
      const data = await fetchJson(`${ALQURAN}/search/${encodeURIComponent(args.keyword)}/all/en.asad`);
      const matches = data.data?.matches ?? [];
      return {
        count: Number(data.data?.count ?? matches.length),
        matches: matches.slice(0, 50).map((m: any) => ({
          surah: m.surah.number, surahName: m.surah.englishName,
          ayah: m.numberInSurah, text: m.text,
        })),
      };
    },
  }),

  getNames: defineAction({
    description: "Returns the 99 Names of Allah (Arabic, transliteration, English meaning from Aladhan, Urdu meaning) plus any admin note / pronunciation audio link saved for a name.",
    request: z.object({}),
    response: z.object({
      names: z.array(z.object({
        number: z.number(), arabic: z.string(), transliteration: z.string(),
        englishMeaning: z.string(), urduMeaning: z.string(),
        note: z.string(), audioUrl: z.string(),
      })),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const data = await fetchJson(`${ALADHAN}/asmaAlHusna`);
      const notes = await db.select().from(schema.nameNotes).catch(() => []);
      const byNumber = new Map(notes.map((n) => [n.number, n]));
      return {
        names: (data.data as any[]).map((n) => ({
          number: n.number, arabic: n.name, transliteration: n.transliteration,
          englishMeaning: n.en?.meaning ?? "",
          urduMeaning: NAME_URDU_MEANINGS[Number(n.number)] ?? "",
          note: byNumber.get(Number(n.number))?.note ?? "",
          audioUrl: byNumber.get(Number(n.number))?.audioUrl ?? "",
        })),
      };
    },
  }),

  getHadithSections: defineAction({
    description: "Returns the book/section list of one hadith collection from the hadith-api index.",
    request: z.object({ collection: z.string() }),
    response: z.object({
      collectionName: z.string(),
      sections: z.array(z.object({ number: z.number(), name: z.string() })),
      hasUrdu: z.boolean(),
    }),
    async handler(_ctx, args) {
      const info = await fetchJson(`${HADITH_CDN}/info.json`);
      const col = info[args.collection];
      if (!col) throw new Error("Unknown collection");
      const sectionsObj = col.metadata?.sections ?? {};
      const editions = await fetchJson(`${HADITH_CDN}/editions.json`).catch(() => null);
      const hasUrdu = Boolean(
        editions?.[args.collection]?.collection?.some((e: any) => String(e.name).startsWith("urd-")),
      );
      return {
        collectionName: String(col.metadata?.name ?? args.collection),
        sections: Object.entries(sectionsObj)
          .map(([k, v]) => ({ number: Number(k), name: String(v) }))
          .filter((s) => s.number > 0 && s.name.length > 0)
          .sort((a, b) => a.number - b.number),
        hasUrdu,
      };
    },
  }),

  getHadithSection: defineAction({
    description: "Returns the hadiths of one section of a collection in English and Arabic (and Urdu where the edition exists), with references.",
    request: z.object({
      collection: z.string(), section: z.number().int().min(1),
      language: z.enum(["en", "ur"]).default("en"),
    }),
    response: z.object({
      collectionName: z.string(), sectionName: z.string(),
      hadiths: z.array(z.object({
        hadithNumber: z.number(), text: z.string(), arabicText: z.string(),
        book: z.number(), reference: z.string(),
      })),
    }),
    async handler(_ctx, args) {
      const edition = args.language === "ur" ? `urd-${args.collection}` : `eng-${args.collection}`;
      const [main, ara] = await Promise.all([
        fetchJson(`${HADITH_CDN}/editions/${edition}/sections/${args.section}.json`),
        fetchJson(`${HADITH_CDN}/editions/ara-${args.collection}/sections/${args.section}.json`).catch(() => null),
      ]);
      const araByNumber = new Map<number, string>();
      for (const h of ara?.hadiths ?? []) araByNumber.set(Number(h.hadithnumber), String(h.text ?? ""));
      const collectionName = String(main.metadata?.name ?? args.collection);
      return {
        collectionName,
        sectionName: String(main.metadata?.section?.[String(args.section)] ?? ""),
        hadiths: (main.hadiths ?? []).map((h: any) => ({
          hadithNumber: Number(h.hadithnumber),
          text: String(h.text ?? ""),
          arabicText: araByNumber.get(Number(h.hadithnumber)) ?? "",
          book: Number(h.reference?.book ?? args.section),
          reference: `${collectionName}, Book ${h.reference?.book ?? args.section}, Hadith ${h.hadithnumber}`,
        })),
      };
    },
  }),

  getDuas: defineAction({
    description: "Returns duas by category: the built-in referenced Hisnul Muslim set plus admin-added duas.",
    request: z.object({ category: z.string().optional() }),
    response: z.object({
      duas: z.array(z.object({
        id: z.string(), category: z.string(), title: z.string(), arabic: z.string(),
        urdu: z.string(), english: z.string(), reference: z.string(), repeat: z.number(),
        source: z.string(),
      })),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const custom = await db.select().from(schema.customDuas).orderBy(desc(schema.customDuas.id));
      const all = [
        ...BUILTIN_DUAS.map((d) => ({ ...d, source: "builtin" })),
        ...custom.map((d) => ({
          id: `custom-${d.id}`, category: d.category, title: d.title, arabic: d.arabic,
          urdu: d.urdu, english: d.english, reference: d.reference, repeat: 1, source: "admin",
        })),
      ];
      return { duas: args.category ? all.filter((d) => d.category === args.category) : all };
    },
  }),

  getDailyContent: defineAction({
    description: "Returns today's daily ayah, daily hadith, daily dua, Hijri date and prayer times (cached, refreshed daily).",
    request: z.object({
      force: z.boolean().default(false),
      // The client's own local day (YYYY-MM-DD). The server clock runs on
      // UTC, hours behind the user: keying the cache by the server's day
      // meant the first open of the user's morning always missed the cache
      // the 04:30 refresh had written and recomputed everything live.
      clientDay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    }),
    response: dailyResponse,
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const now = new Date();
      const serverDay = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
      // Trust the client's day only when it is within a day of the server's
      // (timezone differences), so a wrong device clock cannot poison the
      // shared cache with far-off dates.
      let day = serverDay;
      let date = now;
      if (args.clientDay) {
        const parsed = new Date(`${args.clientDay}T12:00:00Z`);
        if (!Number.isNaN(parsed.getTime())) {
          const diffDays = Math.abs(Math.round((parsed.getTime() - now.getTime()) / 86400000));
          if (diffDays <= 1) {
            day = args.clientDay;
            date = parsed;
          }
        }
      }
      if (!args.force) {
        const rows = await db.select().from(schema.dailyContent).where(eq(schema.dailyContent.day, day)).limit(1);
        if (rows[0]) {
          try { return JSON.parse(rows[0].payload); } catch { /* recompute */ }
        }
      }
      const prayersDateStr = `${day.slice(8, 10)}-${day.slice(5, 7)}-${day.slice(0, 4)}`;
      const payload = await computeDaily(db, day, date, prayersDateStr);
      await db
        .insert(schema.dailyContent)
        .values({ day, payload: JSON.stringify(payload) })
        .onConflictDoUpdate({ target: schema.dailyContent.day, set: { payload: JSON.stringify(payload), updatedAt: new Date() } });
      return payload;
    },
  }),

  refreshDaily: defineAction({
    description: "Cron entry point: recomputes and caches today's daily ayah, hadith, dua, Hijri date and prayer times.",
    request: z.object({}),
    response: z.object({ ok: z.literal(true), day: z.string() }),
    async handler(ctx): Promise<{ ok: true; day: string }> {
      const db = ctx.db<typeof schema>();
      const now = new Date();
      const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
      const payload = await computeDaily(db, day, now);
      await db
        .insert(schema.dailyContent)
        .values({ day, payload: JSON.stringify(payload) })
        .onConflictDoUpdate({ target: schema.dailyContent.day, set: { payload: JSON.stringify(payload), updatedAt: new Date() } });
      ctx.invalidateQueries();
      return { ok: true, day };
    },
  }),

  listBookmarks: defineAction({
    description: "Lists the user's bookmarks (ayahs, duas, hadith, names), newest first.",
    request: z.object({}),
    response: z.object({
      bookmarks: z.array(z.object({
        id: z.number(), kind: z.string(), ref: z.string(), title: z.string(),
        snippet: z.string(), createdAt: z.string(),
      })),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.bookmarks).orderBy(desc(schema.bookmarks.id));
      return {
        bookmarks: rows.map((r) => ({
          id: r.id, kind: r.kind, ref: r.ref, title: r.title, snippet: r.snippet,
          createdAt: r.createdAt.toISOString(),
        })),
      };
    },
  }),

  toggleBookmark: defineAction({
    description: "Adds a bookmark if absent or removes it if present; returns the new state.",
    request: z.object({
      kind: z.string(), ref: z.string(), title: z.string(), snippet: z.string().default(""),
    }),
    response: z.object({ bookmarked: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const existing = await db
        .select().from(schema.bookmarks)
        .where(and(eq(schema.bookmarks.kind, args.kind), eq(schema.bookmarks.ref, args.ref)))
        .limit(1);
      if (existing[0]) {
        await db.delete(schema.bookmarks).where(eq(schema.bookmarks.id, existing[0].id));
        ctx.invalidateQueries();
        return { bookmarked: false };
      }
      await db.insert(schema.bookmarks).values({
        kind: args.kind, ref: args.ref, title: args.title, snippet: args.snippet,
      });
      ctx.invalidateQueries();
      return { bookmarked: true };
    },
  }),

  getTasbeeh: defineAction({
    description: "Returns today's tasbeeh counts per dhikr and the last 30 days of history totals.",
    request: z.object({}),
    response: z.object({
      today: z.array(z.object({ dhikr: z.string(), count: z.number(), target: z.number() })),
      history: z.array(z.object({ day: z.string(), total: z.number() })),
      lifetimeTotal: z.number(),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.tasbeehLogs).orderBy(desc(schema.tasbeehLogs.day));
      const todayStr = new Date().toISOString().slice(0, 10);
      const byDay = new Map<string, number>();
      let lifetime = 0;
      for (const r of rows) {
        byDay.set(r.day, (byDay.get(r.day) ?? 0) + r.count);
        lifetime += r.count;
      }
      return {
        today: rows.filter((r) => r.day === todayStr).map((r) => ({ dhikr: r.dhikr, count: r.count, target: r.target })),
        history: [...byDay.entries()].slice(0, 30).map(([day, total]) => ({ day, total })),
        lifetimeTotal: lifetime,
      };
    },
  }),

  addTasbeeh: defineAction({
    description: "Adds counts to today's tasbeeh total for a dhikr (from the counter when a cycle completes or on save).",
    request: z.object({ dhikr: z.string().min(1), add: z.number().int().min(1).max(100000), target: z.number().int().min(1).max(100000) }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      const day = new Date().toISOString().slice(0, 10);
      const existing = await db
        .select().from(schema.tasbeehLogs)
        .where(and(eq(schema.tasbeehLogs.day, day), eq(schema.tasbeehLogs.dhikr, args.dhikr)))
        .limit(1);
      if (existing[0]) {
        await db
          .update(schema.tasbeehLogs)
          .set({ count: existing[0].count + args.add, target: args.target, updatedAt: new Date() })
          .where(eq(schema.tasbeehLogs.id, existing[0].id));
      } else {
        await db.insert(schema.tasbeehLogs).values({ day, dhikr: args.dhikr, count: args.add, target: args.target });
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  getProgress: defineAction({
    description: "Returns the saved Quran reading position (surah and ayah).",
    request: z.object({}),
    response: z.object({ surah: z.number(), ayah: z.number() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.readingProgress).limit(1);
      return rows[0] ? { surah: rows[0].surah, ayah: rows[0].ayah } : { surah: 1, ayah: 1 };
    },
  }),

  saveProgress: defineAction({
    description: "Saves the Quran reading position.",
    request: z.object({ surah: z.number().int().min(1).max(114), ayah: z.number().int().min(1) }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      await db
        .insert(schema.readingProgress)
        .values({ id: 1, surah: args.surah, ayah: args.ayah })
        .onConflictDoUpdate({
          target: schema.readingProgress.id,
          set: { surah: args.surah, ayah: args.ayah, updatedAt: new Date() },
        });
      return { ok: true };
    },
  }),

  getFasting: defineAction({
    description: "Returns the fasting log entries for a list of days (YYYY-MM-DD).",
    request: z.object({ days: z.array(z.string()).max(40) }),
    response: z.object({ entries: z.array(z.object({ day: z.string(), kept: z.boolean() })) }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.fastingLog);
      const map = new Map(rows.map((r) => [r.day, r.kept === 1]));
      return { entries: args.days.filter((d) => map.has(d)).map((d) => ({ day: d, kept: map.get(d)! })) };
    },
  }),

  setFasting: defineAction({
    description: "Marks whether the fast was kept on a given day (YYYY-MM-DD).",
    request: z.object({ day: z.string(), kept: z.boolean() }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      await db
        .insert(schema.fastingLog)
        .values({ day: args.day, kept: args.kept ? 1 : 0 })
        .onConflictDoUpdate({ target: schema.fastingLog.day, set: { kept: args.kept ? 1 : 0, updatedAt: new Date() } });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  listArticles: defineAction({
    description: "Lists published Islamic articles and stories (admin-managed), optionally by category.",
    request: z.object({ category: z.string().optional() }),
    response: z.object({
      articles: z.array(z.object({
        id: z.number(), title: z.string(), body: z.string(), category: z.string(),
        language: z.string(), createdAt: z.string(),
      })),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.articles).orderBy(desc(schema.articles.id));
      const filtered = args.category ? rows.filter((r) => r.category === args.category) : rows;
      return {
        articles: filtered.map((r) => ({
          id: r.id, title: r.title, body: r.body, category: r.category,
          language: r.language, createdAt: r.createdAt.toISOString(),
        })),
      };
    },
  }),

  listVideos: defineAction({
    description: "Lists Islamic videos and audio links (admin-managed links to authorized sources), optionally by category.",
    request: z.object({ category: z.string().optional() }),
    response: z.object({
      videos: z.array(z.object({
        id: z.number(), title: z.string(), url: z.string(), category: z.string(), kind: z.string(), createdAt: z.string(),
      })),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.videos).orderBy(desc(schema.videos.id));
      const filtered = args.category ? rows.filter((r) => r.category === args.category) : rows;
      return {
        videos: filtered.map((r) => ({
          id: r.id, title: r.title, url: r.url, category: r.category, kind: r.kind ?? "video",
          createdAt: r.createdAt.toISOString(),
        })),
      };
    },
  }),

  getPublicSettings: defineAction({
    description: "Returns public app settings managed from the admin panel: scheduled home banner, active announcements, the in-app notice, app name/contact, maintenance and Ramadan notes, Zakat default metal prices, and featured content picks.",
    request: z.object({}),
    response: z.object({
      banner: z.string(), announcement: z.string(), featuredVideoId: z.number(),
      announcements: z.array(z.object({ id: z.number(), title: z.string(), body: z.string() })),
      notice: z.object({ id: z.string(), title: z.string(), body: z.string() }).nullable(),
      appName: z.string(), contactEmail: z.string(), contactPhone: z.string(),
      maintenanceNote: z.string(), ramadanNote: z.string(), qadrNote: z.string(),
      goldPricePerGram: z.string(), silverPricePerGram: z.string(),
      featuredSurah: z.number(),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const today = new Date().toISOString().slice(0, 10);
      const featured = Number((await getSetting(db, "featured_video_id")) ?? "");
      const featuredSurah = Number((await getSetting(db, "featured_surah")) ?? "");
      // The home banner only shows inside its admin-set schedule window
      // (blank start/end = unbounded on that side).
      let banner = (await getSetting(db, "home_banner")) ?? "";
      const bStart = (await getSetting(db, "home_banner_start")) ?? "";
      const bEnd = (await getSetting(db, "home_banner_end")) ?? "";
      if (banner && ((bStart && today < bStart) || (bEnd && today > bEnd))) banner = "";
      const annRows = await db.select().from(schema.announcements).orderBy(desc(schema.announcements.id)).catch(() => []);
      const announcements = annRows
        .filter((a) => a.active === 1 && (!a.startDay || today >= a.startDay) && (!a.endDay || today <= a.endDay))
        .map((a) => ({ id: a.id, title: a.title, body: a.body }));
      const noticeId = (await getSetting(db, "notice_id")) ?? "";
      const noticeBody = (await getSetting(db, "notice_body")) ?? "";
      return {
        banner,
        announcement: (await getSetting(db, "announcement")) ?? "",
        featuredVideoId: Number.isInteger(featured) && featured > 0 ? featured : 0,
        announcements,
        notice: noticeId && noticeBody
          ? { id: noticeId, title: (await getSetting(db, "notice_title")) ?? "", body: noticeBody }
          : null,
        appName: (await getSetting(db, "app_name")) ?? "",
        contactEmail: (await getSetting(db, "contact_email")) ?? "",
        contactPhone: (await getSetting(db, "contact_phone")) ?? "",
        maintenanceNote: (await getSetting(db, "maintenance_note")) ?? "",
        ramadanNote: (await getSetting(db, "ramadan_note")) ?? "",
        qadrNote: (await getSetting(db, "qadr_note")) ?? "",
        goldPricePerGram: (await getSetting(db, "gold_price_gram")) ?? "",
        silverPricePerGram: (await getSetting(db, "silver_price_gram")) ?? "",
        featuredSurah: Number.isInteger(featuredSurah) && featuredSurah >= 1 && featuredSurah <= 114 ? featuredSurah : 0,
      };
    },
  }),

  listFaqs: defineAction({
    description: "Lists the published frequently asked questions (admin-managed), in display order.",
    request: z.object({}),
    response: z.object({
      faqs: z.array(z.object({ id: z.number(), question: z.string(), answer: z.string() })),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.faqs).orderBy(schema.faqs.sort, schema.faqs.id);
      return { faqs: rows.map((r) => ({ id: r.id, question: r.question, answer: r.answer })) };
    },
  }),

  submitFeedback: defineAction({
    description: "Sends a user feedback / support message to the admin inbox.",
    request: z.object({
      name: z.string().max(80).default(""),
      contact: z.string().max(120).default(""),
      message: z.string().min(3).max(2000),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      await db.insert(schema.supportMessages).values({
        name: args.name, contact: args.contact, message: args.message, status: "open",
      });
      return { ok: true };
    },
  }),

  listCustomHadith: defineAction({
    description: "Lists hadith entries added by the admin from their own sourced references (labelled as admin-added in the app; the verified streamed collections are separate).",
    request: z.object({}),
    response: z.object({
      entries: z.array(z.object({
        id: z.number(), collection: z.string(), book: z.string(), hadithNumber: z.string(),
        arabic: z.string(), english: z.string(), urdu: z.string(), reference: z.string(),
      })),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.customHadith).orderBy(desc(schema.customHadith.id));
      return {
        entries: rows.map((r) => ({
          id: r.id, collection: r.collection, book: r.book, hadithNumber: r.hadithNumber,
          arabic: r.arabic, english: r.english, urdu: r.urdu, reference: r.reference,
        })),
      };
    },
  }),

  // ---------------- Admin ----------------

  adminStatus: defineAction({
    description: "Reports whether an admin passcode has been set up.",
    request: z.object({}),
    response: z.object({ hasPasscode: z.boolean() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      return { hasPasscode: Boolean(await getSetting(db, "admin_pass_hash")) };
    },
  }),

  adminSetup: defineAction({
    description: "Sets the admin passcode the first time (fails if one already exists).",
    request: z.object({ passcode: z.string().min(6).max(64) }),
    response: z.object({ ok: z.boolean(), error: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (await getSetting(db, "admin_pass_hash")) {
        return { ok: false, error: "Admin passcode is already set. Use change passcode instead." };
      }
      await setSetting(db, "admin_pass_hash", await sha256(args.passcode));
      await logAudit(db, "admin_setup", "Admin passcode created");
      return { ok: true, error: "" };
    },
  }),

  adminLogin: defineAction({
    description: "Verifies an admin passcode.",
    request: z.object({ passcode: z.string().min(1).max(64) }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const ok = await requireAdmin(db, args.passcode);
      if (ok) await logAudit(db, "admin_login", "Admin signed in");
      return { ok };
    },
  }),

  adminChangePasscode: defineAction({
    description: "Changes the admin passcode (requires the current one).",
    request: z.object({ current: z.string(), next: z.string().min(6).max(64) }),
    response: z.object({ ok: z.boolean(), error: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (!(await requireAdmin(db, args.current))) return { ok: false, error: "Current passcode is incorrect." };
      await setSetting(db, "admin_pass_hash", await sha256(args.next));
      await logAudit(db, "admin_passcode_change", "Admin passcode changed");
      return { ok: true, error: "" };
    },
  }),

  adminSaveArticle: defineAction({
    description: "Admin: creates or updates an Islamic article or story.",
    request: z.object({
      passcode: z.string(), id: z.number().optional(),
      title: z.string().min(1), body: z.string().min(1),
      category: z.string().min(1), language: z.string().default("en"),
    }),
    response: z.object({ ok: z.boolean(), error: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (!(await requireAdmin(db, args.passcode))) return { ok: false, error: "Not authorized." };
      if (args.id) {
        await db.update(schema.articles)
          .set({ title: args.title, body: args.body, category: args.category, language: args.language, updatedAt: new Date() })
          .where(eq(schema.articles.id, args.id));
        await logAudit(db, "article_update", `#${args.id} ${args.title}`);
      } else {
        await db.insert(schema.articles).values({ title: args.title, body: args.body, category: args.category, language: args.language });
        await logAudit(db, "article_create", args.title);
      }
      ctx.invalidateQueries();
      return { ok: true, error: "" };
    },
  }),

  adminDeleteArticle: defineAction({
    description: "Admin: deletes an article.",
    request: z.object({ passcode: z.string(), id: z.number() }),
    response: z.object({ ok: z.boolean(), error: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (!(await requireAdmin(db, args.passcode))) return { ok: false, error: "Not authorized." };
      await db.delete(schema.articles).where(eq(schema.articles.id, args.id));
      await logAudit(db, "article_delete", `#${args.id}`);
      ctx.invalidateQueries();
      return { ok: true, error: "" };
    },
  }),

  adminSaveVideo: defineAction({
    description: "Admin: adds or updates an Islamic video or audio link.",
    request: z.object({
      passcode: z.string(), id: z.number().optional(),
      title: z.string().min(1), url: z.string().url(), category: z.string().min(1),
      kind: z.enum(["video", "audio"]).default("video"),
    }),
    response: z.object({ ok: z.boolean(), error: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (!(await requireAdmin(db, args.passcode))) return { ok: false, error: "Not authorized." };
      if (args.id) {
        await db.update(schema.videos)
          .set({ title: args.title, url: args.url, category: args.category, kind: args.kind })
          .where(eq(schema.videos.id, args.id));
        await logAudit(db, "video_update", `#${args.id} ${args.title}`);
      } else {
        await db.insert(schema.videos).values({ title: args.title, url: args.url, category: args.category, kind: args.kind });
        await logAudit(db, "video_create", args.title);
      }
      ctx.invalidateQueries();
      return { ok: true, error: "" };
    },
  }),

  adminDeleteVideo: defineAction({
    description: "Admin: deletes a video entry.",
    request: z.object({ passcode: z.string(), id: z.number() }),
    response: z.object({ ok: z.boolean(), error: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (!(await requireAdmin(db, args.passcode))) return { ok: false, error: "Not authorized." };
      await db.delete(schema.videos).where(eq(schema.videos.id, args.id));
      await logAudit(db, "video_delete", `#${args.id}`);
      ctx.invalidateQueries();
      return { ok: true, error: "" };
    },
  }),

  adminAddDua: defineAction({
    description: "Admin: adds a custom dua (built-in verified duas cannot be edited or deleted).",
    request: z.object({
      passcode: z.string(), category: z.string().min(1), title: z.string().default(""),
      arabic: z.string().min(1), urdu: z.string().default(""), english: z.string().default(""),
      reference: z.string().default(""),
    }),
    response: z.object({ ok: z.boolean(), error: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (!(await requireAdmin(db, args.passcode))) return { ok: false, error: "Not authorized." };
      await db.insert(schema.customDuas).values({
        category: args.category, title: args.title, arabic: args.arabic,
        urdu: args.urdu, english: args.english, reference: args.reference,
      });
      await logAudit(db, "dua_create", args.title || args.category);
      ctx.invalidateQueries();
      return { ok: true, error: "" };
    },
  }),

  adminDeleteDua: defineAction({
    description: "Admin: deletes an admin-added dua by its numeric id.",
    request: z.object({ passcode: z.string(), id: z.number() }),
    response: z.object({ ok: z.boolean(), error: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (!(await requireAdmin(db, args.passcode))) return { ok: false, error: "Not authorized." };
      await db.delete(schema.customDuas).where(eq(schema.customDuas.id, args.id));
      await logAudit(db, "dua_delete", `#${args.id}`);
      ctx.invalidateQueries();
      return { ok: true, error: "" };
    },
  }),

  adminSetSetting: defineAction({
    description: "Admin: sets an app setting. Keys: home_banner (+ home_banner_start/end schedule), announcement, daily_ayah_override ('surah:ayah'), daily_hadith_override ('collection:section:index'), daily_dua_override (dua id), featured_video_id, featured_surah, notice_title/notice_body/notice_id (in-app notice), app_name, contact_email, contact_phone, maintenance_note, ramadan_note, qadr_note, gold_price_gram, silver_price_gram, default_city/country/method/school/hijri_adjust.",
    request: z.object({
      passcode: z.string(),
      key: z.enum([
        "home_banner", "home_banner_start", "home_banner_end", "announcement",
        "daily_ayah_override", "daily_hadith_override", "daily_dua_override",
        "featured_video_id", "featured_surah",
        "notice_title", "notice_body", "notice_id",
        "app_name", "contact_email", "contact_phone", "maintenance_note",
        "ramadan_note", "qadr_note", "gold_price_gram", "silver_price_gram",
        "default_city", "default_country", "default_method", "default_school", "default_hijri_adjust",
      ]),
      value: z.string().max(4000),
    }),
    response: z.object({ ok: z.boolean(), error: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (!(await requireAdmin(db, args.passcode))) return { ok: false, error: "Not authorized." };
      await setSetting(db, args.key, args.value);
      await logAudit(db, "setting_change", args.key);
      ctx.invalidateQueries();
      return { ok: true, error: "" };
    },
  }),

  adminGetSettings: defineAction({
    description: "Admin: reads all current admin-managed settings values.",
    request: z.object({ passcode: z.string() }),
    response: z.object({
      ok: z.boolean(),
      values: z.record(z.string(), z.string()),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const KEYS = [
        "home_banner", "home_banner_start", "home_banner_end", "announcement",
        "daily_ayah_override", "daily_hadith_override", "daily_dua_override",
        "featured_video_id", "featured_surah",
        "notice_title", "notice_body", "notice_id",
        "app_name", "contact_email", "contact_phone", "maintenance_note",
        "ramadan_note", "qadr_note", "gold_price_gram", "silver_price_gram",
        "default_city", "default_country", "default_method", "default_school", "default_hijri_adjust",
      ] as const;
      if (!(await requireAdmin(db, args.passcode))) return { ok: false, values: {} };
      const values: Record<string, string> = {};
      for (const k of KEYS) values[k] = (await getSetting(db, k)) ?? "";
      return { ok: true, values };
    },
  }),

  adminStats: defineAction({
    description: "Admin: returns content and activity statistics plus the recent audit log.",
    request: z.object({ passcode: z.string() }),
    response: z.object({
      ok: z.boolean(),
      articles: z.number(), videos: z.number(), customDuas: z.number(),
      bookmarks: z.number(), tasbeehTotal: z.number(), tasbeehDays: z.number(),
      fastingDaysKept: z.number(),
      supportOpen: z.number(), faqs: z.number(), announcements: z.number(),
      scheduledDays: z.number(), customHadith: z.number(),
      readingSurah: z.number(), readingAyah: z.number(), dailyCachedDays: z.number(),
      audit: z.array(z.object({ id: z.number(), action: z.string(), detail: z.string(), createdAt: z.string() })),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const empty = {
        ok: false, articles: 0, videos: 0, customDuas: 0, bookmarks: 0, tasbeehTotal: 0, tasbeehDays: 0,
        fastingDaysKept: 0, supportOpen: 0, faqs: 0, announcements: 0, scheduledDays: 0, customHadith: 0,
        readingSurah: 1, readingAyah: 1, dailyCachedDays: 0, audit: [] as any[],
      };
      if (!(await requireAdmin(db, args.passcode))) return empty;
      const [a, v, d, b, t, f, logs, sup, fq, ann, sch, ch, prog, dc] = await Promise.all([
        db.select().from(schema.articles),
        db.select().from(schema.videos),
        db.select().from(schema.customDuas),
        db.select().from(schema.bookmarks),
        db.select().from(schema.tasbeehLogs),
        db.select().from(schema.fastingLog),
        db.select().from(schema.auditLogs).orderBy(desc(schema.auditLogs.id)).limit(30),
        db.select().from(schema.supportMessages),
        db.select().from(schema.faqs),
        db.select().from(schema.announcements),
        db.select().from(schema.scheduledContent),
        db.select().from(schema.customHadith),
        db.select().from(schema.readingProgress).limit(1),
        db.select().from(schema.dailyContent),
      ]);
      return {
        ok: true,
        articles: a.length, videos: v.length, customDuas: d.length, bookmarks: b.length,
        tasbeehTotal: t.reduce((s, r) => s + r.count, 0),
        tasbeehDays: new Set(t.map((r) => r.day)).size,
        fastingDaysKept: f.filter((r) => r.kept === 1).length,
        supportOpen: sup.filter((m) => m.status === "open").length,
        faqs: fq.length, announcements: ann.length, scheduledDays: sch.length, customHadith: ch.length,
        readingSurah: prog[0]?.surah ?? 1, readingAyah: prog[0]?.ayah ?? 1,
        dailyCachedDays: dc.length,
        audit: logs.map((l) => ({ id: l.id, action: l.action, detail: l.detail, createdAt: l.createdAt.toISOString() })),
      };
    },
  }),

  // ---- Announcements manager ----

  adminListAnnouncements: defineAction({
    description: "Admin: lists all announcements (including inactive and out-of-window ones).",
    request: z.object({ passcode: z.string() }),
    response: z.object({
      ok: z.boolean(),
      items: z.array(z.object({
        id: z.number(), title: z.string(), body: z.string(),
        startDay: z.string(), endDay: z.string(), active: z.boolean(),
      })),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (!(await requireAdmin(db, args.passcode))) return { ok: false, items: [] };
      const rows = await db.select().from(schema.announcements).orderBy(desc(schema.announcements.id));
      return {
        ok: true,
        items: rows.map((r) => ({
          id: r.id, title: r.title, body: r.body,
          startDay: r.startDay, endDay: r.endDay, active: r.active === 1,
        })),
      };
    },
  }),

  adminSaveAnnouncement: defineAction({
    description: "Admin: creates or updates an announcement shown on Home between its start and end days.",
    request: z.object({
      passcode: z.string(), id: z.number().optional(),
      title: z.string().max(200).default(""), body: z.string().min(1).max(2000),
      startDay: z.string().max(10).default(""), endDay: z.string().max(10).default(""),
      active: z.boolean().default(true),
    }),
    response: z.object({ ok: z.boolean(), error: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (!(await requireAdmin(db, args.passcode))) return { ok: false, error: "Not authorized." };
      const vals = { title: args.title, body: args.body, startDay: args.startDay, endDay: args.endDay, active: args.active ? 1 : 0 };
      if (args.id) {
        await db.update(schema.announcements).set(vals).where(eq(schema.announcements.id, args.id));
        await logAudit(db, "announcement_update", `#${args.id}`);
      } else {
        await db.insert(schema.announcements).values(vals);
        await logAudit(db, "announcement_create", args.title || args.body.slice(0, 40));
      }
      ctx.invalidateQueries();
      return { ok: true, error: "" };
    },
  }),

  adminDeleteAnnouncement: defineAction({
    description: "Admin: deletes an announcement.",
    request: z.object({ passcode: z.string(), id: z.number() }),
    response: z.object({ ok: z.boolean(), error: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (!(await requireAdmin(db, args.passcode))) return { ok: false, error: "Not authorized." };
      await db.delete(schema.announcements).where(eq(schema.announcements.id, args.id));
      await logAudit(db, "announcement_delete", `#${args.id}`);
      ctx.invalidateQueries();
      return { ok: true, error: "" };
    },
  }),

  // ---- FAQ manager ----

  adminSaveFaq: defineAction({
    description: "Admin: creates or updates a frequently asked question.",
    request: z.object({
      passcode: z.string(), id: z.number().optional(),
      question: z.string().min(1).max(500), answer: z.string().min(1).max(4000),
      sort: z.number().int().min(0).max(999).default(0),
    }),
    response: z.object({ ok: z.boolean(), error: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (!(await requireAdmin(db, args.passcode))) return { ok: false, error: "Not authorized." };
      if (args.id) {
        await db.update(schema.faqs).set({ question: args.question, answer: args.answer, sort: args.sort }).where(eq(schema.faqs.id, args.id));
        await logAudit(db, "faq_update", `#${args.id}`);
      } else {
        await db.insert(schema.faqs).values({ question: args.question, answer: args.answer, sort: args.sort });
        await logAudit(db, "faq_create", args.question.slice(0, 60));
      }
      ctx.invalidateQueries();
      return { ok: true, error: "" };
    },
  }),

  adminDeleteFaq: defineAction({
    description: "Admin: deletes a frequently asked question.",
    request: z.object({ passcode: z.string(), id: z.number() }),
    response: z.object({ ok: z.boolean(), error: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (!(await requireAdmin(db, args.passcode))) return { ok: false, error: "Not authorized." };
      await db.delete(schema.faqs).where(eq(schema.faqs.id, args.id));
      await logAudit(db, "faq_delete", `#${args.id}`);
      ctx.invalidateQueries();
      return { ok: true, error: "" };
    },
  }),

  // ---- Support inbox ----

  adminListSupport: defineAction({
    description: "Admin: lists user feedback / support messages, newest first.",
    request: z.object({ passcode: z.string() }),
    response: z.object({
      ok: z.boolean(),
      items: z.array(z.object({
        id: z.number(), name: z.string(), contact: z.string(), message: z.string(),
        status: z.string(), createdAt: z.string(),
      })),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (!(await requireAdmin(db, args.passcode))) return { ok: false, items: [] };
      const rows = await db.select().from(schema.supportMessages).orderBy(desc(schema.supportMessages.id)).limit(100);
      return {
        ok: true,
        items: rows.map((r) => ({
          id: r.id, name: r.name, contact: r.contact, message: r.message,
          status: r.status, createdAt: r.createdAt.toISOString(),
        })),
      };
    },
  }),

  adminSetSupportStatus: defineAction({
    description: "Admin: changes a support message's status (open, answered, closed).",
    request: z.object({ passcode: z.string(), id: z.number(), status: z.enum(["open", "answered", "closed"]) }),
    response: z.object({ ok: z.boolean(), error: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (!(await requireAdmin(db, args.passcode))) return { ok: false, error: "Not authorized." };
      await db.update(schema.supportMessages).set({ status: args.status }).where(eq(schema.supportMessages.id, args.id));
      await logAudit(db, "support_status", `#${args.id} → ${args.status}`);
      ctx.invalidateQueries();
      return { ok: true, error: "" };
    },
  }),

  adminDeleteSupport: defineAction({
    description: "Admin: deletes a support message.",
    request: z.object({ passcode: z.string(), id: z.number() }),
    response: z.object({ ok: z.boolean(), error: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (!(await requireAdmin(db, args.passcode))) return { ok: false, error: "Not authorized." };
      await db.delete(schema.supportMessages).where(eq(schema.supportMessages.id, args.id));
      await logAudit(db, "support_delete", `#${args.id}`);
      ctx.invalidateQueries();
      return { ok: true, error: "" };
    },
  }),

  // ---- Daily content scheduling ----

  adminListSchedule: defineAction({
    description: "Admin: lists scheduled daily-content days (ayah/hadith/dua picks per date).",
    request: z.object({ passcode: z.string() }),
    response: z.object({
      ok: z.boolean(),
      items: z.array(z.object({ day: z.string(), ayahRef: z.string(), hadithRef: z.string(), duaId: z.string() })),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (!(await requireAdmin(db, args.passcode))) return { ok: false, items: [] };
      const rows = await db.select().from(schema.scheduledContent).orderBy(schema.scheduledContent.day);
      return { ok: true, items: rows.map((r) => ({ day: r.day, ayahRef: r.ayahRef, hadithRef: r.hadithRef, duaId: r.duaId })) };
    },
  }),

  adminSaveSchedule: defineAction({
    description: "Admin: schedules (or updates) the daily ayah/hadith/dua for one date (YYYY-MM-DD). Blank fields fall back to the standing overrides/rotation.",
    request: z.object({
      passcode: z.string(), day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      ayahRef: z.string().max(20).default(""), hadithRef: z.string().max(40).default(""),
      duaId: z.string().max(60).default(""),
    }),
    response: z.object({ ok: z.boolean(), error: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (!(await requireAdmin(db, args.passcode))) return { ok: false, error: "Not authorized." };
      if (args.ayahRef && !/^\d+:\d+$/.test(args.ayahRef)) return { ok: false, error: "Ayah must look like 2:255." };
      if (args.hadithRef && !/^\w+:\d+:\d+$/.test(args.hadithRef)) return { ok: false, error: "Hadith must look like bukhari:1:0." };
      await db
        .insert(schema.scheduledContent)
        .values({ day: args.day, ayahRef: args.ayahRef, hadithRef: args.hadithRef, duaId: args.duaId })
        .onConflictDoUpdate({
          target: schema.scheduledContent.day,
          set: { ayahRef: args.ayahRef, hadithRef: args.hadithRef, duaId: args.duaId, updatedAt: new Date() },
        });
      // If the scheduled day is today, drop today's cached daily content so
      // the new pick appears immediately.
      const today = new Date().toISOString().slice(0, 10);
      if (args.day === today) await db.delete(schema.dailyContent).where(eq(schema.dailyContent.day, today));
      await logAudit(db, "schedule_set", args.day);
      ctx.invalidateQueries();
      return { ok: true, error: "" };
    },
  }),

  adminDeleteSchedule: defineAction({
    description: "Admin: removes a scheduled daily-content day.",
    request: z.object({ passcode: z.string(), day: z.string() }),
    response: z.object({ ok: z.boolean(), error: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (!(await requireAdmin(db, args.passcode))) return { ok: false, error: "Not authorized." };
      await db.delete(schema.scheduledContent).where(eq(schema.scheduledContent.day, args.day));
      const today = new Date().toISOString().slice(0, 10);
      if (args.day === today) await db.delete(schema.dailyContent).where(eq(schema.dailyContent.day, today));
      await logAudit(db, "schedule_delete", args.day);
      ctx.invalidateQueries();
      return { ok: true, error: "" };
    },
  }),

  adminRefreshDailyNow: defineAction({
    description: "Admin: recomputes today's daily ayah/hadith/dua/prayer content right now (instead of waiting for the daily refresh).",
    request: z.object({ passcode: z.string() }),
    response: z.object({ ok: z.boolean(), error: z.string(), day: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (!(await requireAdmin(db, args.passcode))) return { ok: false, error: "Not authorized.", day: "" };
      const now = new Date();
      const day = now.toISOString().slice(0, 10);
      const payload = await computeDaily(db, day, now);
      await db
        .insert(schema.dailyContent)
        .values({ day, payload: JSON.stringify(payload) })
        .onConflictDoUpdate({ target: schema.dailyContent.day, set: { payload: JSON.stringify(payload), updatedAt: new Date() } });
      await logAudit(db, "daily_refresh_manual", day);
      ctx.invalidateQueries();
      return { ok: true, error: "", day };
    },
  }),

  // ---- Categories manager ----

  adminListCategories: defineAction({
    description: "Admin: lists the admin-added content categories.",
    request: z.object({ passcode: z.string() }),
    response: z.object({
      ok: z.boolean(),
      items: z.array(z.object({ id: z.number(), kind: z.string(), name: z.string() })),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (!(await requireAdmin(db, args.passcode))) return { ok: false, items: [] };
      const rows = await db.select().from(schema.contentCategories).orderBy(schema.contentCategories.kind, schema.contentCategories.id);
      return { ok: true, items: rows.map((r) => ({ id: r.id, kind: r.kind, name: r.name })) };
    },
  }),

  adminAddCategory: defineAction({
    description: "Admin: adds a custom content category (kind: article, video or dua).",
    request: z.object({ passcode: z.string(), kind: z.enum(["article", "video", "dua"]), name: z.string().min(1).max(60) }),
    response: z.object({ ok: z.boolean(), error: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (!(await requireAdmin(db, args.passcode))) return { ok: false, error: "Not authorized." };
      const existing = await db.select().from(schema.contentCategories);
      if (existing.some((c) => c.kind === args.kind && c.name.toLowerCase() === args.name.toLowerCase())) {
        return { ok: false, error: "That category already exists." };
      }
      await db.insert(schema.contentCategories).values({ kind: args.kind, name: args.name });
      await logAudit(db, "category_create", `${args.kind}: ${args.name}`);
      ctx.invalidateQueries();
      return { ok: true, error: "" };
    },
  }),

  adminDeleteCategory: defineAction({
    description: "Admin: deletes an admin-added content category (built-in categories cannot be deleted; content already using it keeps its label).",
    request: z.object({ passcode: z.string(), id: z.number() }),
    response: z.object({ ok: z.boolean(), error: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (!(await requireAdmin(db, args.passcode))) return { ok: false, error: "Not authorized." };
      await db.delete(schema.contentCategories).where(eq(schema.contentCategories.id, args.id));
      await logAudit(db, "category_delete", `#${args.id}`);
      ctx.invalidateQueries();
      return { ok: true, error: "" };
    },
  }),

  // ---- Duas manager (list + edit for admin-added duas) ----

  adminListCustomDuas: defineAction({
    description: "Admin: lists the admin-added duas (built-in verified duas are not editable).",
    request: z.object({ passcode: z.string() }),
    response: z.object({
      ok: z.boolean(),
      items: z.array(z.object({
        id: z.number(), category: z.string(), title: z.string(), arabic: z.string(),
        urdu: z.string(), english: z.string(), reference: z.string(),
      })),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (!(await requireAdmin(db, args.passcode))) return { ok: false, items: [] };
      const rows = await db.select().from(schema.customDuas).orderBy(desc(schema.customDuas.id));
      return {
        ok: true,
        items: rows.map((r) => ({
          id: r.id, category: r.category, title: r.title, arabic: r.arabic,
          urdu: r.urdu, english: r.english, reference: r.reference,
        })),
      };
    },
  }),

  adminUpdateDua: defineAction({
    description: "Admin: edits an admin-added dua.",
    request: z.object({
      passcode: z.string(), id: z.number(), category: z.string().min(1), title: z.string().default(""),
      arabic: z.string().min(1), urdu: z.string().default(""), english: z.string().default(""),
      reference: z.string().default(""),
    }),
    response: z.object({ ok: z.boolean(), error: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (!(await requireAdmin(db, args.passcode))) return { ok: false, error: "Not authorized." };
      await db.update(schema.customDuas)
        .set({ category: args.category, title: args.title, arabic: args.arabic, urdu: args.urdu, english: args.english, reference: args.reference })
        .where(eq(schema.customDuas.id, args.id));
      await logAudit(db, "dua_update", `#${args.id} ${args.title || args.category}`);
      ctx.invalidateQueries();
      return { ok: true, error: "" };
    },
  }),

  // ---- Hadith entries manager (admin's own sourced entries) ----

  adminSaveHadithEntry: defineAction({
    description: "Admin: adds or edits an admin-sourced hadith entry (shown in the app clearly labelled as admin-added, with its reference; the verified streamed collections are never modified).",
    request: z.object({
      passcode: z.string(), id: z.number().optional(),
      collection: z.string().min(1).max(120), book: z.string().max(200).default(""),
      hadithNumber: z.string().max(40).default(""),
      arabic: z.string().max(6000).default(""), english: z.string().max(6000).default(""),
      urdu: z.string().max(6000).default(""), reference: z.string().min(1).max(300),
    }),
    response: z.object({ ok: z.boolean(), error: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (!(await requireAdmin(db, args.passcode))) return { ok: false, error: "Not authorized." };
      const vals = {
        collection: args.collection, book: args.book, hadithNumber: args.hadithNumber,
        arabic: args.arabic, english: args.english, urdu: args.urdu, reference: args.reference,
      };
      if (args.id) {
        await db.update(schema.customHadith).set(vals).where(eq(schema.customHadith.id, args.id));
        await logAudit(db, "hadith_entry_update", `#${args.id}`);
      } else {
        await db.insert(schema.customHadith).values(vals);
        await logAudit(db, "hadith_entry_create", `${args.collection} ${args.hadithNumber}`);
      }
      ctx.invalidateQueries();
      return { ok: true, error: "" };
    },
  }),

  adminDeleteHadithEntry: defineAction({
    description: "Admin: deletes an admin-added hadith entry.",
    request: z.object({ passcode: z.string(), id: z.number() }),
    response: z.object({ ok: z.boolean(), error: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (!(await requireAdmin(db, args.passcode))) return { ok: false, error: "Not authorized." };
      await db.delete(schema.customHadith).where(eq(schema.customHadith.id, args.id));
      await logAudit(db, "hadith_entry_delete", `#${args.id}`);
      ctx.invalidateQueries();
      return { ok: true, error: "" };
    },
  }),

  // ---- Asma ul Husna notes ----

  adminListNameNotes: defineAction({
    description: "Admin: lists the saved notes / audio links for the Names of Allah.",
    request: z.object({ passcode: z.string() }),
    response: z.object({
      ok: z.boolean(),
      items: z.array(z.object({ number: z.number(), note: z.string(), audioUrl: z.string() })),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (!(await requireAdmin(db, args.passcode))) return { ok: false, items: [] };
      const rows = await db.select().from(schema.nameNotes).orderBy(schema.nameNotes.number);
      return { ok: true, items: rows.map((r) => ({ number: r.number, note: r.note, audioUrl: r.audioUrl })) };
    },
  }),

  adminSetNameNote: defineAction({
    description: "Admin: saves (or clears, with both fields blank) a note and/or pronunciation audio link for one Name of Allah (1-99).",
    request: z.object({
      passcode: z.string(), number: z.number().int().min(1).max(99),
      note: z.string().max(2000).default(""), audioUrl: z.string().max(500).default(""),
    }),
    response: z.object({ ok: z.boolean(), error: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (!(await requireAdmin(db, args.passcode))) return { ok: false, error: "Not authorized." };
      if (args.audioUrl && !/^https?:\/\//.test(args.audioUrl)) return { ok: false, error: "Audio link must start with http:// or https://." };
      if (!args.note && !args.audioUrl) {
        await db.delete(schema.nameNotes).where(eq(schema.nameNotes.number, args.number));
      } else {
        await db
          .insert(schema.nameNotes)
          .values({ number: args.number, note: args.note, audioUrl: args.audioUrl })
          .onConflictDoUpdate({ target: schema.nameNotes.number, set: { note: args.note, audioUrl: args.audioUrl } });
      }
      await logAudit(db, "name_note_set", `#${args.number}`);
      ctx.invalidateQueries();
      return { ok: true, error: "" };
    },
  }),

  // ---- Analytics ----

  adminAnalytics: defineAction({
    description: "Admin: simple analytics from the stored activity — tasbeeh totals per dhikr, tasbeeh per day for the last 14 days, bookmarks by kind, most-bookmarked references, and active days.",
    request: z.object({ passcode: z.string() }),
    response: z.object({
      ok: z.boolean(),
      tasbeehByDhikr: z.array(z.object({ dhikr: z.string(), total: z.number() })),
      tasbeehByDay: z.array(z.object({ day: z.string(), total: z.number() })),
      bookmarksByKind: z.array(z.object({ kind: z.string(), count: z.number() })),
      topBookmarks: z.array(z.object({ title: z.string(), count: z.number() })),
      activeDays: z.number(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const empty = { ok: false, tasbeehByDhikr: [], tasbeehByDay: [], bookmarksByKind: [], topBookmarks: [], activeDays: 0 };
      if (!(await requireAdmin(db, args.passcode))) return empty;
      const [logs, marks, fasts] = await Promise.all([
        db.select().from(schema.tasbeehLogs),
        db.select().from(schema.bookmarks),
        db.select().from(schema.fastingLog),
      ]);
      const byDhikr = new Map<string, number>();
      const byDay = new Map<string, number>();
      const active = new Set<string>();
      for (const r of logs) {
        byDhikr.set(r.dhikr, (byDhikr.get(r.dhikr) ?? 0) + r.count);
        byDay.set(r.day, (byDay.get(r.day) ?? 0) + r.count);
        active.add(r.day);
      }
      for (const f of fasts) active.add(f.day);
      const days: { day: string; total: number }[] = [];
      for (let i = 13; i >= 0; i--) {
        const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
        days.push({ day: d, total: byDay.get(d) ?? 0 });
      }
      const byKind = new Map<string, number>();
      const byTitle = new Map<string, number>();
      for (const b of marks) {
        byKind.set(b.kind, (byKind.get(b.kind) ?? 0) + 1);
        byTitle.set(b.title, (byTitle.get(b.title) ?? 0) + 1);
      }
      return {
        ok: true,
        tasbeehByDhikr: [...byDhikr.entries()].map(([dhikr, total]) => ({ dhikr, total })).sort((a, b) => b.total - a.total),
        tasbeehByDay: days,
        bookmarksByKind: [...byKind.entries()].map(([kind, count]) => ({ kind, count })).sort((a, b) => b.count - a.count),
        topBookmarks: [...byTitle.entries()].map(([title, count]) => ({ title, count })).sort((a, b) => b.count - a.count).slice(0, 8),
        activeDays: active.size,
      };
    },
  }),

  // ---- CSV export ----

  adminExportCsv: defineAction({
    description: "Admin: exports stored user activity as CSV text (tasbeeh logs, bookmarks, or fasting log) for download.",
    request: z.object({ passcode: z.string(), kind: z.enum(["tasbeeh", "bookmarks", "fasting"]) }),
    response: z.object({ ok: z.boolean(), filename: z.string(), csv: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (!(await requireAdmin(db, args.passcode))) return { ok: false, filename: "", csv: "" };
      const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
      if (args.kind === "tasbeeh") {
        const rows = await db.select().from(schema.tasbeehLogs).orderBy(schema.tasbeehLogs.day);
        const csv = ["day,dhikr,count,target", ...rows.map((r) => [r.day, esc(r.dhikr), r.count, r.target].join(","))].join("\n");
        return { ok: true, filename: "noor-tasbeeh.csv", csv };
      }
      if (args.kind === "bookmarks") {
        const rows = await db.select().from(schema.bookmarks).orderBy(desc(schema.bookmarks.id));
        const csv = ["kind,ref,title,saved_on", ...rows.map((r) => [esc(r.kind), esc(r.ref), esc(r.title), r.createdAt.toISOString()].join(","))].join("\n");
        return { ok: true, filename: "noor-bookmarks.csv", csv };
      }
      const rows = await db.select().from(schema.fastingLog).orderBy(schema.fastingLog.day);
      const csv = ["day,fast_kept", ...rows.map((r) => [r.day, r.kept === 1 ? "yes" : "no"].join(","))].join("\n");
      return { ok: true, filename: "noor-fasting.csv", csv };
    },
  }),

  // ---- Backup & restore ----

  adminExportBackup: defineAction({
    description: "Admin: exports a full JSON backup of the admin-managed content and settings (never the admin passcode hash).",
    request: z.object({ passcode: z.string() }),
    response: z.object({ ok: z.boolean(), backup: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (!(await requireAdmin(db, args.passcode))) return { ok: false, backup: "" };
      const [articlesR, videosR, duasR, annR, faqR, catR, hadR, noteR, schedR, settingsR] = await Promise.all([
        db.select().from(schema.articles),
        db.select().from(schema.videos),
        db.select().from(schema.customDuas),
        db.select().from(schema.announcements),
        db.select().from(schema.faqs),
        db.select().from(schema.contentCategories),
        db.select().from(schema.customHadith),
        db.select().from(schema.nameNotes),
        db.select().from(schema.scheduledContent),
        db.select().from(schema.settings),
      ]);
      const backup = {
        app: "noor-e-islam", version: 1, exportedAt: new Date().toISOString(),
        articles: articlesR.map(({ id, createdAt, updatedAt, ...r }) => r),
        videos: videosR.map(({ id, createdAt, ...r }) => r),
        customDuas: duasR.map(({ id, createdAt, ...r }) => r),
        announcements: annR.map(({ id, createdAt, ...r }) => r),
        faqs: faqR.map(({ id, createdAt, ...r }) => r),
        contentCategories: catR.map(({ id, createdAt, ...r }) => r),
        customHadith: hadR.map(({ id, createdAt, ...r }) => r),
        nameNotes: noteR,
        scheduledContent: schedR.map(({ updatedAt, ...r }) => r),
        settings: Object.fromEntries(settingsR.filter((s) => s.key !== "admin_pass_hash").map((s) => [s.key, s.value])),
      };
      await logAudit(db, "backup_export", "Full content backup exported");
      return { ok: true, backup: JSON.stringify(backup, null, 2) };
    },
  }),

  adminImportBackup: defineAction({
    description: "Admin: restores a JSON backup produced by adminExportBackup. Replaces admin-managed content tables and settings (the passcode is never touched).",
    request: z.object({ passcode: z.string(), backup: z.string().max(8_000_000) }),
    response: z.object({ ok: z.boolean(), error: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (!(await requireAdmin(db, args.passcode))) return { ok: false, error: "Not authorized." };
      let data: any;
      try { data = JSON.parse(args.backup); } catch { return { ok: false, error: "That file is not valid JSON." }; }
      if (!data || data.app !== "noor-e-islam" || typeof data !== "object") {
        return { ok: false, error: "That does not look like a Noor e Islam backup file." };
      }
      const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
      const str = (v: unknown, max = 10000) => String(v ?? "").slice(0, max);
      // Replace content tables with the backup's rows.
      await db.delete(schema.articles);
      for (const r of arr(data.articles)) {
        await db.insert(schema.articles).values({ title: str(r.title, 500), body: str(r.body, 60000), category: str(r.category, 120) || "Articles", language: str(r.language, 10) || "en" });
      }
      await db.delete(schema.videos);
      for (const r of arr(data.videos)) {
        if (!/^https?:\/\//.test(str(r.url, 1000))) continue;
        await db.insert(schema.videos).values({ title: str(r.title, 500), url: str(r.url, 1000), category: str(r.category, 120) || "Lectures", kind: r.kind === "audio" ? "audio" : "video" });
      }
      await db.delete(schema.customDuas);
      for (const r of arr(data.customDuas)) {
        await db.insert(schema.customDuas).values({ category: str(r.category, 120), title: str(r.title, 300), arabic: str(r.arabic, 6000), urdu: str(r.urdu, 6000), english: str(r.english, 6000), reference: str(r.reference, 300) });
      }
      await db.delete(schema.announcements);
      for (const r of arr(data.announcements)) {
        await db.insert(schema.announcements).values({ title: str(r.title, 200), body: str(r.body, 2000), startDay: str(r.startDay, 10), endDay: str(r.endDay, 10), active: r.active === 0 ? 0 : 1 });
      }
      await db.delete(schema.faqs);
      for (const r of arr(data.faqs)) {
        await db.insert(schema.faqs).values({ question: str(r.question, 500), answer: str(r.answer, 4000), sort: Number(r.sort) || 0 });
      }
      await db.delete(schema.contentCategories);
      for (const r of arr(data.contentCategories)) {
        if (!["article", "video", "dua"].includes(String(r.kind))) continue;
        await db.insert(schema.contentCategories).values({ kind: String(r.kind), name: str(r.name, 60) });
      }
      await db.delete(schema.customHadith);
      for (const r of arr(data.customHadith)) {
        await db.insert(schema.customHadith).values({ collection: str(r.collection, 120), book: str(r.book, 200), hadithNumber: str(r.hadithNumber, 40), arabic: str(r.arabic, 6000), english: str(r.english, 6000), urdu: str(r.urdu, 6000), reference: str(r.reference, 300) });
      }
      await db.delete(schema.nameNotes);
      for (const r of arr(data.nameNotes)) {
        const num = Number(r.number);
        if (!Number.isInteger(num) || num < 1 || num > 99) continue;
        await db.insert(schema.nameNotes).values({ number: num, note: str(r.note, 2000), audioUrl: str(r.audioUrl, 500) });
      }
      await db.delete(schema.scheduledContent);
      for (const r of arr(data.scheduledContent)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(str(r.day, 10))) continue;
        await db.insert(schema.scheduledContent).values({ day: str(r.day, 10), ayahRef: str(r.ayahRef, 20), hadithRef: str(r.hadithRef, 40), duaId: str(r.duaId, 60) });
      }
      if (data.settings && typeof data.settings === "object") {
        for (const [k, v] of Object.entries(data.settings as Record<string, unknown>)) {
          if (k === "admin_pass_hash") continue;
          await setSetting(db, k, String(v ?? "").slice(0, 4000));
        }
      }
      await logAudit(db, "backup_import", "Content restored from backup");
      ctx.invalidateQueries();
      return { ok: true, error: "" };
    },
  }),

  // ---- Content search ----

  adminSearch: defineAction({
    description: "Admin: searches all admin-managed content (articles, videos/audio, duas, FAQs, announcements, hadith entries) for a word.",
    request: z.object({ passcode: z.string(), q: z.string().min(2).max(80) }),
    response: z.object({
      ok: z.boolean(),
      results: z.array(z.object({ type: z.string(), title: z.string(), detail: z.string() })),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (!(await requireAdmin(db, args.passcode))) return { ok: false, results: [] };
      const needle = args.q.toLowerCase();
      const hit = (...fields: string[]) => fields.some((f) => f.toLowerCase().includes(needle));
      const results: { type: string; title: string; detail: string }[] = [];
      const [a, v, d, f, ann, h] = await Promise.all([
        db.select().from(schema.articles),
        db.select().from(schema.videos),
        db.select().from(schema.customDuas),
        db.select().from(schema.faqs),
        db.select().from(schema.announcements),
        db.select().from(schema.customHadith),
      ]);
      for (const r of a) if (hit(r.title, r.body)) results.push({ type: "Article", title: r.title, detail: r.category });
      for (const r of v) if (hit(r.title, r.category)) results.push({ type: r.kind === "audio" ? "Audio" : "Video", title: r.title, detail: r.category });
      for (const r of d) if (hit(r.title, r.category, r.arabic, r.english)) results.push({ type: "Dua (admin)", title: r.title || r.category, detail: r.category });
      for (const bd of BUILTIN_DUAS) if (hit(bd.title, bd.category, bd.english)) results.push({ type: "Dua (built-in)", title: bd.title, detail: bd.category });
      for (const r of f) if (hit(r.question, r.answer)) results.push({ type: "FAQ", title: r.question, detail: "" });
      for (const r of ann) if (hit(r.title, r.body)) results.push({ type: "Announcement", title: r.title || r.body.slice(0, 60), detail: r.active === 1 ? "active" : "inactive" });
      for (const r of h) if (hit(r.collection, r.english, r.reference)) results.push({ type: "Hadith entry", title: `${r.collection} ${r.hadithNumber}`, detail: r.reference });
      return { ok: true, results: results.slice(0, 60) };
    },
  }),

  // ---- User data management ----
  // This installation serves its owner on one account, so there are no
  // separate user accounts to block; this manages the stored user data
  // itself (view counts in the dashboard, clear/reset here).

  adminClearUserData: defineAction({
    description: "Admin: clears one kind of stored user data — bookmarks, tasbeeh history, fasting log, reading progress, or the daily-content cache.",
    request: z.object({ passcode: z.string(), kind: z.enum(["bookmarks", "tasbeeh", "fasting", "progress", "dailyCache"]) }),
    response: z.object({ ok: z.boolean(), error: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (!(await requireAdmin(db, args.passcode))) return { ok: false, error: "Not authorized." };
      if (args.kind === "bookmarks") await db.delete(schema.bookmarks);
      if (args.kind === "tasbeeh") await db.delete(schema.tasbeehLogs);
      if (args.kind === "fasting") await db.delete(schema.fastingLog);
      if (args.kind === "progress") {
        await db.delete(schema.readingProgress);
        await db.insert(schema.readingProgress).values({ id: 1, surah: 1, ayah: 1 });
      }
      if (args.kind === "dailyCache") await db.delete(schema.dailyContent);
      await logAudit(db, "user_data_clear", args.kind);
      ctx.invalidateQueries();
      return { ok: true, error: "" };
    },
  }),
} satisfies ActionsModule;
