import { useEffect, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import {
cachedLoad, downloadedHadithCount, downloadedJuz, downloadedSurahs, formatBytes, pendingTasbeehCount, storageUsage,
} from "../offline";
import { Card, Loading, SectionTitle, useApp, type Prefs } from "../shared";
import type { Lang } from "../i18n";

export function SettingsView() {
  const { prefs, savePrefs } = useApp();
  const constants = useQuery({ queryKey: ["constants"], queryFn: () => cachedLoad("constants", () => api.getConstants({})) });
  const progress = useQuery({ queryKey: ["progress"], queryFn: () => cachedLoad("progress", () => api.getProgress({})) });
  const [geoMsg, setGeoMsg] = useState("");
  const set = (patch: Partial<Prefs>) => savePrefs({ ...prefs, ...patch });

  const cities = constants.data?.cities ?? [];
  const selectedCity = cities.find((c) => c.city === prefs.city && c.country === prefs.country);

  const useMyLocation = () => {
    if (!("geolocation" in navigator)) { setGeoMsg("Geolocation is not available in this browser."); return; }
    setGeoMsg("Requesting location…");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        set({
          latitude: String(pos.coords.latitude),
          longitude: String(pos.coords.longitude),
          useCoords: true, city: "My Location", country: "",
        });
        setGeoMsg("Device location saved and now used for prayer times and Qibla.");
      },
      () => setGeoMsg("Location permission denied. You can keep using a city instead."),
      { timeout: 10000 },
    );
  };

  return (
    <div className="space-y-4">
      <Card>
        <SectionTitle>Location</SectionTitle>
        <div className="space-y-3">
          <div>
            <label htmlFor="set-city" className="mb-1 block text-sm text-[var(--dim)]">City</label>
            <select
              id="set-city"
              value={selectedCity ? `${selectedCity.city}|${selectedCity.country}` : "custom"}
              onChange={(e) => {
                const v = e.target.value;
                if (v === "custom") return;
                const [city = "", country = ""] = v.split("|");
                const c = cities.find((x) => x.city === city && x.country === country);
                if (c) set({ city: c.city, country: c.country, latitude: String(c.latitude), longitude: String(c.longitude), useCoords: true });
              }}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[var(--text)]"
            >
              <option value="custom">{prefs.useCoords ? `${prefs.city} (custom)` : `${prefs.city}, ${prefs.country}`}</option>
              {cities.map((c) => (
                <option key={`${c.city}|${c.country}`} value={`${c.city}|${c.country}`}>
                  {c.city}, {c.country}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="set-city-text" className="mb-1 block text-sm text-[var(--dim)]">Or type a city</label>
              <input
                id="set-city-text"
                value={prefs.city === "My Location" ? "" : prefs.city}
                placeholder="e.g. Srinagar"
                onChange={(e) => set({ city: e.target.value, useCoords: false })}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[var(--text)]"
              />
            </div>
            <div>
              <label htmlFor="set-country-text" className="mb-1 block text-sm text-[var(--dim)]">Country</label>
              <input
                id="set-country-text"
                value={prefs.country}
                placeholder="e.g. India"
                onChange={(e) => set({ country: e.target.value, useCoords: false })}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[var(--text)]"
              />
            </div>
          </div>
          <button type="button" onClick={useMyLocation} className="rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--accent-ink)]">
            📍 Use my current location
          </button>
          {geoMsg && <p className="text-sm text-[var(--dim)]">{geoMsg}</p>}
          {prefs.latitude && prefs.longitude && (
            <p className="text-xs text-[var(--dim)]">
              Coordinates in use: {Number(prefs.latitude).toFixed(4)}, {Number(prefs.longitude).toFixed(4)}
            </p>
          )}
        </div>
      </Card>

      <Card>
        <SectionTitle>Prayer calculation</SectionTitle>
        <div className="space-y-3">
          <div>
            <label htmlFor="set-method" className="mb-1 block text-sm text-[var(--dim)]">Calculation method</label>
            <select
              id="set-method"
              value={prefs.method}
              onChange={(e) => set({ method: Number(e.target.value) })}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[var(--text)]"
            >
              {(constants.data?.methods ?? []).map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
          </div>
          <div>
            <span className="mb-1 block text-sm text-[var(--dim)]" id="asr-label">Asr calculation</span>
            <div className="flex gap-2" role="group" aria-labelledby="asr-label">
              <button type="button" aria-pressed={prefs.school === 1} onClick={() => set({ school: 1 })}
                className={`rounded-full border px-4 py-2 text-sm ${prefs.school === 1 ? "border-[var(--accent)] bg-[var(--accent)] font-semibold text-[var(--accent-ink)]" : "border-[var(--border)] text-[var(--text)]"}`}>
                Hanafi
              </button>
              <button type="button" aria-pressed={prefs.school === 0} onClick={() => set({ school: 0 })}
                className={`rounded-full border px-4 py-2 text-sm ${prefs.school === 0 ? "border-[var(--accent)] bg-[var(--accent)] font-semibold text-[var(--accent-ink)]" : "border-[var(--border)] text-[var(--text)]"}`}>
                Standard (Shafi'i / Maliki / Hanbali)
              </button>
            </div>
          </div>
        </div>
      </Card>

      <Card>
        <SectionTitle>Language &amp; appearance</SectionTitle>
        <div className="space-y-3">
          <div>
            <span className="mb-1 block text-sm text-[var(--dim)]" id="lang-label">App language</span>
            <div className="flex flex-wrap gap-2" role="group" aria-labelledby="lang-label">
              {([["en", "English"], ["ur", "اردو"], ["ar", "العربية"]] as [Lang, string][]).map(([l, label]) => (
                <button key={l} type="button" aria-pressed={prefs.language === l} onClick={() => set({ language: l })}
                  className={`rounded-full border px-4 py-2 text-sm ${prefs.language === l ? "border-[var(--accent)] bg-[var(--accent)] font-semibold text-[var(--accent-ink)]" : "border-[var(--border)] text-[var(--text)]"}`}>
                  {label}
                </button>
              ))}
            </div>
            <p className="mt-1 text-xs text-[var(--dim)]">Urdu and Arabic switch the interface to right-to-left.</p>
          </div>
          <div>
            <span className="mb-1 block text-sm text-[var(--dim)]" id="theme-label">Theme</span>
            <div className="flex gap-2" role="group" aria-labelledby="theme-label">
              <button type="button" aria-pressed={prefs.theme === "dark"} onClick={() => set({ theme: "dark" })}
                className={`rounded-full border px-4 py-2 text-sm ${prefs.theme === "dark" ? "border-[var(--accent)] bg-[var(--accent)] font-semibold text-[var(--accent-ink)]" : "border-[var(--border)] text-[var(--text)]"}`}>
                🌙 Dark Emerald
              </button>
              <button type="button" aria-pressed={prefs.theme === "light"} onClick={() => set({ theme: "light" })}
                className={`rounded-full border px-4 py-2 text-sm ${prefs.theme === "light" ? "border-[var(--accent)] bg-[var(--accent)] font-semibold text-[var(--accent-ink)]" : "border-[var(--border)] text-[var(--text)]"}`}>
                ☀ Light
              </button>
            </div>
          </div>
        </div>
      </Card>

      <Card>
        <SectionTitle>Reminders &amp; Tasbeeh</SectionTitle>
        <div className="space-y-2">
          <label className="flex items-center justify-between gap-3 text-[var(--text)]">
            <span>Prayer reminders <span className="block text-xs text-[var(--dim)]">Browser notification at prayer time while the app is open (support varies by browser).</span></span>
            <input type="checkbox" checked={prefs.notifyPrayer} onChange={(e) => set({ notifyPrayer: e.target.checked })} />
          </label>
          <label className="flex items-center justify-between gap-3 text-[var(--text)]">
            <span>Daily content reminders <span className="block text-xs text-[var(--dim)]">Morning azkar and daily ayah prompts on the home screen.</span></span>
            <input type="checkbox" checked={prefs.notifyDaily} onChange={(e) => set({ notifyDaily: e.target.checked })} />
          </label>
          <label className="flex items-center justify-between gap-3 text-[var(--text)]">
            <span>Tasbeeh vibration</span>
            <input type="checkbox" checked={prefs.tasbeehVibrate} onChange={(e) => set({ tasbeehVibrate: e.target.checked })} />
          </label>
        </div>
      </Card>

      <Card>
        <SectionTitle>My reading</SectionTitle>
        {progress.isPending ? <Loading /> : (
          <p className="text-sm text-[var(--text)]">
            Last reading position: Surah {progress.data?.surah ?? 1}, Ayah {progress.data?.ayah ?? 1}.
            Bookmarks are under the Bookmarks tab; tasbeeh history is in the Tasbeeh section.
            This app keeps your data in its own database on this device account — no separate sign-up is needed,
            and the Quran and Tasbeeh work without any account.
          </p>
        )}
      </Card>

      <OfflineCard />
      <FaqSection />
      <FeedbackCard />
    </div>
  );
}

function FaqSection() {
  const faqs = useQuery({ queryKey: ["faqs"], queryFn: () => api.listFaqs({}) });
  const [openId, setOpenId] = useState<number | null>(null);
  const list = faqs.data?.faqs ?? [];
  if (list.length === 0) return null;
  return (
    <Card>
      <SectionTitle>Help &amp; FAQ</SectionTitle>
      <div className="divide-y divide-[var(--border)]">
        {list.map((f) => (
          <div key={f.id} className="py-2">
            <button
              type="button"
              aria-expanded={openId === f.id}
              onClick={() => setOpenId(openId === f.id ? null : f.id)}
              className="flex w-full items-center justify-between gap-2 text-start font-medium text-[var(--text)]"
            >
              {f.question}
              <span aria-hidden className="text-[var(--dim)]">{openId === f.id ? "−" : "+"}</span>
            </button>
            {openId === f.id && <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-[var(--dim)]">{f.answer}</p>}
          </div>
        ))}
      </div>
    </Card>
  );
}

function FeedbackCard() {
  const pubSettings = useQuery({ queryKey: ["public-settings"], queryFn: () => cachedLoad("public-settings", () => api.getPublicSettings({})) });
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (message.trim().length < 3) return;
    setSending(true);
    setErr("");
    try {
      await api.submitFeedback({ name: name.trim(), contact: contact.trim(), message: message.trim() });
      setSent(true);
      setMessage("");
    } catch {
      setErr("Could not send — feedback needs an internet connection. Please try again when you are online.");
    } finally {
      setSending(false);
    }
  };
  const inputCls = "w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[var(--text)]";
  return (
    <Card>
      <SectionTitle>Feedback &amp; support</SectionTitle>
      {sent ? (
        <p className="text-sm text-[var(--text)]" role="status">
          Jazakumullah khayran — your message has been sent to the admin inbox.{" "}
          <button type="button" className="text-[var(--accent-bright)] underline" onClick={() => setSent(false)}>Send another</button>
        </p>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="fb-name" className="mb-1 block text-sm text-[var(--dim)]">Your name (optional)</label>
              <input id="fb-name" value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label htmlFor="fb-contact" className="mb-1 block text-sm text-[var(--dim)]">Email / phone (optional)</label>
              <input id="fb-contact" value={contact} onChange={(e) => setContact(e.target.value)} className={inputCls} />
            </div>
          </div>
          <div>
            <label htmlFor="fb-msg" className="mb-1 block text-sm text-[var(--dim)]">Message</label>
            <textarea id="fb-msg" value={message} onChange={(e) => setMessage(e.target.value)} rows={3} className={inputCls} required />
          </div>
          {err && <p className="text-sm text-[var(--danger)]">{err}</p>}
          <button type="submit" disabled={sending} className="rounded-full bg-[var(--accent)] px-5 py-2 text-sm font-semibold text-[var(--accent-ink)] disabled:opacity-50">
            {sending ? "Sending…" : "Send feedback"}
          </button>
        </form>
      )}
      {(pubSettings.data?.contactEmail || pubSettings.data?.contactPhone) && (
        <p className="mt-3 text-sm text-[var(--dim)]">
          You can also reach the admin directly:
          {pubSettings.data?.contactEmail && <> · <a className="text-[var(--accent-bright)] underline" href={`mailto:${pubSettings.data.contactEmail}`}>{pubSettings.data.contactEmail}</a></>}
          {pubSettings.data?.contactPhone && <> · {pubSettings.data.contactPhone}</>}
        </p>
      )}
    </Card>
  );
}

function OfflineCard() {
  const { t } = useApp();
  const [savedCount, setSavedCount] = useState(0);
  const [juzCount, setJuzCount] = useState(0);
  const [hadithCount, setHadithCount] = useState(0);
  const [usage, setUsage] = useState<{ usage: number; quota: number } | null>(null);
  const [pending, setPending] = useState(0);

  const refresh = () => {
    void downloadedSurahs().then((nums) => setSavedCount(nums.length));
    void downloadedJuz().then((nums) => setJuzCount(nums.length));
    void downloadedHadithCount().then(setHadithCount);
    void storageUsage().then(setUsage);
    setPending(pendingTasbeehCount());
  };
  useEffect(refresh, []);
  // The background auto-save keeps filling this in while Settings is open.
  useEffect(() => {
    const id = setInterval(refresh, 5000);
    return () => clearInterval(id);
  }, []);

  return (
    <Card>
      <SectionTitle>Offline</SectionTitle>
      <div className="space-y-2 text-sm text-[var(--text)]">
        <p>
          No downloads needed from you: while you are online, the app saves itself on this device
          automatically in the background, so everything keeps opening without internet.{" "}
          {t.offlineSaved}: <strong>{savedCount} of 114 Surahs</strong>,{" "}
          <strong>{juzCount} of 30 Juz</strong>,{" "}
          <strong>{hadithCount} Hadith sections</strong>
          {savedCount < 114 || juzCount < 30
            ? " so far — the rest are being saved in the background whenever you are online; keep the app open online for a few minutes to let it finish."
            : " — the complete Quran is on this device."}{" "}
          Duas, the 99 Names, Hadith, the Islamic calendar, prayer times for today and tomorrow,
          bookmarks and your daily content are saved automatically too.
        </p>
        {usage && (
          <p className="text-[var(--dim)]">
            Storage used on this device: {formatBytes(usage.usage)}
            {usage.quota > 0 && ` of ${formatBytes(usage.quota)}`}
          </p>
        )}
        {pending > 0 && (
          <p className="text-[var(--dim)]">📴 {pending} tasbeeh count(s) waiting to sync — they send automatically when you are back online.</p>
        )}
      </div>
    </Card>
  );
}

export function BookmarksView() {
  const { go } = useApp();
  const bookmarks = useQuery({ queryKey: ["bookmarks"], queryFn: () => cachedLoad("bookmarks", () => api.listBookmarks({})) });
  const groups = ["ayah", "dua", "hadith", "name"] as const;
  const labels: Record<string, string> = { ayah: "Quran Ayahs", dua: "Duas", hadith: "Hadith", name: "Names of Allah" };
  if (bookmarks.isPending) return <Loading />;
  const all = bookmarks.data?.bookmarks ?? [];
  if (all.length === 0) {
    return (
      <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-6 text-center">
        <p className="text-[var(--text)]">No bookmarks yet.</p>
        <p className="mt-1 text-sm text-[var(--dim)]">Tap the ☆ on any ayah, dua, hadith or Name of Allah and it will be saved here.</p>
      </div>
    );
  }
  return (
    <div className="space-y-5">
      {groups.map((g) => {
        const items = all.filter((b) => b.kind === g);
        if (items.length === 0) return null;
        return (
          <div key={g}>
            <SectionTitle>{labels[g]}</SectionTitle>
            <ul className="space-y-2">
              {items.map((b) => (
                <li key={b.id} className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
                  <button
                    type="button"
                    className="block w-full text-start"
                    onClick={() => {
                      if (b.kind === "ayah") {
                        const s = Number(b.ref.split(":")[0]);
                        if (s >= 1 && s <= 114) go({ view: "quran", surah: s });
                      } else if (b.kind === "dua") go({ view: "duas" });
                      else if (b.kind === "hadith") go({ view: "hadith" });
                      else go({ view: "names" });
                    }}
                  >
                    <span className="font-medium text-[var(--text)]">{b.title}</span>
                    {b.snippet && <span className="mt-0.5 line-clamp-2 block text-sm text-[var(--dim)]">{b.snippet}</span>}
                    <span className="text-xs text-[var(--dim)]">{new Date(b.createdAt).toLocaleDateString()}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
