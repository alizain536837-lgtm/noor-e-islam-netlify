import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import { cachedLoad, loadHadithSection, loadHadithSections } from "../offline";
import { BookmarkButton, ErrorState, GhostButton, Loading, SectionTitle, useApp } from "../shared";

export function HadithView() {
  const { nav, prefs } = useApp();
  const constants = useQuery({ queryKey: ["constants"], queryFn: () => cachedLoad("constants", () => api.getConstants({})) });
  const collections = constants.data?.hadithCollections ?? [];
  const [collection, setCollection] = useState<string>(nav.hadithCollection ?? "bukhari");
  const [section, setSection] = useState<number>(1);
  const [lang, setLang] = useState<"en" | "ur">("en");

  useEffect(() => {
    if (nav.hadithCollection) { setCollection(nav.hadithCollection); setSection(1); }
  }, [nav.hadithCollection]);

  const sections = useQuery({
    queryKey: ["hadith-sections", collection],
    queryFn: () => loadHadithSections(collection),
  });
  const hadiths = useQuery({
    queryKey: ["hadith", collection, section, lang],
    queryFn: () => loadHadithSection(collection, section, lang),
    enabled: sections.isSuccess,
  });

  const hasUrdu = sections.data?.hasUrdu ?? false;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {collections.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={collection === c.id}
            onClick={() => { setCollection(c.id); setSection(1); }}
            className={`rounded-[var(--radius)] border px-3 py-3 text-start ${
              collection === c.id
                ? "border-[var(--accent)] bg-[var(--surface-2)]"
                : "border-[var(--border)] bg-[var(--surface)]"
            }`}
          >
            <span className="block font-medium text-[var(--text)]">{c.name}</span>
            <span className="font-arabic text-lg text-[var(--accent-bright)]">{c.arabic}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <label htmlFor="hadith-section" className="mb-1 block text-sm text-[var(--dim)]">
            Book / Section {sections.data ? `of ${sections.data.collectionName}` : ""}
          </label>
          <select
            id="hadith-section"
            value={section}
            onChange={(e) => setSection(Number(e.target.value))}
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[var(--text)]"
          >
            {(sections.data?.sections ?? []).map((s) => (
              <option key={s.number} value={s.number}>
                {s.number}. {s.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex gap-2" role="group" aria-label="Hadith language">
          <GhostButton active={lang === "en"} onClick={() => setLang("en")}>English</GhostButton>
          <GhostButton
            active={lang === "ur"}
            onClick={() => hasUrdu && setLang("ur")}
            ariaLabel={hasUrdu ? "Urdu translation" : "Urdu translation not available for this collection"}
            className={hasUrdu ? "" : "opacity-40"}
          >
            اردو{hasUrdu ? "" : " (n/a)"}
          </GhostButton>
        </div>
      </div>
      {lang === "ur" && !hasUrdu && (
        <p className="text-sm text-[var(--dim)]">No Urdu edition is published for this collection in the source; English and Arabic are shown.</p>
      )}

      {sections.isPending || hadiths.isPending ? <Loading /> : null}
      {(sections.error || hadiths.error) && (
        <ErrorState onRetry={() => { void sections.refetch(); void hadiths.refetch(); }} />
      )}

      {hadiths.data && (
        <div className="space-y-3">
          <SectionTitle>{hadiths.data.sectionName || hadiths.data.collectionName}</SectionTitle>
          {hadiths.data.hadiths.map((h) => (
            <article key={h.hadithNumber} className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="rounded-full bg-[var(--surface-2)] px-3 py-1 text-xs font-semibold text-[var(--accent-bright)]">
                  Hadith {h.hadithNumber}
                </span>
                <BookmarkButton
                  kind="hadith"
                  refKey={`${collection}:${h.book}:${h.hadithNumber}`}
                  title={h.reference}
                  snippet={h.text.slice(0, 120)}
                />
              </div>
              {h.arabicText && prefs.showEnglish && (
                <p dir="rtl" lang="ar" className="font-arabic text-xl leading-loose text-[var(--text)]">{h.arabicText}</p>
              )}
              <p className={`leading-relaxed text-[var(--text)] ${lang === "ur" ? "text-right" : ""}`} dir={lang === "ur" ? "rtl" : "ltr"} lang={lang === "ur" ? "ur" : "en"}>
                {h.text}
              </p>
              <p className="mt-3 text-xs text-[var(--dim)]">Reference: {h.reference}</p>
            </article>
          ))}
          {hadiths.data.hadiths.length === 0 && (
            <p className="text-center text-sm text-[var(--dim)]">No hadiths returned for this section.</p>
          )}
        </div>
      )}
      <AdminHadithEntries />
      <p className="text-center text-xs text-[var(--dim)]">
        Texts stream verbatim from the published hadith-api editions (sunnah.com-based). The six collections are
        the Kutub al-Sittah; each entry shows its book and hadith number as its reference.
      </p>
    </div>
  );
}

function AdminHadithEntries() {
  const { prefs } = useApp();
  const entries = useQuery({ queryKey: ["custom-hadith"], queryFn: () => api.listCustomHadith({}) });
  const list = entries.data?.entries ?? [];
  if (list.length === 0) return null;
  return (
    <div className="space-y-3">
      <SectionTitle>Added by admin</SectionTitle>
      <p className="-mt-2 text-xs text-[var(--dim)]">
        Extra entries the admin added from their own sourced books, shown with the reference they provided.
        They are separate from the six verified collections above — please verify the reference in the
        printed book.
      </p>
      {list.map((h) => (
        <article key={h.id} className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="rounded-full bg-[var(--surface-2)] px-3 py-1 text-xs font-semibold text-[var(--accent-bright)]">
              {h.collection}{h.hadithNumber ? ` · ${h.hadithNumber}` : ""}
            </span>
            <BookmarkButton
              kind="hadith"
              refKey={`admin:${h.id}`}
              title={`${h.collection} ${h.hadithNumber} (admin-added)`}
              snippet={(h.english || h.urdu).slice(0, 120)}
            />
          </div>
          {h.book && <p className="mb-1 text-xs text-[var(--dim)]">{h.book}</p>}
          {h.arabic && (
            <p dir="rtl" lang="ar" className="font-arabic text-xl leading-loose text-[var(--text)]">{h.arabic}</p>
          )}
          {h.english && prefs.showEnglish && <p className="leading-relaxed text-[var(--text)]">{h.english}</p>}
          {h.urdu && prefs.showUrdu && (
            <p dir="rtl" lang="ur" className="mt-1 leading-relaxed text-[var(--text)]">{h.urdu}</p>
          )}
          <p className="mt-3 text-xs text-[var(--dim)]">Reference: {h.reference} · Added by admin</p>
        </article>
      ))}
    </div>
  );
}
