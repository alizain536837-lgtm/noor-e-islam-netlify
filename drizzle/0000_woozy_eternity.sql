CREATE TABLE "announcements" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"body" text NOT NULL,
	"start_day" text DEFAULT '' NOT NULL,
	"end_day" text DEFAULT '' NOT NULL,
	"active" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "articles" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"category" text DEFAULT 'Articles' NOT NULL,
	"language" text DEFAULT 'en' NOT NULL,
	"created_at" timestamp NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"action" text NOT NULL,
	"detail" text DEFAULT '' NOT NULL,
	"created_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bookmarks" (
	"id" serial PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"ref" text NOT NULL,
	"title" text NOT NULL,
	"snippet" text DEFAULT '' NOT NULL,
	"created_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content_categories" (
	"id" serial PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "custom_duas" (
	"id" serial PRIMARY KEY NOT NULL,
	"category" text NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"arabic" text NOT NULL,
	"urdu" text DEFAULT '' NOT NULL,
	"english" text DEFAULT '' NOT NULL,
	"reference" text DEFAULT '' NOT NULL,
	"created_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "custom_hadith" (
	"id" serial PRIMARY KEY NOT NULL,
	"collection" text NOT NULL,
	"book" text DEFAULT '' NOT NULL,
	"hadith_number" text DEFAULT '' NOT NULL,
	"arabic" text DEFAULT '' NOT NULL,
	"english" text DEFAULT '' NOT NULL,
	"urdu" text DEFAULT '' NOT NULL,
	"reference" text DEFAULT '' NOT NULL,
	"created_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "daily_content" (
	"day" text PRIMARY KEY NOT NULL,
	"payload" text NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "faqs" (
	"id" serial PRIMARY KEY NOT NULL,
	"question" text NOT NULL,
	"answer" text NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fasting_log" (
	"day" text PRIMARY KEY NOT NULL,
	"kept" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "name_notes" (
	"number" integer PRIMARY KEY NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"audio_url" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "preferences" (
	"id" integer PRIMARY KEY NOT NULL,
	"city" text DEFAULT 'Lahore' NOT NULL,
	"country" text DEFAULT 'Pakistan' NOT NULL,
	"latitude" text,
	"longitude" text,
	"use_coords" integer DEFAULT 0 NOT NULL,
	"method" integer DEFAULT 1 NOT NULL,
	"school" integer DEFAULT 1 NOT NULL,
	"language" text DEFAULT 'en' NOT NULL,
	"theme" text DEFAULT 'dark' NOT NULL,
	"reciter" text DEFAULT 'ar.alafasy' NOT NULL,
	"show_urdu" integer DEFAULT 1 NOT NULL,
	"show_english" integer DEFAULT 1 NOT NULL,
	"arabic_font_size" integer DEFAULT 28 NOT NULL,
	"hijri_adjust" integer DEFAULT 0 NOT NULL,
	"notify_prayer" integer DEFAULT 0 NOT NULL,
	"notify_daily" integer DEFAULT 0 NOT NULL,
	"tasbeeh_vibrate" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reading_progress" (
	"id" integer PRIMARY KEY NOT NULL,
	"surah" integer DEFAULT 1 NOT NULL,
	"ayah" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scheduled_content" (
	"day" text PRIMARY KEY NOT NULL,
	"ayah_ref" text DEFAULT '' NOT NULL,
	"hadith_ref" text DEFAULT '' NOT NULL,
	"dua_id" text DEFAULT '' NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "support_messages" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text DEFAULT '' NOT NULL,
	"contact" text DEFAULT '' NOT NULL,
	"message" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tasbeeh_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"day" text NOT NULL,
	"dhikr" text NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	"target" integer DEFAULT 100 NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "videos" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"url" text NOT NULL,
	"category" text DEFAULT 'Lectures' NOT NULL,
	"kind" text DEFAULT 'video' NOT NULL,
	"created_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "bookmarks_kind_ref" ON "bookmarks" USING btree ("kind","ref");--> statement-breakpoint
CREATE UNIQUE INDEX "tasbeeh_day_dhikr" ON "tasbeeh_logs" USING btree ("day","dhikr");