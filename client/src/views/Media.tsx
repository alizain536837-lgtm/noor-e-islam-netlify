import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import { cachedLoad } from "../offline";
import { ErrorState, GhostButton, Loading, useApp } from "../shared";

export const VIDEO_CATEGORIES = [
  "Quran Recitation",
  "Islamic Lectures",
  "Educational Videos",
  "Islamic Stories",
  "Nasheeds",
];

export const ARTICLE_CATEGORIES = [
  "Stories of Prophets",
  "Islamic History",
  "Stories for Children",
  "Stories of Sahaba",
  "Islamic Lessons",
  "Articles",
];

function youtubeId(url: string): string | null {
  const m = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,})/);
  return m ? m[1]! : null;
}

export function MediaView() {
  const { nav } = useApp();
  const [category, setCategory] = useState<string>(nav.mediaCategory ?? "All");
  useEffect(() => { if (nav.mediaCategory) setCategory(nav.mediaCategory); }, [nav.mediaCategory]);
  const videos = useQuery({ queryKey: ["videos"], queryFn: () => cachedLoad("videos", () => api.listVideos({})) });
  const pubSettings = useQuery({ queryKey: ["public-settings"], queryFn: () => cachedLoad("public-settings", () => api.getPublicSettings({})) });
  const constants = useQuery({ queryKey: ["constants"], queryFn: () => cachedLoad("constants", () => api.getConstants({})) });
  const categories = constants.data?.videoCategories ?? [...VIDEO_CATEGORIES];
  const featuredId = pubSettings.data?.featuredVideoId ?? 0;
  const filtered = (videos.data?.videos ?? []).filter((v) => category === "All" || v.category === category);
  // The admin's featured pick is pinned first (in the All view and in its
  // own category).
  const shown = featuredId
    ? [...filtered].sort((a, b) => (b.id === featuredId ? 1 : 0) - (a.id === featuredId ? 1 : 0))
    : filtered;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Video categories">
        {["All", ...categories].map((c) => (
          <GhostButton key={c} active={category === c} onClick={() => setCategory(c)}>{c}</GhostButton>
        ))}
      </div>
      {videos.isPending && <Loading />}
      {videos.error && <ErrorState onRetry={() => videos.refetch()} />}
      {videos.data && shown.length === 0 && (
        <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-6 text-center">
          <p className="text-[var(--text)]">No videos in this category yet.</p>
          <p className="mt-1 text-sm text-[var(--dim)]">
            Videos are added by the admin from authorized sources (YouTube channels, publishers) through the
            Admin Panel — the app only plays media the admin has rights to share.
          </p>
        </div>
      )}
      <div className="space-y-4">
        {shown.map((v) => {
          const yt = youtubeId(v.url);
          return (
            <article key={v.id} className="overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
              {yt ? (
                <div className="aspect-video w-full">
                  <iframe
                    title={v.title}
                    src={`https://www.youtube-nocookie.com/embed/${yt}`}
                    className="h-full w-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              ) : null}
              <div className="p-4">
                <span className="text-xs font-medium uppercase tracking-wide text-[var(--accent-bright)]">{v.category}</span>
                {v.id === featuredId && (
                  <span className="ms-2 rounded-full bg-[var(--accent)] px-2 py-0.5 text-xs font-semibold text-[var(--accent-ink)]">★ Featured</span>
                )}
                <h3 className="font-medium text-[var(--text)]">{v.kind === "audio" ? "🎧 " : ""}{v.title}</h3>
                {!yt && (
                  <a href={v.url} target="_blank" rel="noreferrer" className="mt-1 inline-block text-sm text-[var(--accent-bright)] underline">
                    {v.kind === "audio" ? "🎧 Listen at source" : "▶ Watch / listen at source"}
                  </a>
                )}
              </div>
            </article>
          );
        })}
      </div>
      <p className="text-center text-xs text-[var(--dim)]">
        Videos play from their authorized source; an internet connection is needed for video playback.
      </p>
    </div>
  );
}

export function StoriesView() {
  const { nav } = useApp();
  const [category, setCategory] = useState<string>(nav.storyCategory ?? "All");
  const [openId, setOpenId] = useState<number | null>(null);
  useEffect(() => { if (nav.storyCategory) setCategory(nav.storyCategory); }, [nav.storyCategory]);
  const articles = useQuery({ queryKey: ["articles"], queryFn: () => cachedLoad("articles", () => api.listArticles({})) });
  const constants = useQuery({ queryKey: ["constants"], queryFn: () => cachedLoad("constants", () => api.getConstants({})) });
  const categories = constants.data?.articleCategories ?? [...ARTICLE_CATEGORIES];
  const shown = (articles.data?.articles ?? []).filter((a) => category === "All" || a.category === category);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Story and article categories">
        {["All", ...categories].map((c) => (
          <GhostButton key={c} active={category === c} onClick={() => setCategory(c)}>{c}</GhostButton>
        ))}
      </div>
      {articles.isPending && <Loading />}
      {articles.error && <ErrorState onRetry={() => articles.refetch()} />}
      {articles.data && shown.length === 0 && (
        <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-6 text-center">
          <p className="text-[var(--text)]">No stories or articles published yet.</p>
          <p className="mt-1 text-sm text-[var(--dim)]">
            Content is written and published by the admin from the Admin Panel, so everything here is reviewed
            before it appears.
          </p>
        </div>
      )}
      <div className="space-y-3">
        {shown.map((a) => (
          <article key={a.id} className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
            <span className="text-xs font-medium uppercase tracking-wide text-[var(--accent-bright)]">
              {a.category} · {a.language === "ur" ? "اردو" : "English"}
            </span>
            <h3 className="font-display mt-1 text-lg font-bold text-[var(--text)]">{a.title}</h3>
            {openId === a.id ? (
              <div dir={a.language === "ur" ? "rtl" : "ltr"} lang={a.language}>
                {a.body.split(/\n{2,}/).map((para, i) => (
                  <p key={i} className="mt-2 leading-relaxed text-[var(--text)]">{para}</p>
                ))}
                <button type="button" onClick={() => setOpenId(null)} className="mt-3 text-sm text-[var(--accent-bright)] underline">
                  Close
                </button>
              </div>
            ) : (
              <>
                <p className="mt-1 line-clamp-3 text-sm text-[var(--dim)]">{a.body}</p>
                <button type="button" onClick={() => setOpenId(a.id)} className="mt-2 text-sm font-medium text-[var(--accent-bright)] underline">
                  Read →
                </button>
              </>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
