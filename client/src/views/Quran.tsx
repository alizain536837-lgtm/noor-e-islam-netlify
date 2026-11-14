import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api";
import {
BookmarkButton, Card, ErrorState, GhostButton, Loading, useApp,
} from "../shared";
import { cachedLoad, loadJuz, loadSurah, searchLocalQuran } from "../offline";

export function QuranView() {
  const { nav } = useApp();
  const [openSurah, setOpenSurah] = useState<number | null>(nav.surah ?? null);
  const [openJuz, setOpenJuz] = useState<number | null>(nav.juz ?? null);
  const [mode, setMode] = useState<"surah" | "juz" | "search">("surah");

  useEffect(() => {
    if (nav.surah) { setOpenSurah(nav.surah); setOpenJuz(null); setMode("surah"); }
  }, [nav.surah]);

  if (openSurah != null) {
    return <SurahReader number={openSurah} onBack={() => setOpenSurah(null)} />;
  }
  if (openJuz != null) {
    return <JuzReader juz={openJuz} onBack={() => setOpenJuz(null)} />;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Quran navigation">
        <GhostButton active={mode === "surah"} onClick={() => setMode("surah")}>Surahs</GhostButton>
        <GhostButton active={mode === "juz"} onClick={() => setMode("juz")}>Juz</GhostButton>
        <GhostButton active={mode === "search"} onClick={() => setMode("search")}>Search Ayahs</GhostButton>
      </div>
      {mode === "surah" && <SurahList onOpen={setOpenSurah} />}
      {mode === "juz" && (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {Array.from({ length: 30 }, (_, i) => i + 1).map((j) => (
            <button
              key={j}
              type="button"
              onClick={() => setOpenJuz(j)}
              className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-2 py-4 text-center hover:border-[var(--accent)]"
            >
              <span className="block font-display text-lg font-bold text-[var(--text)]">Juz {j}</span>
              <span className="font-arabic text-lg text-[var(--accent-bright)]">{j.toLocaleString("ar-EG")}</span>
            </button>
          ))}
        </div>
      )}
      {mode === "search" && <QuranSearch onOpen={setOpenSurah} />}
      <p className="text-center text-xs text-[var(--dim)]">
        Everything saves itself on this device automatically in the background while you are online — all
        Surahs and Juz, the duas and the Hadith collections — so once saved, they open without internet,
        and there is nothing for you to download.
      </p>
    </div>
  );
}

function SurahList({ onOpen }: { onOpen: (n: number) => void }) {
  const [q, setQ] = useState("");
  const list = useQuery({ queryKey: ["surah-list"], queryFn: () => cachedLoad("surah-list", () => api.getSurahList({})) });
  const filtered = useMemo(() => {
    const all = list.data?.surahs ?? [];
    const needle = q.trim().toLowerCase();
    if (!needle) return all;
    return all.filter(
      (s) =>
        s.englishName.toLowerCase().includes(needle) ||
        s.translation.toLowerCase().includes(needle) ||
        String(s.number) === needle,
    );
  }, [list.data, q]);

  if (list.isPending) return <Loading />;
  if (list.error) return <ErrorState onRetry={() => list.refetch()} />;
  return (
    <div>
      <label className="sr-only" htmlFor="surah-search">Search Surahs</label>
      <input
        id="surah-search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search Surah by name or number…"
        className="mb-3 w-full rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-[var(--text)]"
      />
      <ul className="divide-y divide-[var(--border)] rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
        {filtered.map((s) => (
          <li key={s.number}>
            <button
              type="button"
              onClick={() => onOpen(s.number)}
              className="flex w-full items-center gap-3 px-4 py-3 text-start hover:bg-[var(--surface-2)]"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--accent)] text-sm font-bold text-[var(--accent-bright)]">
                {s.number}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-[var(--text)]">{s.englishName}</span>
                <span className="block text-xs text-[var(--dim)]">
                  {s.translation} · {s.ayahs} ayahs · {s.revelation}
                </span>
              </span>
              <span className="font-arabic text-xl text-[var(--text)]">{s.arabicName.replace(/^سُورَةُ\s*/, "")}</span>
            </button>
          </li>
        ))}
        {filtered.length === 0 && <li className="px-4 py-6 text-center text-sm text-[var(--dim)]">No Surah matches “{q}”.</li>}
      </ul>
    </div>
  );
}

function QuranSearch({ onOpen }: { onOpen: (n: number) => void }) {
  const [keyword, setKeyword] = useState("");
  const [submitted, setSubmitted] = useState("");
  const search = useQuery({
    queryKey: ["quran-search", submitted],
    queryFn: async () => {
      try {
        return await api.searchQuran({ keyword: submitted });
      } catch (err) {
        // Offline: search the Asad translation of the Surahs saved on this
        // device instead of failing.
        const local = await searchLocalQuran(submitted);
        if (local) return local;
        throw err;
      }
    },
    enabled: submitted.length >= 2,
  });
  return (
    <div>
      <form
        onSubmit={(e) => { e.preventDefault(); setSubmitted(keyword.trim()); }}
        className="mb-3 flex gap-2"
      >
        <label className="sr-only" htmlFor="ayah-search">Search the English translation</label>
        <input
          id="ayah-search"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="e.g. mercy, patience, paradise"
          className="min-w-0 flex-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-[var(--text)]"
        />
        <button type="submit" className="rounded-full bg-[var(--accent)] px-5 py-2 font-semibold text-[var(--accent-ink)]">
          Search
        </button>
      </form>
      {submitted.length >= 2 && search.isPending && <Loading />}
      {search.error && <ErrorState onRetry={() => search.refetch()} />}
      {search.data && (
        <div className="space-y-2">
          <p className="text-sm text-[var(--dim)]">{search.data.count} matches in the Asad translation</p>
          {search.data.matches.map((m, i) => (
            <button
              key={`${m.surah}-${m.ayah}-${i}`}
              type="button"
              onClick={() => onOpen(m.surah)}
              className="block w-full rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-start"
            >
              <span className="text-sm font-medium text-[var(--accent-bright)]">{m.surahName} {m.surah}:{m.ayah}</span>
              <span className="mt-1 line-clamp-3 block text-sm text-[var(--text)]">{m.text}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function SurahReader({ number, onBack }: { number: number; onBack: () => void }) {
  const { prefs, savePrefs } = useApp();
  const queryClient = useQueryClient();
  const surah = useQuery({ queryKey: ["surah", number], queryFn: () => loadSurah(number) });
  const [markedAyah, setMarkedAyah] = useState<number | null>(null);
  const saveProgress = useMutation({
    mutationFn: (args: { surah: number; ayah: number }) => api.saveProgress(args),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["progress"] }),
  });

  if (surah.isPending) return <Loading />;
  if (surah.error || !surah.data) return <ErrorState onRetry={() => surah.refetch()} />;
  const data = surah.data;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button type="button" onClick={onBack} aria-label="Back to Surah list" className="rounded-full border border-[var(--border)] px-3 py-2 text-[var(--text)]">
          ←
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-xl font-bold text-[var(--text)]">{number}. {data.englishName}</h2>
          <p className="text-xs text-[var(--dim)]">{data.translation} · {data.ayahs.length} ayahs · {data.revelation}</p>
        </div>
        <span className="font-arabic text-2xl text-[var(--accent-bright)]">{data.arabicName.replace(/^سُورَةُ\s*/, "")}</span>
      </div>

      {/* Reader controls — display only. Tap an ayah number to save your
          reading position there. */}
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-[var(--text)]">
            Arabic size
            <input
              type="range" min={20} max={44} step={2} value={prefs.arabicFontSize}
              aria-label="Arabic font size"
              onChange={(e) => savePrefs({ ...prefs, arabicFontSize: Number(e.target.value) })}
            />
          </label>
          <label className="flex items-center gap-2 text-sm text-[var(--text)]">
            <input type="checkbox" checked={prefs.showUrdu} onChange={(e) => savePrefs({ ...prefs, showUrdu: e.target.checked })} />
            Urdu
          </label>
          <label className="flex items-center gap-2 text-sm text-[var(--text)]">
            <input type="checkbox" checked={prefs.showEnglish} onChange={(e) => savePrefs({ ...prefs, showEnglish: e.target.checked })} />
            English
          </label>
        </div>
        <p className="text-xs text-[var(--dim)]">
          This Surah is saved on this device and opens without internet. Tap an ayah number to save your
          reading position{markedAyah != null ? ` — position saved at ayah ${markedAyah}.` : "."}
        </p>
      </Card>

      <ol className="space-y-3">
        {data.ayahs.map((a) => (
          <li
            key={a.numberInSurah}
            className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4"
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <button
                type="button"
                aria-label={`Save reading position at ayah ${a.numberInSurah}`}
                title="Save reading position here"
                onClick={() => {
                  saveProgress.mutate({ surah: number, ayah: a.numberInSurah });
                  setMarkedAyah(a.numberInSurah);
                }}
                className={`flex h-8 w-8 items-center justify-center rounded-full border text-xs font-bold ${
                  markedAyah === a.numberInSurah
                    ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]"
                    : "border-[var(--accent)] text-[var(--accent-bright)]"
                }`}
              >
                {a.numberInSurah}
              </button>
              <BookmarkButton
                kind="ayah"
                refKey={`${number}:${a.numberInSurah}`}
                title={`${data.englishName} ${number}:${a.numberInSurah}`}
                snippet={a.english.slice(0, 120)}
              />
            </div>
            <p
              dir="rtl" lang="ar"
              className="font-arabic leading-loose text-[var(--text)]"
              style={{ fontSize: `${prefs.arabicFontSize}px`, lineHeight: 2 }}
            >
              {a.arabic}
            </p>
            {prefs.showEnglish && <p className="mt-3 text-[var(--text)]">{a.english}</p>}
            {prefs.showUrdu && (
              <p dir="rtl" lang="ur" className="mt-2 leading-relaxed text-[var(--dim)]">{a.urdu}</p>
            )}
            <p className="mt-2 text-xs text-[var(--dim)]">Juz {a.juz}</p>
          </li>
        ))}
      </ol>
      <p className="text-center text-xs text-[var(--dim)]">
        Arabic text: AlQuran Cloud, quran-uthmani edition — reproduced verbatim from the verified source. Translations: Muhammad Asad (English), Fateh Muhammad Jalandhry (Urdu).
      </p>
    </div>
  );
}

function JuzReader({ juz, onBack }: { juz: number; onBack: () => void }) {
  const { prefs } = useApp();
  const data = useQuery({ queryKey: ["juz", juz], queryFn: () => loadJuz(juz) });
  if (data.isPending) return <Loading />;
  if (data.error || !data.data) return <ErrorState onRetry={() => data.refetch()} />;
  let lastSurah = 0;
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <button type="button" onClick={onBack} aria-label="Back to Juz list" className="rounded-full border border-[var(--border)] px-3 py-2 text-[var(--text)]">←</button>
        <h2 className="font-display text-xl font-bold text-[var(--text)]">Juz {juz}</h2>
        <span className="text-sm text-[var(--dim)]">{data.data.ayahs.length} ayahs</span>
      </div>
      <ol className="space-y-3">
        {data.data.ayahs.map((a) => {
          const header = a.surahNumber !== lastSurah;
          lastSurah = a.surahNumber;
          return (
            <li key={a.globalNumber}>
              {header && (
                <p className="mb-2 mt-4 font-display text-lg font-bold text-[var(--accent-bright)]">
                  {a.surahNumber}. {a.surahEnglishName}
                </p>
              )}
              <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
                <p dir="rtl" lang="ar" className="font-arabic text-[var(--text)]" style={{ fontSize: `${prefs.arabicFontSize}px`, lineHeight: 2 }}>
                  {a.arabic} <span className="text-[var(--accent-bright)]">۝{a.numberInSurah}</span>
                </p>
                {prefs.showEnglish && <p className="mt-2 text-sm text-[var(--dim)]">{a.english}</p>}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
