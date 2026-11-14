import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api";
import { cachedLoad, pendingTasbeehCount, queueTasbeeh } from "../offline";
import { Card, GhostButton, Loading, SectionTitle, useApp } from "../shared";

const TARGETS = [33, 100, 500, 1000];

export function TasbeehView() {
  const { prefs } = useApp();
  const queryClient = useQueryClient();
  const constants = useQuery({ queryKey: ["constants"], queryFn: () => cachedLoad("constants", () => api.getConstants({})) });
  const state = useQuery({ queryKey: ["tasbeeh"], queryFn: () => cachedLoad("tasbeeh", () => api.getTasbeeh({})) });
  const [dhikr, setDhikr] = useState<string>("");
  const [customName, setCustomName] = useState("");
  const [count, setCount] = useState(0);
  const [cycles, setCycles] = useState(0);
  const [target, setTarget] = useState(100);
  const [savedMsg, setSavedMsg] = useState("");

  const presets = constants.data?.tasbeehPresets ?? [];
  const activeDhikr = dhikr || presets[0]?.transliteration || "SubhanAllah";
  const activePreset = presets.find((p) => p.transliteration === activeDhikr);

  const [pendingSync, setPendingSync] = useState(() => pendingTasbeehCount());
  const add = useMutation({
    // Offline: counts are queued on this device and synced automatically
    // when the connection returns (App flushes the queue on reconnect).
    mutationFn: async (args: { dhikr: string; add: number; target: number }) => {
      try {
        return await api.addTasbeeh(args);
      } catch {
        queueTasbeeh(args);
        setPendingSync(pendingTasbeehCount());
        return { ok: true as const };
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["tasbeeh"] }),
  });

  const todayCount = useMemo(() => {
    const row = state.data?.today.find((r) => r.dhikr === activeDhikr);
    return row?.count ?? 0;
  }, [state.data, activeDhikr]);

  const tap = () => {
    if (prefs.tasbeehVibrate && "vibrate" in navigator) {
      try { navigator.vibrate(15); } catch { /* not supported */ }
    }
    const next = count + 1;
    if (next >= target) {
      // Cycle complete — persist it.
      add.mutate({ dhikr: activeDhikr, add: target, target });
      setCycles((c) => c + 1);
      setCount(0);
      setSavedMsg(`Cycle of ${target} saved. Total today for this dhikr updates above.`);
      if (prefs.tasbeehVibrate && "vibrate" in navigator) {
        try { navigator.vibrate([60, 40, 60]); } catch { /* ignore */ }
      }
    } else {
      setCount(next);
    }
  };

  const reset = () => { setCount(0); setCycles(0); setSavedMsg(""); };

  const savePartial = () => {
    if (count > 0) {
      add.mutate({ dhikr: activeDhikr, add: count, target });
      setSavedMsg(`${count} counts saved to today's history.`);
      setCount(0);
    }
  };

  const pct = Math.min(100, Math.round((count / target) * 100));

  return (
    <div className="space-y-4">
      <Card>
        <SectionTitle>Digital Tasbeeh</SectionTitle>
        <div className="flex flex-wrap gap-2">
          {presets.map((p) => (
            <GhostButton
              key={p.transliteration}
              active={activeDhikr === p.transliteration}
              onClick={() => { setDhikr(p.transliteration); setCount(0); setCycles(0); }}
            >
              {p.transliteration.split(" (")[0]}
            </GhostButton>
          ))}
        </div>
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (customName.trim()) { setDhikr(customName.trim()); setCount(0); setCycles(0); }
          }}
        >
          <label className="sr-only" htmlFor="custom-dhikr">Custom tasbeeh name</label>
          <input
            id="custom-dhikr"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            placeholder="Custom tasbeeh (e.g. Ya Hayyu Ya Qayyum)"
            className="min-w-0 flex-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-[var(--text)]"
          />
          <button type="submit" className="rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--accent-ink)]">
            Use
          </button>
        </form>

        <div className="mt-5 text-center">
          <p dir="rtl" lang="ar" className="font-arabic text-3xl leading-relaxed text-[var(--accent-bright)]">
            {activePreset?.arabic ?? activeDhikr}
          </p>
          <p className="text-sm text-[var(--dim)]">{activeDhikr}</p>
          <p className="mt-1 text-sm text-[var(--dim)]">
            Today (saved): {state.isPending ? "…" : todayCount} · Lifetime: {state.data?.lifetimeTotal ?? 0}
            {cycles > 0 && ` · Cycles this session: ${cycles}`}
          </p>
        </div>

        <div className="mt-4 flex justify-center">
          <button
            type="button"
            onClick={tap}
            aria-label={`Count ${activeDhikr}, current count ${count} of ${target}`}
            className="gold-ring relative flex h-52 w-52 items-center justify-center rounded-full shadow-lg transition active:scale-95"
            style={{ ["--pct" as string]: `${pct}%` }}
          >
            <span className="flex h-40 w-40 flex-col items-center justify-center rounded-full bg-[var(--surface)]">
              <span className="text-5xl font-bold tabular-nums text-[var(--text)]">{count}</span>
              <span className="text-sm text-[var(--dim)]">of {target} — tap</span>
            </span>
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <span className="text-sm text-[var(--dim)]">Daily target:</span>
          {TARGETS.map((tg) => (
            <GhostButton key={tg} active={target === tg} onClick={() => { setTarget(tg); setCount(0); }}>
              {tg}
            </GhostButton>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <button type="button" onClick={savePartial} disabled={count === 0} className="rounded-full border border-[var(--border)] px-4 py-2 text-sm text-[var(--text)] disabled:opacity-40">
            Save progress
          </button>
          <button type="button" onClick={reset} className="rounded-full border border-[var(--border)] px-4 py-2 text-sm text-[var(--danger)]">
            Reset counter
          </button>
        </div>
        {savedMsg && <p className="mt-3 text-center text-sm text-[var(--accent-bright)]">{savedMsg}</p>}
        {pendingSync > 0 && (
          <p className="mt-2 text-center text-sm text-[var(--dim)]">
            📴 {pendingSync} saved count(s) are stored on this device and will sync automatically when you are back online.
          </p>
        )}
        <p className="mt-2 text-center text-xs text-[var(--dim)]">
          Vibration: {prefs.tasbeehVibrate ? "on" : "off"} (change in Settings). Completed cycles save automatically.
        </p>
      </Card>

      <Card>
        <SectionTitle>Counting history — last 30 days</SectionTitle>
        {state.isPending && <Loading />}
        {state.data && state.data.history.length === 0 && (
          <p className="text-sm text-[var(--dim)]">No saved counts yet. Complete a cycle or save your progress and it will appear here.</p>
        )}
        {state.data && (
          <ul className="divide-y divide-[var(--border)]">
            {state.data.history.map((h) => (
              <li key={h.day} className="flex items-center justify-between py-2">
                <span className="text-[var(--text)]">{h.day}</span>
                <span className="font-semibold tabular-nums text-[var(--accent-bright)]">{h.total}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
