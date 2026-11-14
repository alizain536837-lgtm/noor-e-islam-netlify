import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import { cachedLoad, loadDuas } from "../offline";
import { BookmarkButton, ErrorState, GhostButton, Loading, useApp } from "../shared";

export function DuasView() {
  const { nav, prefs } = useApp();
  const constants = useQuery({ queryKey: ["constants"], queryFn: () => cachedLoad("constants", () => api.getConstants({})) });
  const categories = constants.data?.duaCategories ?? [];
  const [category, setCategory] = useState<string>(nav.duaCategory ?? "Morning Azkar");

  useEffect(() => {
    if (nav.duaCategory) setCategory(nav.duaCategory);
  }, [nav.duaCategory]);

  const duas = useQuery({
    queryKey: ["duas", category],
    queryFn: () => loadDuas(category),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Dua categories">
        {categories.map((c) => (
          <GhostButton key={c} active={category === c} onClick={() => setCategory(c)}>
            {c}
          </GhostButton>
        ))}
      </div>

      {duas.isPending && <Loading />}
      {duas.error && <ErrorState onRetry={() => duas.refetch()} />}
      {duas.data && duas.data.duas.length === 0 && (
        <p className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5 text-center text-sm text-[var(--dim)]">
          No duas in this category yet. The admin can add more from the Admin Panel.
        </p>
      )}
      <div className="space-y-3">
        {duas.data?.duas.map((d) => (
          <article key={d.id} className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="mb-2 flex items-start justify-between gap-2">
              <h3 className="font-display text-lg font-bold text-[var(--text)]">{d.title || d.category}</h3>
              <BookmarkButton kind="dua" refKey={d.id} title={d.title || d.category} snippet={d.english.slice(0, 120)} />
            </div>
            <p dir="rtl" lang="ar" className="font-arabic text-2xl leading-loose text-[var(--text)]">{d.arabic}</p>
            {prefs.showUrdu && d.urdu && (
              <p dir="rtl" lang="ur" className="mt-3 leading-relaxed text-[var(--text)]">{d.urdu}</p>
            )}
            {prefs.showEnglish && d.english && (
              <p className="mt-3 leading-relaxed text-[var(--dim)]">{d.english}</p>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--dim)]">
              <span>📖 {d.reference}</span>
              {d.repeat > 1 && <span>Repeat × {d.repeat}</span>}
              {d.source === "admin" && <span>Added by admin</span>}
            </div>
          </article>
        ))}
      </div>
      <p className="text-center text-xs text-[var(--dim)]">
        Built-in duas are from Hisnul Muslim (Fortress of the Muslim) with their published references.
      </p>
    </div>
  );
}
