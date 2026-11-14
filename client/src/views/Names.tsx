import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import { cachedLoad } from "../offline";
import { BookmarkButton, ErrorState, Loading, useApp } from "../shared";

export function NamesView() {
  const { prefs } = useApp();
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  const names = useQuery({ queryKey: ["names"], queryFn: () => cachedLoad("names", () => api.getNames({})) });

  const filtered = useMemo(() => {
    const all = names.data?.names ?? [];
    const needle = q.trim().toLowerCase();
    if (!needle) return all;
    return all.filter(
      (n) =>
        n.transliteration.toLowerCase().includes(needle) ||
        n.englishMeaning.toLowerCase().includes(needle) ||
        n.arabic.includes(q.trim()),
    );
  }, [names.data, q]);

  if (names.isPending) return <Loading />;
  if (names.error || !names.data) return <ErrorState onRetry={() => names.refetch()} />;
  const current = selected != null ? names.data.names.find((n) => n.number === selected) : null;

  return (
    <div className="space-y-4">
      <label className="sr-only" htmlFor="names-search">Search the 99 Names</label>
      <input
        id="names-search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search by name or meaning…"
        className="w-full rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-[var(--text)]"
      />

      {current && (
        <article className="geo-pattern rounded-[var(--radius)] border border-[var(--accent)] bg-[var(--emerald)] p-6 text-center">
          <p className="text-sm text-[#e7c65a]">#{current.number} of 99</p>
          <p dir="rtl" lang="ar" className="mt-1 font-arabic text-5xl leading-snug text-[#f3ecd9]">{current.arabic}</p>
          <p className="font-display mt-2 text-2xl font-bold text-[#e7c65a]">{current.transliteration}</p>
          <p className="mt-2 text-[#f3ecd9]">{current.englishMeaning}</p>
          {current.urduMeaning && (
            <p dir="rtl" lang="ur" className="mt-1 text-[#f3ecd9]/85">{current.urduMeaning}</p>
          )}
          {current.note && (
            <p className="mx-auto mt-3 max-w-md rounded-lg border border-[#e7c65a]/40 bg-[#06231a]/60 px-3 py-2 text-sm leading-relaxed text-[#f3ecd9]">
              {current.note}
            </p>
          )}
          {current.audioUrl && (
            <p className="mt-3">
              <a href={current.audioUrl} target="_blank" rel="noreferrer" className="text-sm font-medium text-[#e7c65a] underline">
                🔊 Listen to pronunciation
              </a>
            </p>
          )}
          <div className="mt-4 flex items-center justify-center gap-2">
            <button
              type="button"
              disabled={current.number <= 1}
              onClick={() => setSelected(current.number - 1)}
              className="rounded-full border border-[#e7c65a]/50 px-4 py-2 text-sm text-[#f3ecd9] disabled:opacity-40"
            >
              ← Previous
            </button>
            <BookmarkButton kind="name" refKey={String(current.number)} title={`${current.transliteration} — ${current.arabic}`} snippet={current.englishMeaning} />
            <button
              type="button"
              disabled={current.number >= 99}
              onClick={() => setSelected(current.number + 1)}
              className="rounded-full border border-[#e7c65a]/50 px-4 py-2 text-sm text-[#f3ecd9] disabled:opacity-40"
            >
              Next →
            </button>
          </div>
        </article>
      )}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {filtered.map((n) => (
          <button
            key={n.number}
            type="button"
            aria-pressed={selected === n.number}
            onClick={() => setSelected(n.number)}
            className={`rounded-[var(--radius)] border p-3 text-center transition ${
              selected === n.number
                ? "border-[var(--accent)] bg-[var(--surface-2)]"
                : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)]"
            }`}
          >
            <span className="text-xs text-[var(--dim)]">{n.number}</span>
            <span dir="rtl" lang="ar" className="block font-arabic text-2xl leading-snug text-[var(--text)]">{n.arabic}</span>
            <span className="block text-sm font-semibold text-[var(--accent-bright)]">{n.transliteration}</span>
            <span className="line-clamp-2 block text-xs text-[var(--dim)]">
              {prefs.language === "ur" && n.urduMeaning ? n.urduMeaning : n.englishMeaning}
            </span>
          </button>
        ))}
      </div>
      {filtered.length === 0 && <p className="text-center text-sm text-[var(--dim)]">No name matches “{q}”.</p>}
      <p className="text-center text-xs text-[var(--dim)]">
        Names, transliteration and English meanings from the Aladhan Asma ul Husna API; Urdu glosses are the standard published meanings.
      </p>
    </div>
  );
}
