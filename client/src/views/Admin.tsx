import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiRequest } from "../api";
import { cachedLoad } from "../offline";
import { Card, GoldButton, Loading, SectionTitle } from "../shared";
import { ARTICLE_CATEGORIES, VIDEO_CATEGORIES } from "./Media";

type SettingKey = ApiRequest<typeof api, "adminSetSetting">["key"];

const inputCls = "w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[var(--text)]";
const labelCls = "mb-1 block text-sm text-[var(--dim)]";
const smallBtn = "rounded-full border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--text)]";
const dangerBtn = "rounded-full border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--danger)]";

function downloadFile(filename: string, text: string, type = "text/plain") {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

/** Shared access to the admin settings map + a setter that refreshes the app. */
function useSettings(passcode: string) {
  const queryClient = useQueryClient();
  const q = useQuery({ queryKey: ["admin-settings"], queryFn: () => api.adminGetSettings({ passcode }) });
  const set = useMutation({
    mutationFn: async (args: { key: SettingKey; value: string }) => api.adminSetSetting({ passcode, key: args.key, value: args.value }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-settings"] });
      queryClient.invalidateQueries({ queryKey: ["public-settings"] });
      queryClient.invalidateQueries({ queryKey: ["daily"] });
    },
  });
  return { values: (q.data?.values ?? {}) as Record<string, string>, isPending: q.isPending, set };
}

function SettingField({
  label, k, values, set, textarea = false, type = "text", placeholder, hint,
}: {
  label: string; k: SettingKey; values: Record<string, string>;
  set: { mutate: (a: { key: SettingKey; value: string }) => void };
  textarea?: boolean; type?: string; placeholder?: string; hint?: string;
}) {
  const [local, setLocal] = useState<string | null>(null);
  const value = local ?? values[k] ?? "";
  return (
    <div>
      <label htmlFor={`adm-set-${k}`} className={labelCls}>{label}</label>
      {textarea ? (
        <textarea id={`adm-set-${k}`} value={value} onChange={(e) => setLocal(e.target.value)} rows={3} placeholder={placeholder} className={inputCls} />
      ) : (
        <input id={`adm-set-${k}`} type={type} value={value} onChange={(e) => setLocal(e.target.value)} placeholder={placeholder} className={inputCls} />
      )}
      {hint && <p className="mt-1 text-xs text-[var(--dim)]">{hint}</p>}
      <GoldButton className="mt-2" ariaLabel={`Save ${label}`} onClick={() => { set.mutate({ key: k, value: value.trim() }); setLocal(null); }}>
        Save
      </GoldButton>
    </div>
  );
}

function SettingSelect({
  label, k, values, set, options, hint,
}: {
  label: string; k: SettingKey; values: Record<string, string>;
  set: { mutate: (a: { key: SettingKey; value: string }) => void };
  options: { value: string; label: string }[]; hint?: string;
}) {
  const [local, setLocal] = useState<string | null>(null);
  const value = local ?? values[k] ?? "";
  return (
    <div>
      <label htmlFor={`adm-sel-${k}`} className={labelCls}>{label}</label>
      <select id={`adm-sel-${k}`} value={value} onChange={(e) => setLocal(e.target.value)} className={inputCls}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      {hint && <p className="mt-1 text-xs text-[var(--dim)]">{hint}</p>}
      <GoldButton className="mt-2" ariaLabel={`Save ${label}`} onClick={() => { set.mutate({ key: k, value }); setLocal(null); }}>
        Save
      </GoldButton>
    </div>
  );
}

export function AdminView() {
  const status = useQuery({ queryKey: ["admin-status"], queryFn: () => api.adminStatus({}) });
  const [passcode, setPasscode] = useState<string | null>(null);

  if (status.isPending) return <Loading />;
  if (!status.data) return <p className="text-center text-sm text-[var(--dim)]">Admin status unavailable.</p>;

  if (!status.data.hasPasscode) {
    return <AdminSetup onDone={() => status.refetch()} />;
  }
  if (!passcode) {
    return <AdminLogin onLogin={setPasscode} />;
  }
  return <AdminPanel passcode={passcode} onLogout={() => setPasscode(null)} />;
}

function AdminSetup({ onDone }: { onDone: () => void }) {
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [msg, setMsg] = useState("");
  const setup = useMutation({
    mutationFn: (p: string) => api.adminSetup({ passcode: p }),
    onSuccess: (r) => {
      if (r.ok) { setMsg("Admin passcode created. You can now sign in."); onDone(); }
      else setMsg(r.error);
    },
    onError: () => setMsg("Setup failed. Try again."),
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (pw.length < 6) { setMsg("Use at least 6 characters."); return; }
    if (pw !== pw2) { setMsg("Passcodes do not match."); return; }
    setup.mutate(pw);
  };
  return (
    <Card className="mx-auto max-w-md">
      <SectionTitle>Admin Panel — first-time setup</SectionTitle>
      <p className="mb-3 text-sm text-[var(--dim)]">
        No admin passcode exists yet. Create one now — there is no default password. It is stored only as a
        SHA-256 hash in the app database; admin changes appear in the main app immediately.
      </p>
      <form onSubmit={submit} className="space-y-3">
        <div>
          <label htmlFor="admin-new" className={labelCls}>New admin passcode</label>
          <input id="admin-new" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" className={inputCls} />
        </div>
        <div>
          <label htmlFor="admin-new2" className={labelCls}>Repeat passcode</label>
          <input id="admin-new2" type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" className={inputCls} />
        </div>
        {msg && <p className="text-sm text-[var(--accent-bright)]">{msg}</p>}
        <GoldButton className="w-full" ariaLabel="Create admin passcode">Create passcode</GoldButton>
      </form>
    </Card>
  );
}

function AdminLogin({ onLogin }: { onLogin: (pw: string) => void }) {
  const [pw, setPw] = useState("");
  const [msg, setMsg] = useState("");
  const login = useMutation({
    mutationFn: (p: string) => api.adminLogin({ passcode: p }),
    onSuccess: (r) => { if (r.ok) onLogin(pw); else setMsg("Incorrect passcode."); },
    onError: () => setMsg("Sign-in failed. Try again."),
  });
  return (
    <Card className="mx-auto max-w-md">
      <SectionTitle>Admin Panel — sign in</SectionTitle>
      <form
        onSubmit={(e) => { e.preventDefault(); login.mutate(pw); }}
        className="space-y-3"
      >
        <div>
          <label htmlFor="admin-login-pw" className={labelCls}>Admin passcode</label>
          <input id="admin-login-pw" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" className={inputCls} />
        </div>
        {msg && <p className="text-sm text-[var(--danger)]">{msg}</p>}
        <GoldButton className="w-full" ariaLabel="Sign in to admin panel">Sign in</GoldButton>
      </form>
      <p className="mt-3 text-xs text-[var(--dim)]">
        Forgot the passcode? It can only be reset by clearing the stored hash in the app database — there is
        deliberately no backdoor password.
      </p>
    </Card>
  );
}

function StatsCard({ passcode }: { passcode: string }) {
  const stats = useQuery({ queryKey: ["admin-stats"], queryFn: () => api.adminStats({ passcode }) });
  return (
    <Card>
      <SectionTitle>Dashboard</SectionTitle>
      {stats.isPending ? <Loading /> : stats.data?.ok ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["Articles & stories", stats.data.articles],
            ["Videos & audio", stats.data.videos],
            ["Admin duas", stats.data.customDuas],
            ["Admin hadith entries", stats.data.customHadith],
            ["Announcements", stats.data.announcements],
            ["FAQs", stats.data.faqs],
            ["Support — open", stats.data.supportOpen],
            ["Scheduled days", stats.data.scheduledDays],
            ["Bookmarks saved", stats.data.bookmarks],
            ["Tasbeeh counted (all time)", stats.data.tasbeehTotal],
            ["Active tasbeeh days", stats.data.tasbeehDays],
            ["Fasts kept (logged)", stats.data.fastingDaysKept],
            ["Quran reading position", `Surah ${stats.data.readingSurah} : ${stats.data.readingAyah}`],
            ["Daily content cached (days)", stats.data.dailyCachedDays],
            ["Built-in duas", 18],
          ].map(([label, value]) => (
            <div key={label as string} className="rounded-lg border border-[var(--border)] px-3 py-3 text-center">
              <div className="text-2xl font-bold text-[var(--accent-bright)]">{value}</div>
              <div className="text-xs text-[var(--dim)]">{label}</div>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-[var(--dim)]">Stats unavailable for this session.</p>
      )}
      <p className="mt-3 text-xs text-[var(--dim)]">
        This installation serves its owner; “users” are the people signed in to this Muse artifact, so usage
        stats reflect this device account's activity rather than a public user base.
      </p>
    </Card>
  );
}

function Bars({ rows, suffix = "" }: { rows: { label: string; value: number }[]; suffix?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (rows.length === 0) return <p className="text-sm text-[var(--dim)]">No data yet.</p>;
  return (
    <div className="space-y-1.5">
      {rows.map((r) => (
        <div key={r.label} className="flex items-center gap-2 text-sm">
          <span className="w-36 shrink-0 truncate text-[var(--dim)]" title={r.label}>{r.label}</span>
          <span className="h-3 min-w-1 rounded bg-[var(--accent)]" style={{ width: `${Math.max(2, (r.value / max) * 100)}%` }} />
          <span className="tabular-nums text-[var(--text)]">{r.value.toLocaleString()}{suffix}</span>
        </div>
      ))}
    </div>
  );
}

function AnalyticsCard({ passcode }: { passcode: string }) {
  const a = useQuery({ queryKey: ["admin-analytics"], queryFn: () => api.adminAnalytics({ passcode }) });
  return (
    <Card>
      <SectionTitle>Analytics — how the app is used</SectionTitle>
      {a.isPending ? <Loading /> : a.data?.ok ? (
        <div className="space-y-4">
          <div>
            <h3 className="mb-2 text-sm font-semibold text-[var(--text)]">Tasbeeh per dhikr (all time)</h3>
            <Bars rows={a.data.tasbeehByDhikr.slice(0, 8).map((r) => ({ label: r.dhikr, value: r.total }))} />
          </div>
          <div>
            <h3 className="mb-2 text-sm font-semibold text-[var(--text)]">Tasbeeh per day — last 14 days</h3>
            <Bars rows={a.data.tasbeehByDay.map((r) => ({ label: r.day.slice(5), value: r.total }))} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <h3 className="mb-2 text-sm font-semibold text-[var(--text)]">Bookmarks by kind</h3>
              <Bars rows={a.data.bookmarksByKind.map((r) => ({ label: r.kind, value: r.count }))} />
            </div>
            <div>
              <h3 className="mb-2 text-sm font-semibold text-[var(--text)]">Most bookmarked</h3>
              {a.data.topBookmarks.length === 0 ? (
                <p className="text-sm text-[var(--dim)]">No bookmarks yet.</p>
              ) : (
                <ul className="space-y-1 text-sm text-[var(--text)]">
                  {a.data.topBookmarks.map((r) => (
                    <li key={r.title} className="flex justify-between gap-2">
                      <span className="truncate">{r.title}</span>
                      <span className="tabular-nums text-[var(--dim)]">×{r.count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          <p className="text-xs text-[var(--dim)]">
            Active days (tasbeeh or fasting logged): {a.data.activeDays}. This app serves one owner account,
            so “most read Surah” is the saved reading position on the dashboard rather than a per-user ranking.
          </p>
        </div>
      ) : (
        <p className="text-sm text-[var(--dim)]">Analytics unavailable for this session.</p>
      )}
    </Card>
  );
}

function SearchCard({ passcode }: { passcode: string }) {
  const [q, setQ] = useState("");
  const search = useMutation({ mutationFn: () => api.adminSearch({ passcode, q: q.trim() }) });
  return (
    <Card>
      <SectionTitle>Search all content</SectionTitle>
      <form
        onSubmit={(e) => { e.preventDefault(); if (q.trim().length >= 2) search.mutate(); }}
        className="flex gap-2"
      >
        <div className="min-w-0 flex-1">
          <label htmlFor="adm-search" className="sr-only">Search articles, videos, duas, FAQs, announcements and hadith entries</label>
          <input id="adm-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search articles, videos, duas, FAQs…" className={inputCls} />
        </div>
        <GoldButton ariaLabel="Search content">Search</GoldButton>
      </form>
      {search.data?.ok && (
        search.data.results.length === 0 ? (
          <p className="mt-3 text-sm text-[var(--dim)]">Nothing matched “{q}”.</p>
        ) : (
          <ul className="mt-3 divide-y divide-[var(--border)] text-sm">
            {search.data.results.map((r, i) => (
              <li key={i} className="flex items-baseline gap-2 py-1.5">
                <span className="shrink-0 rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-xs font-semibold text-[var(--accent-bright)]">{r.type}</span>
                <span className="min-w-0 truncate text-[var(--text)]">{r.title}</span>
                {r.detail && <span className="shrink-0 text-xs text-[var(--dim)]">{r.detail}</span>}
              </li>
            ))}
          </ul>
        )
      )}
    </Card>
  );
}

function HomeCard({ passcode }: { passcode: string }) {
  const { values, isPending, set } = useSettings(passcode);
  return (
    <Card>
      <SectionTitle>Home banner &amp; announcement</SectionTitle>
      {isPending ? <Loading /> : (
        <div className="space-y-4">
          <SettingField label="Home banner text" k="home_banner" values={values} set={set} hint="Shown in a gold band on Home. Blank = no banner." />
          <div className="grid gap-3 sm:grid-cols-2">
            <SettingField label="Banner shows from (date, blank = immediately)" k="home_banner_start" values={values} set={set} type="date" />
            <SettingField label="Banner shows until (date, blank = no end)" k="home_banner_end" values={values} set={set} type="date" />
          </div>
          <SettingField label="Announcement line (under the banner)" k="announcement" values={values} set={set} />
          <SettingField label="Maintenance notice (shown on Home while set; blank = off)" k="maintenance_note" values={values} set={set}
            hint="Use for a temporary notice, e.g. “Prayer times are being reviewed today.” It does not block the app." />
        </div>
      )}
      <p className="mt-3 text-xs text-[var(--dim)]">Verified Quran and Hadith source texts can never be edited here — only what is featured around them.</p>
    </Card>
  );
}

function AnnouncementsCard({ passcode, notify }: { passcode: string; notify: (m: string) => void }) {
  const queryClient = useQueryClient();
  const list = useQuery({ queryKey: ["admin-announcements"], queryFn: () => api.adminListAnnouncements({ passcode }) });
  const [id, setId] = useState<number | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [active, setActive] = useState(true);
  const reset = () => { setId(null); setTitle(""); setBody(""); setStart(""); setEnd(""); setActive(true); };
  const save = useMutation({
    mutationFn: () => api.adminSaveAnnouncement({ passcode, id: id ?? undefined, title, body, startDay: start, endDay: end, active }),
    onSuccess: (r) => {
      if (r.ok) { notify("Announcement saved — it shows on Home inside its dates."); reset(); queryClient.invalidateQueries({ queryKey: ["admin-announcements"] }); queryClient.invalidateQueries({ queryKey: ["public-settings"] }); }
      else notify(r.error);
    },
  });
  const del = useMutation({
    mutationFn: (aid: number) => api.adminDeleteAnnouncement({ passcode, id: aid }),
    onSuccess: (r) => { if (r.ok) { notify("Announcement deleted."); queryClient.invalidateQueries({ queryKey: ["admin-announcements"] }); queryClient.invalidateQueries({ queryKey: ["public-settings"] }); } else notify(r.error); },
  });
  return (
    <Card>
      <SectionTitle>{id ? "Edit announcement" : "Announcements manager"}</SectionTitle>
      <form onSubmit={(e) => { e.preventDefault(); if (body.trim()) save.mutate(); }} className="space-y-3">
        <div>
          <label htmlFor="adm-ann-title" className={labelCls}>Title (optional)</label>
          <input id="adm-ann-title" value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} />
        </div>
        <div>
          <label htmlFor="adm-ann-body" className={labelCls}>Announcement text</label>
          <textarea id="adm-ann-body" value={body} onChange={(e) => setBody(e.target.value)} rows={2} className={inputCls} required />
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="adm-ann-start" className={labelCls}>Show from</label>
            <input id="adm-ann-start" type="date" value={start} onChange={(e) => setStart(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label htmlFor="adm-ann-end" className={labelCls}>Show until</label>
            <input id="adm-ann-end" type="date" value={end} onChange={(e) => setEnd(e.target.value)} className={inputCls} />
          </div>
          <label className="flex items-center gap-2 self-end pb-2 text-sm text-[var(--text)]">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Active
          </label>
        </div>
        <div className="flex gap-2">
          <GoldButton ariaLabel="Save announcement">{id ? "Save changes" : "Publish announcement"}</GoldButton>
          {id && <button type="button" onClick={reset} className={smallBtn}>Cancel edit</button>}
        </div>
      </form>
      <ul className="mt-4 divide-y divide-[var(--border)]">
        {(list.data?.items ?? []).map((a) => (
          <li key={a.id} className="flex items-center justify-between gap-2 py-2">
            <span className="min-w-0">
              <span className="block truncate font-medium text-[var(--text)]">{a.title || a.body}</span>
              <span className="text-xs text-[var(--dim)]">
                {a.active ? "Active" : "Off"}{a.startDay ? ` · from ${a.startDay}` : ""}{a.endDay ? ` · until ${a.endDay}` : ""}
              </span>
            </span>
            <span className="flex shrink-0 gap-2">
              <button type="button" className={smallBtn} onClick={() => { setId(a.id); setTitle(a.title); setBody(a.body); setStart(a.startDay); setEnd(a.endDay); setActive(a.active); }}>Edit</button>
              <button type="button" className={dangerBtn} onClick={() => del.mutate(a.id)}>Delete</button>
            </span>
          </li>
        ))}
        {(list.data?.items ?? []).length === 0 && <li className="py-2 text-sm text-[var(--dim)]">No announcements yet.</li>}
      </ul>
    </Card>
  );
}

function NoticeCard({ passcode, notify }: { passcode: string; notify: (m: string) => void }) {
  const { values, isPending } = useSettings(passcode);
  const [title, setTitle] = useState<string | null>(null);
  const [body, setBody] = useState<string | null>(null);
  const publish = useMutation({
    mutationFn: async () => {
      await api.adminSetSetting({ passcode, key: "notice_title", value: (title ?? values["notice_title"] ?? "").trim() });
      await api.adminSetSetting({ passcode, key: "notice_body", value: (body ?? values["notice_body"] ?? "").trim() });
      return api.adminSetSetting({ passcode, key: "notice_id", value: String(Date.now()) });
    },
    onSuccess: (r) => notify(r.ok ? "Notice published — it appears on Home until each reader dismisses it." : r.error),
  });
  const clear = useMutation({
    mutationFn: async () => {
      await api.adminSetSetting({ passcode, key: "notice_body", value: "" });
      return api.adminSetSetting({ passcode, key: "notice_id", value: "" });
    },
    onSuccess: (r) => { if (r.ok) { setTitle(""); setBody(""); notify("Notice cleared."); } else notify(r.error); },
  });
  return (
    <Card>
      <SectionTitle>Notification composer</SectionTitle>
      <p className="mb-3 text-xs text-[var(--dim)]">
        Publishes an in-app notice on the Home screen for everyone who opens the app (this web app has no
        push-notification service, so the notice is shown in the app rather than sent to phones).
      </p>
      {isPending ? <Loading /> : (
        <div className="space-y-3">
          <div>
            <label htmlFor="adm-notice-title" className={labelCls}>Notice title</label>
            <input id="adm-notice-title" value={title ?? values["notice_title"] ?? ""} onChange={(e) => setTitle(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label htmlFor="adm-notice-body" className={labelCls}>Notice message</label>
            <textarea id="adm-notice-body" value={body ?? values["notice_body"] ?? ""} onChange={(e) => setBody(e.target.value)} rows={2} className={inputCls} />
          </div>
          <div className="flex flex-wrap gap-2">
            <GoldButton ariaLabel="Publish notice to all readers" onClick={() => publish.mutate()}>Publish notice</GoldButton>
            <button type="button" className={smallBtn} onClick={() => clear.mutate()}>Clear current notice</button>
          </div>
          {values["notice_id"] ? <p className="text-xs text-[var(--dim)]">A notice is currently live (published {new Date(Number(values["notice_id"]) || Date.now()).toLocaleString()}).</p> : null}
        </div>
      )}
    </Card>
  );
}

function DailyCard({ passcode, notify }: { passcode: string; notify: (m: string) => void }) {
  const queryClient = useQueryClient();
  const { values, isPending, set } = useSettings(passcode);
  const duas = useQuery({ queryKey: ["duas-all"], queryFn: () => api.getDuas({}) });
  const videos = useQuery({ queryKey: ["videos"], queryFn: () => cachedLoad("videos", () => api.listVideos({})) });
  const surahs = useQuery({ queryKey: ["surah-list"], queryFn: () => cachedLoad("surah-list", () => api.getSurahList({})) });
  const refresh = useMutation({
    mutationFn: () => api.adminRefreshDailyNow({ passcode }),
    onSuccess: (r) => {
      notify(r.ok ? `Daily content for ${r.day} refreshed just now.` : r.error);
      queryClient.invalidateQueries({ queryKey: ["daily"] });
      queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
    },
    onError: () => notify("Refresh failed — a source may be unreachable."),
  });
  return (
    <Card>
      <SectionTitle>Daily content &amp; featured picks</SectionTitle>
      {isPending ? <Loading /> : (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <SettingField label="Daily ayah override (surah:ayah, blank = automatic)" k="daily_ayah_override" values={values} set={set} placeholder="e.g. 2:255" />
            <SettingField label="Daily hadith override (collection:section:index)" k="daily_hadith_override" values={values} set={set} placeholder="e.g. bukhari:1:0" />
          </div>
          <SettingSelect
            label="Daily dua — pinned dua (or automatic rotation)"
            k="daily_dua_override" values={values} set={set}
            options={[{ value: "", label: "Automatic rotation" }, ...(duas.data?.duas ?? []).map((d) => ({ value: d.id, label: `${d.title || d.category} — ${d.category}` }))]}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <SettingSelect
              label="Featured video / audio (pinned first in Media)"
              k="featured_video_id" values={values} set={set}
              options={[{ value: "", label: "None" }, ...(videos.data?.videos ?? []).map((v) => ({ value: String(v.id), label: v.title }))]}
            />
            <SettingSelect
              label="Featured Surah (shown on Home)"
              k="featured_surah" values={values} set={set}
              options={[{ value: "", label: "None" }, ...(surahs.data?.surahs ?? []).map((s) => ({ value: String(s.number), label: `${s.number}. ${s.englishName}` }))]}
            />
          </div>
          <div>
            <GoldButton ariaLabel="Refresh today's daily content now" onClick={() => refresh.mutate()}>↻ Refresh today's content now</GoldButton>
            <p className="mt-1 text-xs text-[var(--dim)]">Overrides and picks apply from the next refresh — or immediately with this button.</p>
          </div>
        </div>
      )}
    </Card>
  );
}

function ScheduleCard({ passcode, notify }: { passcode: string; notify: (m: string) => void }) {
  const queryClient = useQueryClient();
  const list = useQuery({ queryKey: ["admin-schedule"], queryFn: () => api.adminListSchedule({ passcode }) });
  const duas = useQuery({ queryKey: ["duas-all"], queryFn: () => api.getDuas({}) });
  const [day, setDay] = useState("");
  const [ayahRef, setAyahRef] = useState("");
  const [hadithRef, setHadithRef] = useState("");
  const [duaId, setDuaId] = useState("");
  const save = useMutation({
    mutationFn: () => api.adminSaveSchedule({ passcode, day, ayahRef: ayahRef.trim(), hadithRef: hadithRef.trim(), duaId }),
    onSuccess: (r) => {
      if (r.ok) { notify(`Daily content scheduled for ${day}.`); setDay(""); setAyahRef(""); setHadithRef(""); setDuaId(""); queryClient.invalidateQueries({ queryKey: ["admin-schedule"] }); queryClient.invalidateQueries({ queryKey: ["daily"] }); }
      else notify(r.error);
    },
  });
  const del = useMutation({
    mutationFn: (d: string) => api.adminDeleteSchedule({ passcode, day: d }),
    onSuccess: (r) => { if (r.ok) { notify("Scheduled day removed."); queryClient.invalidateQueries({ queryKey: ["admin-schedule"] }); } else notify(r.error); },
  });
  return (
    <Card>
      <SectionTitle>Schedule daily content ahead</SectionTitle>
      <p className="mb-3 text-xs text-[var(--dim)]">
        Pick the Ayah, Hadith and Dua for a future date (for example Ramadan or Eid). Blank fields use the
        normal overrides/rotation for that day.
      </p>
      <form onSubmit={(e) => { e.preventDefault(); if (day) save.mutate(); }} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="adm-sch-day" className={labelCls}>Date</label>
            <input id="adm-sch-day" type="date" value={day} onChange={(e) => setDay(e.target.value)} className={inputCls} required />
          </div>
          <div>
            <label htmlFor="adm-sch-dua" className={labelCls}>Dua for that day</label>
            <select id="adm-sch-dua" value={duaId} onChange={(e) => setDuaId(e.target.value)} className={inputCls}>
              <option value="">Automatic</option>
              {(duas.data?.duas ?? []).map((d) => <option key={d.id} value={d.id}>{d.title || d.category} — {d.category}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="adm-sch-ayah" className={labelCls}>Ayah (surah:ayah)</label>
            <input id="adm-sch-ayah" value={ayahRef} onChange={(e) => setAyahRef(e.target.value)} placeholder="e.g. 36:58" className={inputCls} />
          </div>
          <div>
            <label htmlFor="adm-sch-hadith" className={labelCls}>Hadith (collection:section:index)</label>
            <input id="adm-sch-hadith" value={hadithRef} onChange={(e) => setHadithRef(e.target.value)} placeholder="e.g. muslim:1:0" className={inputCls} />
          </div>
        </div>
        <GoldButton ariaLabel="Save scheduled day">Save scheduled day</GoldButton>
      </form>
      <ul className="mt-4 divide-y divide-[var(--border)]">
        {(list.data?.items ?? []).map((s) => (
          <li key={s.day} className="flex items-center justify-between gap-2 py-2">
            <span className="min-w-0 text-sm">
              <span className="font-medium text-[var(--text)]">{s.day}</span>
              <span className="block truncate text-xs text-[var(--dim)]">
                {[s.ayahRef && `Ayah ${s.ayahRef}`, s.hadithRef && `Hadith ${s.hadithRef}`, s.duaId && `Dua ${s.duaId}`].filter(Boolean).join(" · ") || "All automatic"}
              </span>
            </span>
            <button type="button" className={dangerBtn} onClick={() => del.mutate(s.day)}>Remove</button>
          </li>
        ))}
        {(list.data?.items ?? []).length === 0 && <li className="py-2 text-sm text-[var(--dim)]">No days scheduled yet.</li>}
      </ul>
    </Card>
  );
}

function ArticlesCard({ passcode, notify }: { passcode: string; notify: (m: string) => void }) {
  const queryClient = useQueryClient();
  const articles = useQuery({ queryKey: ["articles"], queryFn: () => cachedLoad("articles", () => api.listArticles({})) });
  const constants = useQuery({ queryKey: ["constants"], queryFn: () => cachedLoad("constants", () => api.getConstants({})) });
  const cats = constants.data?.articleCategories ?? [...ARTICLE_CATEGORIES];
  const [aId, setAId] = useState<number | null>(null);
  const [aTitle, setATitle] = useState("");
  const [aBody, setABody] = useState("");
  const [aCat, setACat] = useState<string>(ARTICLE_CATEGORIES[0]!);
  const [aLang, setALang] = useState("en");
  const saveArticle = useMutation({
    mutationFn: () => api.adminSaveArticle({ passcode, id: aId ?? undefined, title: aTitle, body: aBody, category: aCat, language: aLang }),
    onSuccess: (r) => {
      if (r.ok) { notify("Article saved and now live in the app."); setAId(null); setATitle(""); setABody(""); queryClient.invalidateQueries({ queryKey: ["articles"] }); }
      else notify(r.error);
    },
  });
  const deleteArticle = useMutation({
    mutationFn: (id: number) => api.adminDeleteArticle({ passcode, id }),
    onSuccess: (r) => { if (r.ok) { notify("Article deleted."); queryClient.invalidateQueries({ queryKey: ["articles"] }); } else notify(r.error); },
  });
  return (
    <Card>
      <SectionTitle>{aId ? "Edit article / story" : "Articles & stories manager"}</SectionTitle>
      <form
        onSubmit={(e) => { e.preventDefault(); if (aTitle.trim() && aBody.trim()) saveArticle.mutate(); }}
        className="space-y-3"
      >
        <div>
          <label htmlFor="adm-a-title" className={labelCls}>Title</label>
          <input id="adm-a-title" value={aTitle} onChange={(e) => setATitle(e.target.value)} className={inputCls} required />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="adm-a-cat" className={labelCls}>Category</label>
            <select id="adm-a-cat" value={aCat} onChange={(e) => setACat(e.target.value)} className={inputCls}>
              {cats.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="adm-a-lang" className={labelCls}>Language</label>
            <select id="adm-a-lang" value={aLang} onChange={(e) => setALang(e.target.value)} className={inputCls}>
              <option value="en">English</option>
              <option value="ur">Urdu</option>
            </select>
          </div>
        </div>
        <div>
          <label htmlFor="adm-a-body" className={labelCls}>Body (blank line = new paragraph)</label>
          <textarea id="adm-a-body" value={aBody} onChange={(e) => setABody(e.target.value)} rows={6} className={inputCls} required />
        </div>
        <div className="flex gap-2">
          <GoldButton ariaLabel="Save article">{aId ? "Save changes" : "Publish article"}</GoldButton>
          {aId && (
            <button type="button" onClick={() => { setAId(null); setATitle(""); setABody(""); }} className={smallBtn}>
              Cancel edit
            </button>
          )}
        </div>
      </form>
      <ul className="mt-4 divide-y divide-[var(--border)]">
        {(articles.data?.articles ?? []).map((a) => (
          <li key={a.id} className="flex items-center justify-between gap-2 py-2">
            <span className="min-w-0">
              <span className="block truncate font-medium text-[var(--text)]">{a.title}</span>
              <span className="text-xs text-[var(--dim)]">{a.category}</span>
            </span>
            <span className="flex shrink-0 gap-2">
              <button type="button" onClick={() => { setAId(a.id); setATitle(a.title); setABody(a.body); setACat(a.category); setALang(a.language); }} className={smallBtn}>Edit</button>
              <button type="button" onClick={() => deleteArticle.mutate(a.id)} className={dangerBtn}>Delete</button>
            </span>
          </li>
        ))}
        {(articles.data?.articles ?? []).length === 0 && <li className="py-2 text-sm text-[var(--dim)]">No articles yet.</li>}
      </ul>
    </Card>
  );
}

function VideosCard({ passcode, notify }: { passcode: string; notify: (m: string) => void }) {
  const queryClient = useQueryClient();
  const videos = useQuery({ queryKey: ["videos"], queryFn: () => cachedLoad("videos", () => api.listVideos({})) });
  const constants = useQuery({ queryKey: ["constants"], queryFn: () => cachedLoad("constants", () => api.getConstants({})) });
  const cats = constants.data?.videoCategories ?? [...VIDEO_CATEGORIES];
  const [vId, setVId] = useState<number | null>(null);
  const [vTitle, setVTitle] = useState("");
  const [vUrl, setVUrl] = useState("");
  const [vCat, setVCat] = useState<string>(VIDEO_CATEGORIES[0]!);
  const [vKind, setVKind] = useState<"video" | "audio">("video");
  const saveVideo = useMutation({
    mutationFn: () => api.adminSaveVideo({ passcode, id: vId ?? undefined, title: vTitle, url: vUrl, category: vCat, kind: vKind }),
    onSuccess: (r) => {
      if (r.ok) { notify("Saved and now live in the app."); setVId(null); setVTitle(""); setVUrl(""); queryClient.invalidateQueries({ queryKey: ["videos"] }); }
      else notify(r.error);
    },
    onError: () => notify("Could not be saved — check the URL is valid."),
  });
  const deleteVideo = useMutation({
    mutationFn: (id: number) => api.adminDeleteVideo({ passcode, id }),
    onSuccess: (r) => { if (r.ok) { notify("Deleted."); queryClient.invalidateQueries({ queryKey: ["videos"] }); } else notify(r.error); },
  });
  return (
    <Card>
      <SectionTitle>{vId ? "Edit video / audio" : "Videos & audio links manager"}</SectionTitle>
      <form
        onSubmit={(e) => { e.preventDefault(); if (vTitle.trim() && vUrl.trim()) saveVideo.mutate(); }}
        className="space-y-3"
      >
        <div>
          <label htmlFor="adm-v-title" className={labelCls}>Title</label>
          <input id="adm-v-title" value={vTitle} onChange={(e) => setVTitle(e.target.value)} className={inputCls} required />
        </div>
        <div>
          <label htmlFor="adm-v-url" className={labelCls}>URL (YouTube links embed and play in the app; audio links open at the source)</label>
          <input id="adm-v-url" value={vUrl} onChange={(e) => setVUrl(e.target.value)} placeholder="https://www.youtube.com/watch?v=…" className={inputCls} required />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="adm-v-cat" className={labelCls}>Category</label>
            <select id="adm-v-cat" value={vCat} onChange={(e) => setVCat(e.target.value)} className={inputCls}>
              {cats.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="adm-v-kind" className={labelCls}>Type</label>
            <select id="adm-v-kind" value={vKind} onChange={(e) => setVKind(e.target.value as "video" | "audio")} className={inputCls}>
              <option value="video">Video</option>
              <option value="audio">Audio link</option>
            </select>
          </div>
        </div>
        <div className="flex gap-2">
          <GoldButton ariaLabel="Save video or audio link">{vId ? "Save changes" : "Add link"}</GoldButton>
          {vId && (
            <button type="button" onClick={() => { setVId(null); setVTitle(""); setVUrl(""); }} className={smallBtn}>
              Cancel edit
            </button>
          )}
        </div>
      </form>
      <ul className="mt-4 divide-y divide-[var(--border)]">
        {(videos.data?.videos ?? []).map((v) => (
          <li key={v.id} className="flex items-center justify-between gap-2 py-2">
            <span className="min-w-0">
              <span className="block truncate font-medium text-[var(--text)]">{v.kind === "audio" ? "🎧 " : "🎬 "}{v.title}</span>
              <span className="text-xs text-[var(--dim)]">{v.category}</span>
            </span>
            <span className="flex shrink-0 gap-2">
              <button type="button" onClick={() => { setVId(v.id); setVTitle(v.title); setVUrl(v.url); setVCat(v.category); setVKind(v.kind === "audio" ? "audio" : "video"); }} className={smallBtn}>Edit</button>
              <button type="button" onClick={() => deleteVideo.mutate(v.id)} className={dangerBtn}>Delete</button>
            </span>
          </li>
        ))}
        {(videos.data?.videos ?? []).length === 0 && <li className="py-2 text-sm text-[var(--dim)]">No videos or audio links yet.</li>}
      </ul>
    </Card>
  );
}

function DuasCard({ passcode, notify }: { passcode: string; notify: (m: string) => void }) {
  const queryClient = useQueryClient();
  const constants = useQuery({ queryKey: ["constants"], queryFn: () => cachedLoad("constants", () => api.getConstants({})) });
  const mine = useQuery({ queryKey: ["admin-custom-duas"], queryFn: () => api.adminListCustomDuas({ passcode }) });
  const [dId, setDId] = useState<number | null>(null);
  const [dCat, setDCat] = useState("Daily Life Duas");
  const [dTitle, setDTitle] = useState("");
  const [dArabic, setDArabic] = useState("");
  const [dUrdu, setDUrdu] = useState("");
  const [dEnglish, setDEnglish] = useState("");
  const [dRef, setDRef] = useState("");
  const reset = () => { setDId(null); setDTitle(""); setDArabic(""); setDUrdu(""); setDEnglish(""); setDRef(""); };
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["admin-custom-duas"] });
    queryClient.invalidateQueries({ queryKey: ["duas"] });
    queryClient.invalidateQueries({ queryKey: ["duas-all"] });
  };
  const save = useMutation({
    mutationFn: async () => dId
      ? await api.adminUpdateDua({ passcode, id: dId, category: dCat, title: dTitle, arabic: dArabic, urdu: dUrdu, english: dEnglish, reference: dRef })
      : await api.adminAddDua({ passcode, category: dCat, title: dTitle, arabic: dArabic, urdu: dUrdu, english: dEnglish, reference: dRef }),
    onSuccess: (r) => { if (r.ok) { notify(dId ? "Dua updated." : "Dua added."); reset(); refresh(); } else notify(r.error); },
  });
  const del = useMutation({
    mutationFn: (id: number) => api.adminDeleteDua({ passcode, id }),
    onSuccess: (r) => { if (r.ok) { notify("Dua deleted."); refresh(); } else notify(r.error); },
  });
  return (
    <Card>
      <SectionTitle>{dId ? "Edit dua" : "Duas manager"}</SectionTitle>
      <p className="mb-3 text-xs text-[var(--dim)]">
        Built-in duas come from Hisnul Muslim with references and cannot be edited or deleted. Duas you add
        appear alongside them in the app; always include a reference.
      </p>
      <form
        onSubmit={(e) => { e.preventDefault(); if (dArabic.trim()) save.mutate(); }}
        className="space-y-3"
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="adm-d-cat" className={labelCls}>Category</label>
            <select id="adm-d-cat" value={dCat} onChange={(e) => setDCat(e.target.value)} className={inputCls}>
              {(constants.data?.duaCategories ?? [dCat]).map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="adm-d-title" className={labelCls}>Title</label>
            <input id="adm-d-title" value={dTitle} onChange={(e) => setDTitle(e.target.value)} className={inputCls} />
          </div>
        </div>
        <div>
          <label htmlFor="adm-d-ar" className={labelCls}>Arabic text</label>
          <textarea id="adm-d-ar" dir="rtl" lang="ar" value={dArabic} onChange={(e) => setDArabic(e.target.value)} rows={3} className={`${inputCls} font-arabic text-lg`} required />
        </div>
        <div>
          <label htmlFor="adm-d-ur" className={labelCls}>Urdu translation</label>
          <textarea id="adm-d-ur" dir="rtl" lang="ur" value={dUrdu} onChange={(e) => setDUrdu(e.target.value)} rows={2} className={inputCls} />
        </div>
        <div>
          <label htmlFor="adm-d-en" className={labelCls}>English translation</label>
          <textarea id="adm-d-en" value={dEnglish} onChange={(e) => setDEnglish(e.target.value)} rows={2} className={inputCls} />
        </div>
        <div>
          <label htmlFor="adm-d-ref" className={labelCls}>Reference (e.g. Sahih Muslim 1234)</label>
          <input id="adm-d-ref" value={dRef} onChange={(e) => setDRef(e.target.value)} className={inputCls} />
        </div>
        <div className="flex gap-2">
          <GoldButton ariaLabel="Save dua">{dId ? "Save changes" : "Add dua"}</GoldButton>
          {dId && <button type="button" onClick={reset} className={smallBtn}>Cancel edit</button>}
        </div>
      </form>
      <h3 className="mt-5 mb-1 text-sm font-semibold text-[var(--text)]">Your added duas</h3>
      <ul className="divide-y divide-[var(--border)]">
        {(mine.data?.items ?? []).map((d) => (
          <li key={d.id} className="flex items-center justify-between gap-2 py-2">
            <span className="min-w-0">
              <span className="block truncate font-medium text-[var(--text)]">{d.title || d.arabic.slice(0, 40)}</span>
              <span className="text-xs text-[var(--dim)]">{d.category}{d.reference ? ` · ${d.reference}` : ""}</span>
            </span>
            <span className="flex shrink-0 gap-2">
              <button type="button" className={smallBtn} onClick={() => { setDId(d.id); setDCat(d.category); setDTitle(d.title); setDArabic(d.arabic); setDUrdu(d.urdu); setDEnglish(d.english); setDRef(d.reference); }}>Edit</button>
              <button type="button" className={dangerBtn} onClick={() => del.mutate(d.id)}>Delete</button>
            </span>
          </li>
        ))}
        {(mine.data?.items ?? []).length === 0 && <li className="py-2 text-sm text-[var(--dim)]">You have not added any duas yet.</li>}
      </ul>
    </Card>
  );
}

function HadithEntriesCard({ passcode, notify }: { passcode: string; notify: (m: string) => void }) {
  const queryClient = useQueryClient();
  const list = useQuery({ queryKey: ["custom-hadith"], queryFn: () => api.listCustomHadith({}) });
  const [hId, setHId] = useState<number | null>(null);
  const [collection, setCollection] = useState("");
  const [book, setBook] = useState("");
  const [number, setNumber] = useState("");
  const [arabic, setArabic] = useState("");
  const [english, setEnglish] = useState("");
  const [urdu, setUrdu] = useState("");
  const [reference, setReference] = useState("");
  const reset = () => { setHId(null); setCollection(""); setBook(""); setNumber(""); setArabic(""); setEnglish(""); setUrdu(""); setReference(""); };
  const save = useMutation({
    mutationFn: () => api.adminSaveHadithEntry({ passcode, id: hId ?? undefined, collection, book, hadithNumber: number, arabic, english, urdu, reference }),
    onSuccess: (r) => { if (r.ok) { notify("Hadith entry saved — it appears in the Hadith section, labelled as admin-added."); reset(); queryClient.invalidateQueries({ queryKey: ["custom-hadith"] }); } else notify(r.error); },
  });
  const del = useMutation({
    mutationFn: (id: number) => api.adminDeleteHadithEntry({ passcode, id }),
    onSuccess: (r) => { if (r.ok) { notify("Hadith entry deleted."); queryClient.invalidateQueries({ queryKey: ["custom-hadith"] }); } else notify(r.error); },
  });
  return (
    <Card>
      <SectionTitle>{hId ? "Edit hadith entry" : "Hadith entries manager"}</SectionTitle>
      <p className="mb-3 text-xs text-[var(--dim)]">
        The six verified collections stream from their published source and cannot be changed. Here you can
        add extra entries from your own books — a reference is required, and entries are shown in the app
        clearly labelled “Added by admin”.
      </p>
      <form onSubmit={(e) => { e.preventDefault(); if (collection.trim() && reference.trim()) save.mutate(); }} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="adm-h-col" className={labelCls}>Collection / book name</label>
            <input id="adm-h-col" value={collection} onChange={(e) => setCollection(e.target.value)} placeholder="e.g. Riyad as-Salihin" className={inputCls} required />
          </div>
          <div>
            <label htmlFor="adm-h-book" className={labelCls}>Chapter / book</label>
            <input id="adm-h-book" value={book} onChange={(e) => setBook(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label htmlFor="adm-h-num" className={labelCls}>Hadith number</label>
            <input id="adm-h-num" value={number} onChange={(e) => setNumber(e.target.value)} className={inputCls} />
          </div>
        </div>
        <div>
          <label htmlFor="adm-h-ar" className={labelCls}>Arabic text</label>
          <textarea id="adm-h-ar" dir="rtl" lang="ar" value={arabic} onChange={(e) => setArabic(e.target.value)} rows={2} className={`${inputCls} font-arabic text-lg`} />
        </div>
        <div>
          <label htmlFor="adm-h-en" className={labelCls}>English text</label>
          <textarea id="adm-h-en" value={english} onChange={(e) => setEnglish(e.target.value)} rows={2} className={inputCls} />
        </div>
        <div>
          <label htmlFor="adm-h-ur" className={labelCls}>Urdu text</label>
          <textarea id="adm-h-ur" dir="rtl" lang="ur" value={urdu} onChange={(e) => setUrdu(e.target.value)} rows={2} className={inputCls} />
        </div>
        <div>
          <label htmlFor="adm-h-ref" className={labelCls}>Reference (required)</label>
          <input id="adm-h-ref" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="e.g. Riyad as-Salihin 1" className={inputCls} required />
        </div>
        <div className="flex gap-2">
          <GoldButton ariaLabel="Save hadith entry">{hId ? "Save changes" : "Add entry"}</GoldButton>
          {hId && <button type="button" onClick={reset} className={smallBtn}>Cancel edit</button>}
        </div>
      </form>
      <ul className="mt-4 divide-y divide-[var(--border)]">
        {(list.data?.entries ?? []).map((h) => (
          <li key={h.id} className="flex items-center justify-between gap-2 py-2">
            <span className="min-w-0">
              <span className="block truncate font-medium text-[var(--text)]">{h.collection}{h.hadithNumber ? ` — ${h.hadithNumber}` : ""}</span>
              <span className="text-xs text-[var(--dim)]">{h.reference}</span>
            </span>
            <span className="flex shrink-0 gap-2">
              <button type="button" className={smallBtn} onClick={() => { setHId(h.id); setCollection(h.collection); setBook(h.book); setNumber(h.hadithNumber); setArabic(h.arabic); setEnglish(h.english); setUrdu(h.urdu); setReference(h.reference); }}>Edit</button>
              <button type="button" className={dangerBtn} onClick={() => del.mutate(h.id)}>Delete</button>
            </span>
          </li>
        ))}
        {(list.data?.entries ?? []).length === 0 && <li className="py-2 text-sm text-[var(--dim)]">No admin-added entries yet.</li>}
      </ul>
    </Card>
  );
}

function CategoriesCard({ passcode, notify }: { passcode: string; notify: (m: string) => void }) {
  const queryClient = useQueryClient();
  const constants = useQuery({ queryKey: ["constants"], queryFn: () => cachedLoad("constants", () => api.getConstants({})) });
  const mine = useQuery({ queryKey: ["admin-categories"], queryFn: () => api.adminListCategories({ passcode }) });
  const [kind, setKind] = useState<"article" | "video" | "dua">("dua");
  const [name, setName] = useState("");
  const add = useMutation({
    mutationFn: () => api.adminAddCategory({ passcode, kind, name: name.trim() }),
    onSuccess: (r) => {
      if (r.ok) { notify("Category added — it now appears in the app's pickers."); setName(""); queryClient.invalidateQueries({ queryKey: ["admin-categories"] }); queryClient.invalidateQueries({ queryKey: ["constants"] }); }
      else notify(r.error);
    },
  });
  const del = useMutation({
    mutationFn: (id: number) => api.adminDeleteCategory({ passcode, id }),
    onSuccess: (r) => { if (r.ok) { notify("Category removed."); queryClient.invalidateQueries({ queryKey: ["admin-categories"] }); queryClient.invalidateQueries({ queryKey: ["constants"] }); } else notify(r.error); },
  });
  const groups: { kind: "article" | "video" | "dua"; label: string; builtin: string[] }[] = [
    { kind: "article", label: "Article / story categories", builtin: constants.data?.articleCategories ?? [] },
    { kind: "video", label: "Video / audio categories", builtin: constants.data?.videoCategories ?? [] },
    { kind: "dua", label: "Dua categories", builtin: constants.data?.duaCategories ?? [] },
  ];
  return (
    <Card>
      <SectionTitle>Content categories manager</SectionTitle>
      <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) add.mutate(); }} className="flex flex-wrap items-end gap-2">
        <div>
          <label htmlFor="adm-cat-kind" className={labelCls}>For</label>
          <select id="adm-cat-kind" value={kind} onChange={(e) => setKind(e.target.value as "article" | "video" | "dua")} className={inputCls}>
            <option value="dua">Duas</option>
            <option value="article">Articles / stories</option>
            <option value="video">Videos / audio</option>
          </select>
        </div>
        <div className="min-w-48 flex-1">
          <label htmlFor="adm-cat-name" className={labelCls}>New category name</label>
          <input id="adm-cat-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Ramadan Duas" className={inputCls} />
        </div>
        <GoldButton ariaLabel="Add category">Add category</GoldButton>
      </form>
      <div className="mt-4 space-y-3">
        {groups.map((g) => (
          <div key={g.kind}>
            <h3 className="text-sm font-semibold text-[var(--text)]">{g.label}</h3>
            <p className="text-xs text-[var(--dim)]">Built-in: {g.builtin.join(" · ") || "—"}</p>
            <ul className="mt-1 space-y-1">
              {(mine.data?.items ?? []).filter((c) => c.kind === g.kind).map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2 text-sm">
                  <span className="text-[var(--text)]">+ {c.name} <span className="text-xs text-[var(--dim)]">(yours)</span></span>
                  <button type="button" className={dangerBtn} onClick={() => del.mutate(c.id)}>Delete</button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-[var(--dim)]">Built-in categories cannot be deleted. Deleting one of yours does not delete content already filed under it.</p>
    </Card>
  );
}

function NameNotesCard({ passcode, notify }: { passcode: string; notify: (m: string) => void }) {
  const queryClient = useQueryClient();
  const names = useQuery({ queryKey: ["names"], queryFn: () => cachedLoad("names", () => api.getNames({})) });
  const notes = useQuery({ queryKey: ["admin-name-notes"], queryFn: () => api.adminListNameNotes({ passcode }) });
  const [num, setNum] = useState(1);
  const [note, setNote] = useState<string | null>(null);
  const [audio, setAudio] = useState<string | null>(null);
  const saved = (notes.data?.items ?? []).find((n) => n.number === num);
  const save = useMutation({
    mutationFn: () => api.adminSetNameNote({ passcode, number: num, note: (note ?? saved?.note ?? "").trim(), audioUrl: (audio ?? saved?.audioUrl ?? "").trim() }),
    onSuccess: (r) => {
      if (r.ok) { notify("Saved — it shows on that Name's card in Asma ul Husna."); setNote(null); setAudio(null); queryClient.invalidateQueries({ queryKey: ["admin-name-notes"] }); queryClient.invalidateQueries({ queryKey: ["names"] }); }
      else notify(r.error);
    },
  });
  const selectedName = (names.data?.names ?? []).find((n) => n.number === num);
  return (
    <Card>
      <SectionTitle>Asma ul Husna — notes &amp; audio links</SectionTitle>
      <p className="mb-3 text-xs text-[var(--dim)]">
        The 99 Names themselves come from the verified Aladhan source and are never edited. Here you attach
        your own note and/or a pronunciation audio link to a Name; both appear on its card.
      </p>
      <div className="space-y-3">
        <div>
          <label htmlFor="adm-nn-num" className={labelCls}>Name</label>
          <select id="adm-nn-num" value={num} onChange={(e) => { setNum(Number(e.target.value)); setNote(null); setAudio(null); }} className={inputCls}>
            {(names.data?.names ?? []).map((n) => (
              <option key={n.number} value={n.number}>{n.number}. {n.transliteration} — {n.arabic}</option>
            ))}
          </select>
        </div>
        {selectedName && <p className="text-sm text-[var(--dim)]">{selectedName.englishMeaning}</p>}
        <div>
          <label htmlFor="adm-nn-note" className={labelCls}>Note (blank + blank link = remove)</label>
          <textarea id="adm-nn-note" value={note ?? saved?.note ?? ""} onChange={(e) => setNote(e.target.value)} rows={2} className={inputCls} />
        </div>
        <div>
          <label htmlFor="adm-nn-audio" className={labelCls}>Pronunciation audio link (https://…)</label>
          <input id="adm-nn-audio" value={audio ?? saved?.audioUrl ?? ""} onChange={(e) => setAudio(e.target.value)} placeholder="https://…" className={inputCls} />
        </div>
        <GoldButton ariaLabel="Save name note" onClick={() => save.mutate()}>Save for this Name</GoldButton>
      </div>
      {(notes.data?.items ?? []).length > 0 && (
        <p className="mt-3 text-xs text-[var(--dim)]">
          Notes saved for: {(notes.data?.items ?? []).map((n) => `#${n.number}`).join(", ")}
        </p>
      )}
    </Card>
  );
}

function RamadanCard({ passcode }: { passcode: string }) {
  const { values, isPending, set } = useSettings(passcode);
  return (
    <Card>
      <SectionTitle>Ramadan content manager</SectionTitle>
      {isPending ? <Loading /> : (
        <div className="space-y-4">
          <SettingField label="Sehri / Iftar note (shown in the Ramadan section)" k="ramadan_note" values={values} set={set} textarea
            hint="For example local masjid timings advice or a community iftar note. Sehri/Iftar times themselves always come from the prayer-times source." />
          <SettingField label="Laylatul Qadr note (shown under the Ramadan duas)" k="qadr_note" values={values} set={set} textarea />
          <p className="text-xs text-[var(--dim)]">
            Ramadan duas are managed in the Duas manager above — add them under a “Ramadan Duas” category
            (create it in the Categories manager) and they appear in the Duas section right away.
          </p>
        </div>
      )}
    </Card>
  );
}

function FaqCard({ passcode, notify }: { passcode: string; notify: (m: string) => void }) {
  const queryClient = useQueryClient();
  const list = useQuery({ queryKey: ["faqs"], queryFn: () => api.listFaqs({}) });
  const [fId, setFId] = useState<number | null>(null);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [sort, setSort] = useState("0");
  const reset = () => { setFId(null); setQuestion(""); setAnswer(""); setSort("0"); };
  const save = useMutation({
    mutationFn: () => api.adminSaveFaq({ passcode, id: fId ?? undefined, question, answer, sort: Number(sort) || 0 }),
    onSuccess: (r) => { if (r.ok) { notify("FAQ saved — it shows in Settings → Help & FAQ."); reset(); queryClient.invalidateQueries({ queryKey: ["faqs"] }); } else notify(r.error); },
  });
  const del = useMutation({
    mutationFn: (id: number) => api.adminDeleteFaq({ passcode, id }),
    onSuccess: (r) => { if (r.ok) { notify("FAQ deleted."); queryClient.invalidateQueries({ queryKey: ["faqs"] }); } else notify(r.error); },
  });
  return (
    <Card>
      <SectionTitle>{fId ? "Edit FAQ" : "FAQ manager"}</SectionTitle>
      <form onSubmit={(e) => { e.preventDefault(); if (question.trim() && answer.trim()) save.mutate(); }} className="space-y-3">
        <div>
          <label htmlFor="adm-f-q" className={labelCls}>Question</label>
          <input id="adm-f-q" value={question} onChange={(e) => setQuestion(e.target.value)} className={inputCls} required />
        </div>
        <div>
          <label htmlFor="adm-f-a" className={labelCls}>Answer</label>
          <textarea id="adm-f-a" value={answer} onChange={(e) => setAnswer(e.target.value)} rows={3} className={inputCls} required />
        </div>
        <div>
          <label htmlFor="adm-f-sort" className={labelCls}>Display order (lower first)</label>
          <input id="adm-f-sort" type="number" value={sort} onChange={(e) => setSort(e.target.value)} className={inputCls} />
        </div>
        <div className="flex gap-2">
          <GoldButton ariaLabel="Save FAQ">{fId ? "Save changes" : "Add FAQ"}</GoldButton>
          {fId && <button type="button" onClick={reset} className={smallBtn}>Cancel edit</button>}
        </div>
      </form>
      <ul className="mt-4 divide-y divide-[var(--border)]">
        {(list.data?.faqs ?? []).map((f) => (
          <li key={f.id} className="flex items-center justify-between gap-2 py-2">
            <span className="min-w-0">
              <span className="block truncate font-medium text-[var(--text)]">{f.question}</span>
              <span className="line-clamp-1 block text-xs text-[var(--dim)]">{f.answer}</span>
            </span>
            <span className="flex shrink-0 gap-2">
              <button type="button" className={smallBtn} onClick={() => { setFId(f.id); setQuestion(f.question); setAnswer(f.answer); }}>Edit</button>
              <button type="button" className={dangerBtn} onClick={() => del.mutate(f.id)}>Delete</button>
            </span>
          </li>
        ))}
        {(list.data?.faqs ?? []).length === 0 && <li className="py-2 text-sm text-[var(--dim)]">No FAQs yet.</li>}
      </ul>
    </Card>
  );
}

function SupportCard({ passcode, notify }: { passcode: string; notify: (m: string) => void }) {
  const queryClient = useQueryClient();
  const list = useQuery({ queryKey: ["admin-support"], queryFn: () => api.adminListSupport({ passcode }) });
  const setStatus = useMutation({
    mutationFn: (args: { id: number; status: "open" | "answered" | "closed" }) => api.adminSetSupportStatus({ passcode, ...args }),
    onSuccess: (r) => { if (r.ok) { queryClient.invalidateQueries({ queryKey: ["admin-support"] }); queryClient.invalidateQueries({ queryKey: ["admin-stats"] }); } else notify(r.error); },
  });
  const del = useMutation({
    mutationFn: (id: number) => api.adminDeleteSupport({ passcode, id }),
    onSuccess: (r) => { if (r.ok) { notify("Message deleted."); queryClient.invalidateQueries({ queryKey: ["admin-support"] }); } else notify(r.error); },
  });
  return (
    <Card>
      <SectionTitle>Feedback &amp; support inbox</SectionTitle>
      <p className="mb-3 text-xs text-[var(--dim)]">Messages sent from Settings → “Send feedback” in the app land here.</p>
      {list.isPending ? <Loading /> : (
        <ul className="divide-y divide-[var(--border)]">
          {(list.data?.items ?? []).map((m) => (
            <li key={m.id} className="py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-medium text-[var(--text)]">
                  {m.name || "Anonymous"}{m.contact ? <span className="text-[var(--dim)]"> · {m.contact}</span> : null}
                </span>
                <span className="text-xs text-[var(--dim)]">{new Date(m.createdAt).toLocaleString()}</span>
              </div>
              <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-[var(--text)]">{m.message}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <label className="sr-only" htmlFor={`adm-sup-${m.id}`}>Status for message {m.id}</label>
                <select
                  id={`adm-sup-${m.id}`}
                  value={m.status}
                  onChange={(e) => setStatus.mutate({ id: m.id, status: e.target.value as "open" | "answered" | "closed" })}
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-sm text-[var(--text)]"
                >
                  <option value="open">Open</option>
                  <option value="answered">Answered</option>
                  <option value="closed">Closed</option>
                </select>
                <button type="button" className={dangerBtn} onClick={() => del.mutate(m.id)}>Delete</button>
              </div>
            </li>
          ))}
          {(list.data?.items ?? []).length === 0 && <li className="py-2 text-sm text-[var(--dim)]">No messages yet.</li>}
        </ul>
      )}
    </Card>
  );
}

function DefaultsCard({ passcode, notify }: { passcode: string; notify: (m: string) => void }) {
  const queryClient = useQueryClient();
  const { values, isPending } = useSettings(passcode);
  const constants = useQuery({ queryKey: ["constants"], queryFn: () => cachedLoad("constants", () => api.getConstants({})) });
  const [city, setCity] = useState<string | null>(null);
  const [method, setMethod] = useState<string | null>(null);
  const [school, setSchool] = useState<string | null>(null);
  const [hijri, setHijri] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: async () => {
      const cv = city ?? (values["default_city"] ? `${values["default_city"]}|${values["default_country"] ?? ""}` : "");
      const [c = "", co = ""] = cv.split("|");
      await api.adminSetSetting({ passcode, key: "default_city", value: c });
      await api.adminSetSetting({ passcode, key: "default_country", value: co });
      await api.adminSetSetting({ passcode, key: "default_method", value: method ?? values["default_method"] ?? "" });
      await api.adminSetSetting({ passcode, key: "default_school", value: school ?? values["default_school"] ?? "" });
      return api.adminSetSetting({ passcode, key: "default_hijri_adjust", value: hijri ?? values["default_hijri_adjust"] ?? "" });
    },
    onSuccess: (r) => { notify(r.ok ? "Defaults saved — they apply to a fresh install's first setup." : r.error); queryClient.invalidateQueries({ queryKey: ["admin-settings"] }); },
  });
  const cityValue = city ?? (values["default_city"] ? `${values["default_city"]}|${values["default_country"] ?? ""}` : "");
  return (
    <Card>
      <SectionTitle>Default prayer settings</SectionTitle>
      <p className="mb-3 text-xs text-[var(--dim)]">
        These are the starting city, calculation method, Asr school and Hijri adjustment for a fresh setup.
        Your own saved Settings in the app always win once chosen.
      </p>
      {isPending ? <Loading /> : (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="adm-def-city" className={labelCls}>Default city</label>
              <select id="adm-def-city" value={cityValue} onChange={(e) => setCity(e.target.value)} className={inputCls}>
                <option value="">App default (Lahore, Pakistan)</option>
                {(constants.data?.cities ?? []).map((c) => (
                  <option key={`${c.city}|${c.country}`} value={`${c.city}|${c.country}`}>{c.city}, {c.country}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="adm-def-method" className={labelCls}>Default calculation method</label>
              <select id="adm-def-method" value={method ?? values["default_method"] ?? ""} onChange={(e) => setMethod(e.target.value)} className={inputCls}>
                <option value="">App default (Karachi)</option>
                {(constants.data?.methods ?? []).map((m) => <option key={m.id} value={String(m.id)}>{m.name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="adm-def-school" className={labelCls}>Default Asr school</label>
              <select id="adm-def-school" value={school ?? values["default_school"] ?? ""} onChange={(e) => setSchool(e.target.value)} className={inputCls}>
                <option value="">App default (Hanafi)</option>
                <option value="1">Hanafi</option>
                <option value="0">Standard (Shafi'i / Maliki / Hanbali)</option>
              </select>
            </div>
            <div>
              <label htmlFor="adm-def-hijri" className={labelCls}>Default Hijri adjustment (days)</label>
              <select id="adm-def-hijri" value={hijri ?? values["default_hijri_adjust"] ?? ""} onChange={(e) => setHijri(e.target.value)} className={inputCls}>
                <option value="">0 (none)</option>
                {[-2, -1, 1, 2].map((n) => <option key={n} value={String(n)}>{n > 0 ? `+${n}` : n}</option>)}
              </select>
            </div>
          </div>
          <GoldButton ariaLabel="Save default prayer settings" onClick={() => save.mutate()}>Save defaults</GoldButton>
        </div>
      )}
    </Card>
  );
}

function AppSettingsCard({ passcode }: { passcode: string }) {
  const { values, isPending, set } = useSettings(passcode);
  return (
    <Card>
      <SectionTitle>App settings</SectionTitle>
      {isPending ? <Loading /> : (
        <div className="space-y-4">
          <SettingField label="App display name (blank = NOOR E ISLAM)" k="app_name" values={values} set={set} placeholder="NOOR E ISLAM" />
          <div className="grid gap-3 sm:grid-cols-2">
            <SettingField label="Contact email (shown in Settings)" k="contact_email" values={values} set={set} placeholder="you@example.com" />
            <SettingField label="Contact phone / WhatsApp (shown in Settings)" k="contact_phone" values={values} set={set} placeholder="+92…" />
          </div>
          <SettingField label="Zakat — gold price per gram (prefills the calculator)" k="gold_price_gram" values={values} set={set} type="number"
            hint="Your local rate, in the user's currency. The calculator still lets each person change it, and the page explains prices are not fetched live." />
          <SettingField label="Zakat — silver price per gram (prefills the calculator)" k="silver_price_gram" values={values} set={set} type="number" />
        </div>
      )}
    </Card>
  );
}

function UserDataCard({ passcode, notify }: { passcode: string; notify: (m: string) => void }) {
  const queryClient = useQueryClient();
  const [confirmKind, setConfirmKind] = useState<string | null>(null);
  const clear = useMutation({
    mutationFn: (kind: "bookmarks" | "tasbeeh" | "fasting" | "progress" | "dailyCache") => api.adminClearUserData({ passcode, kind }),
    onSuccess: (r) => {
      notify(r.ok ? "Cleared." : r.error);
      setConfirmKind(null);
      queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
      queryClient.invalidateQueries();
    },
  });
  const rows: { kind: "bookmarks" | "tasbeeh" | "fasting" | "progress" | "dailyCache"; label: string }[] = [
    { kind: "bookmarks", label: "Clear all bookmarks" },
    { kind: "tasbeeh", label: "Clear tasbeeh history" },
    { kind: "fasting", label: "Clear fasting log" },
    { kind: "progress", label: "Reset Quran reading position" },
    { kind: "dailyCache", label: "Clear daily-content cache" },
  ];
  return (
    <Card>
      <SectionTitle>User data management</SectionTitle>
      <p className="mb-3 text-xs text-[var(--dim)]">
        This app serves its owner on a single account — there are no separate user accounts to block or
        delete. What you can manage is the stored user data itself (counts are on the dashboard above).
        These actions cannot be undone.
      </p>
      <div className="flex flex-wrap gap-2">
        {rows.map((r) => (
          confirmKind === r.kind ? (
            <button key={r.kind} type="button" className="rounded-full bg-[var(--danger)] px-4 py-2 text-sm font-semibold text-white" onClick={() => clear.mutate(r.kind)}>
              Tap again to confirm: {r.label}
            </button>
          ) : (
            <button key={r.kind} type="button" className={dangerBtn} onClick={() => setConfirmKind(r.kind)}>{r.label}</button>
          )
        ))}
      </div>
    </Card>
  );
}

function ExportCard({ passcode, notify }: { passcode: string; notify: (m: string) => void }) {
  const csv = useMutation({
    mutationFn: (kind: "tasbeeh" | "bookmarks" | "fasting") => api.adminExportCsv({ passcode, kind }),
    onSuccess: (r) => { if (r.ok) { downloadFile(r.filename, r.csv, "text/csv"); notify(`Downloaded ${r.filename}.`); } else notify("Export failed."); },
  });
  const backup = useMutation({
    mutationFn: () => api.adminExportBackup({ passcode }),
    onSuccess: (r) => { if (r.ok) { downloadFile("noor-e-islam-backup.json", r.backup, "application/json"); notify("Backup downloaded — keep it somewhere safe."); } else notify("Backup failed."); },
  });
  const restore = useMutation({
    mutationFn: (text: string) => api.adminImportBackup({ passcode, backup: text }),
    onSuccess: (r) => notify(r.ok ? "Backup restored — content and settings replaced from the file." : r.error),
    onError: () => notify("Restore failed — the file could not be read."),
  });
  const onFile = (file: File | undefined) => {
    if (!file) return;
    void file.text().then((t) => restore.mutate(t));
  };
  return (
    <Card>
      <SectionTitle>Data export, backup &amp; restore</SectionTitle>
      <div className="space-y-4">
        <div>
          <h3 className="mb-2 text-sm font-semibold text-[var(--text)]">Export activity (CSV — opens in Excel / Sheets)</h3>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={smallBtn} onClick={() => csv.mutate("tasbeeh")}>⬇ Tasbeeh log CSV</button>
            <button type="button" className={smallBtn} onClick={() => csv.mutate("bookmarks")}>⬇ Bookmarks CSV</button>
            <button type="button" className={smallBtn} onClick={() => csv.mutate("fasting")}>⬇ Fasting log CSV</button>
          </div>
        </div>
        <div>
          <h3 className="mb-2 text-sm font-semibold text-[var(--text)]">Full backup (JSON)</h3>
          <p className="mb-2 text-xs text-[var(--dim)]">
            Contains all admin-managed content and settings — never the admin passcode. Restoring replaces
            the current articles, videos, duas, announcements, FAQs, categories, hadith entries, name notes,
            schedule and settings with the file's.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <GoldButton ariaLabel="Download full backup" onClick={() => backup.mutate()}>⬇ Download backup</GoldButton>
            <label className={`${smallBtn} cursor-pointer`}>
              ⬆ Restore from backup file
              <input
                type="file"
                accept="application/json,.json"
                className="sr-only"
                aria-label="Choose a backup JSON file to restore"
                onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }}
              />
            </label>
          </div>
        </div>
      </div>
    </Card>
  );
}

function SecurityCard({ passcode, notify }: { passcode: string; notify: (m: string) => void }) {
  const [newPw, setNewPw] = useState("");
  const changePw = useMutation({
    mutationFn: () => api.adminChangePasscode({ current: passcode, next: newPw }),
    onSuccess: (r) => notify(r.ok ? "Passcode changed. Use the new one next sign-in." : r.error),
    onError: () => notify("Passcode change failed."),
  });
  return (
    <Card>
      <SectionTitle>Security</SectionTitle>
      <form
        onSubmit={(e) => { e.preventDefault(); if (newPw.length >= 6) changePw.mutate(); }}
        className="flex flex-wrap items-end gap-3"
      >
        <div className="min-w-52 flex-1">
          <label htmlFor="adm-newpw" className={labelCls}>New passcode (min 6 characters)</label>
          <input id="adm-newpw" type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} autoComplete="new-password" className={inputCls} />
        </div>
        <GoldButton ariaLabel="Change admin passcode">Change passcode</GoldButton>
      </form>
      <p className="mt-2 text-xs text-[var(--dim)]">
        Passcodes are stored as SHA-256 hashes only; every admin action is written to the audit log below.
      </p>
    </Card>
  );
}

function AuditCard({ passcode }: { passcode: string }) {
  const stats = useQuery({ queryKey: ["admin-stats"], queryFn: () => api.adminStats({ passcode }) });
  return (
    <Card>
      <SectionTitle>Audit log — admin activity</SectionTitle>
      {stats.data?.ok && stats.data.audit.length > 0 ? (
        <ul className="divide-y divide-[var(--border)] text-sm">
          {stats.data.audit.map((l) => (
            <li key={l.id} className="flex items-baseline justify-between gap-3 py-1.5">
              <span className="text-[var(--text)]">{l.action} <span className="text-[var(--dim)]">{l.detail}</span></span>
              <span className="shrink-0 text-xs text-[var(--dim)]">{new Date(l.createdAt).toLocaleString()}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-[var(--dim)]">No admin activity recorded yet.</p>
      )}
    </Card>
  );
}

function AdminPanel({ passcode, onLogout }: { passcode: string; onLogout: () => void }) {
  const [msg, setMsg] = useState("");
  const notify = (m: string) => setMsg(m);
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-2xl font-bold text-[var(--text)]">Admin Panel</h2>
        <button type="button" onClick={onLogout} className={smallBtn}>
          Sign out
        </button>
      </div>
      {msg && <p className="rounded-lg border border-[var(--accent)] bg-[var(--surface-2)] px-4 py-2 text-sm text-[var(--text)]" role="status">{msg}</p>}

      <StatsCard passcode={passcode} />
      <AnalyticsCard passcode={passcode} />
      <SearchCard passcode={passcode} />
      <HomeCard passcode={passcode} />
      <AnnouncementsCard passcode={passcode} notify={notify} />
      <NoticeCard passcode={passcode} notify={notify} />
      <DailyCard passcode={passcode} notify={notify} />
      <ScheduleCard passcode={passcode} notify={notify} />
      <ArticlesCard passcode={passcode} notify={notify} />
      <VideosCard passcode={passcode} notify={notify} />
      <DuasCard passcode={passcode} notify={notify} />
      <HadithEntriesCard passcode={passcode} notify={notify} />
      <CategoriesCard passcode={passcode} notify={notify} />
      <NameNotesCard passcode={passcode} notify={notify} />
      <RamadanCard passcode={passcode} />
      <FaqCard passcode={passcode} notify={notify} />
      <SupportCard passcode={passcode} notify={notify} />
      <DefaultsCard passcode={passcode} notify={notify} />
      <AppSettingsCard passcode={passcode} />
      <UserDataCard passcode={passcode} notify={notify} />
      <ExportCard passcode={passcode} notify={notify} />
      <SecurityCard passcode={passcode} notify={notify} />
      <AuditCard passcode={passcode} />
    </div>
  );
}
