// Idempotent seed for Noor e Islam.
//
// Runs at build time on Netlify (after `drizzle-kit migrate`) and can be
// re-run safely: every step is skip-if-exists and NEVER overwrites owner
// data.
//
// What it seeds — and nothing else:
//   - the single preferences row (id = 1) when missing. The app would
//     create it lazily on first open anyway (getPrefs); seeding it here
//     just means the first request never has to.
//
// What it NEVER seeds:
//   - no default admin passcode (the owner sets it on first use at
//     /admin — Admin → set passcode; admin_pass_hash stays absent until
//     then, so adminStatus reports hasPasscode: false)
//   - no fake users, bookmarks, tasbeeh history, fasting log, articles,
//     videos, duas or sales — the app starts empty of user data, exactly
//     like the live app did. Built-in duas live in code (refdata.ts),
//     not in the database.

import { db, pool } from "./db";
import { preferences } from "./schema";

async function main() {
  const existing = await db.select().from(preferences).limit(1);
  if (existing.length === 0) {
    await db.insert(preferences).values({ id: 1 });
    console.log("seed: created default preferences row (id = 1)");
  } else {
    console.log("seed: preferences row already exists — nothing to do");
  }
}

main()
  .catch((err) => {
    console.error("seed failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
