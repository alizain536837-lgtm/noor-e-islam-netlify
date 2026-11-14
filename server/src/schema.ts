// Drizzle schema for Noor e Islam — Postgres port of the live SQLite
// schema (server/src/schema.ts in the space).
//
// User-owned state lives here (preferences, bookmarks, tasbeeh history,
// reading progress, fasting log, admin-managed content, settings, audit
// log). Verified religious source texts (Quran, Hadith) are NEVER stored
// here — they stream from their published sources through server actions.
//
// Porting notes (SQLite -> Postgres):
//   - `integer(..., { mode: "timestamp_ms" })` becomes `timestamp(...,
//     { mode: "date" })`: both read back as JS Date objects, so every
//     `.toISOString()` call in actions.ts behaves identically.
//   - `integer().primaryKey({ autoIncrement: true })` becomes
//     `serial().primaryKey()` (Postgres sequence-backed integer).
//   - The two SQLite UNIQUE indexes (bookmarks kind+ref, tasbeeh day+dhikr)
//     are declared here as uniqueIndex() so Drizzle Kit generates them.
//   - Column names, defaults and nullability are otherwise unchanged, so
//     all 72 actions run unmodified against this schema.

import { integer, pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

const ts = (name: string) =>
  timestamp(name, { mode: "date" })
    .notNull()
    .$defaultFn(() => new Date());

// Single-row table (id = 1): the user's app preferences.
export const preferences = pgTable("preferences", {
  id: integer("id").primaryKey(),
  city: text("city").notNull().default("Lahore"),
  country: text("country").notNull().default("Pakistan"),
  latitude: text("latitude"),
  longitude: text("longitude"),
  useCoords: integer("use_coords").notNull().default(0),
  method: integer("method").notNull().default(1),
  school: integer("school").notNull().default(1),
  language: text("language").notNull().default("en"),
  theme: text("theme").notNull().default("dark"),
  reciter: text("reciter").notNull().default("ar.alafasy"),
  showUrdu: integer("show_urdu").notNull().default(1),
  showEnglish: integer("show_english").notNull().default(1),
  arabicFontSize: integer("arabic_font_size").notNull().default(28),
  hijriAdjust: integer("hijri_adjust").notNull().default(0),
  notifyPrayer: integer("notify_prayer").notNull().default(0),
  notifyDaily: integer("notify_daily").notNull().default(0),
  tasbeehVibrate: integer("tasbeeh_vibrate").notNull().default(1),
  updatedAt: ts("updated_at"),
});

export const bookmarks = pgTable(
  "bookmarks",
  {
    id: serial("id").primaryKey(),
    kind: text("kind").notNull(), // ayah | dua | hadith | name
    ref: text("ref").notNull(), // e.g. "2:255", dua id, "bukhari:1"
    title: text("title").notNull(),
    snippet: text("snippet").notNull().default(""),
    createdAt: ts("created_at"),
  },
  (t) => [uniqueIndex("bookmarks_kind_ref").on(t.kind, t.ref)],
);

export const tasbeehLogs = pgTable(
  "tasbeeh_logs",
  {
    id: serial("id").primaryKey(),
    day: text("day").notNull(), // YYYY-MM-DD (local)
    dhikr: text("dhikr").notNull(),
    count: integer("count").notNull().default(0),
    target: integer("target").notNull().default(100),
    updatedAt: ts("updated_at"),
  },
  (t) => [uniqueIndex("tasbeeh_day_dhikr").on(t.day, t.dhikr)],
);

export const readingProgress = pgTable("reading_progress", {
  id: integer("id").primaryKey(),
  surah: integer("surah").notNull().default(1),
  ayah: integer("ayah").notNull().default(1),
  updatedAt: ts("updated_at"),
});

export const fastingLog = pgTable("fasting_log", {
  day: text("day").primaryKey(), // YYYY-MM-DD (local, during Ramadan)
  kept: integer("kept").notNull().default(1),
  updatedAt: ts("updated_at"),
});

// Cached daily content (daily ayah / hadith / hijri), refreshed by the
// daily cron action and on demand.
export const dailyContent = pgTable("daily_content", {
  day: text("day").primaryKey(), // YYYY-MM-DD
  payload: text("payload").notNull(), // JSON
  updatedAt: ts("updated_at"),
});

export const articles = pgTable("articles", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  category: text("category").notNull().default("Articles"),
  language: text("language").notNull().default("en"),
  createdAt: ts("created_at"),
  updatedAt: ts("updated_at"),
});

export const videos = pgTable("videos", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  url: text("url").notNull(),
  category: text("category").notNull().default("Lectures"),
  kind: text("kind").notNull().default("video"), // video | audio
  createdAt: ts("created_at"),
});

export const customDuas = pgTable("custom_duas", {
  id: serial("id").primaryKey(),
  category: text("category").notNull(),
  title: text("title").notNull().default(""),
  arabic: text("arabic").notNull(),
  urdu: text("urdu").notNull().default(""),
  english: text("english").notNull().default(""),
  reference: text("reference").notNull().default(""),
  createdAt: ts("created_at"),
});

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export const auditLogs = pgTable("audit_logs", {
  id: serial("id").primaryKey(),
  action: text("action").notNull(),
  detail: text("detail").notNull().default(""),
  createdAt: ts("created_at"),
});

// Admin-managed announcements shown on Home between their start/end days
// (blank day = unbounded on that side).
export const announcements = pgTable("announcements", {
  id: serial("id").primaryKey(),
  title: text("title").notNull().default(""),
  body: text("body").notNull(),
  startDay: text("start_day").notNull().default(""), // YYYY-MM-DD
  endDay: text("end_day").notNull().default(""), // YYYY-MM-DD
  active: integer("active").notNull().default(1),
  createdAt: ts("created_at"),
});

export const faqs = pgTable("faqs", {
  id: serial("id").primaryKey(),
  question: text("question").notNull(),
  answer: text("answer").notNull(),
  sort: integer("sort").notNull().default(0),
  createdAt: ts("created_at"),
});

// User feedback / support messages, triaged from the admin inbox.
export const supportMessages = pgTable("support_messages", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().default(""),
  contact: text("contact").notNull().default(""),
  message: text("message").notNull(),
  status: text("status").notNull().default("open"), // open | answered | closed
  createdAt: ts("created_at"),
});

// Per-day scheduled daily content (ayah "2:255", hadith "bukhari:1:0",
// dua id). A row for a day wins over the standing admin overrides, which
// win over the automatic rotation.
export const scheduledContent = pgTable("scheduled_content", {
  day: text("day").primaryKey(), // YYYY-MM-DD
  ayahRef: text("ayah_ref").notNull().default(""),
  hadithRef: text("hadith_ref").notNull().default(""),
  duaId: text("dua_id").notNull().default(""),
  updatedAt: ts("updated_at"),
});

// Admin-added content categories (kind: article | video | dua), merged
// with the built-in lists wherever categories are offered.
export const contentCategories = pgTable("content_categories", {
  id: serial("id").primaryKey(),
  kind: text("kind").notNull(),
  name: text("name").notNull(),
  createdAt: ts("created_at"),
});

// Hadith entries the admin adds from their own sourced references. These
// are the admin's own content (clearly labelled in the app); the verified
// streamed collections are never touched by this table.
export const customHadith = pgTable("custom_hadith", {
  id: serial("id").primaryKey(),
  collection: text("collection").notNull(),
  book: text("book").notNull().default(""),
  hadithNumber: text("hadith_number").notNull().default(""),
  arabic: text("arabic").notNull().default(""),
  english: text("english").notNull().default(""),
  urdu: text("urdu").notNull().default(""),
  reference: text("reference").notNull().default(""),
  createdAt: ts("created_at"),
});

// Admin notes / pronunciation-audio links attached to a Name of Allah by
// its number (1-99). The names themselves come from the Aladhan source.
export const nameNotes = pgTable("name_notes", {
  number: integer("number").primaryKey(),
  note: text("note").notNull().default(""),
  audioUrl: text("audio_url").notNull().default(""),
});
