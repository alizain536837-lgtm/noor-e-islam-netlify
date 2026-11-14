import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import { cachedLoad } from "../offline";
import { Card, SectionTitle } from "../shared";

// Nisab thresholds (classical weights): 87.48 g of gold or 612.36 g of silver.
const GOLD_NISAB_GRAMS = 87.48;
const SILVER_NISAB_GRAMS = 612.36;

function num(v: string): number {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function ZakatView() {
  const [cash, setCash] = useState("");
  const [savings, setSavings] = useState("");
  const [goldGrams, setGoldGrams] = useState("");
  const [silverGrams, setSilverGrams] = useState("");
  const [business, setBusiness] = useState("");
  const [debts, setDebts] = useState("");
  const [goldPrice, setGoldPrice] = useState("");
  const [silverPrice, setSilverPrice] = useState("");
  const [currency, setCurrency] = useState("PKR");

  // The admin can set default per-gram prices (Admin → App settings); they
  // prefill the price fields once, and the user can still change them.
  const pubSettings = useQuery({ queryKey: ["public-settings"], queryFn: () => cachedLoad("public-settings", () => api.getPublicSettings({})) });
  const prefilled = useRef(false);
  useEffect(() => {
    if (prefilled.current || !pubSettings.data) return;
    prefilled.current = true;
    if (pubSettings.data.goldPricePerGram) setGoldPrice(pubSettings.data.goldPricePerGram);
    if (pubSettings.data.silverPricePerGram) setSilverPrice(pubSettings.data.silverPricePerGram);
  }, [pubSettings.data]);

  const calc = useMemo(() => {
    const gp = num(goldPrice);
    const sp = num(silverPrice);
    const goldValue = num(goldGrams) * gp;
    const silverValue = num(silverGrams) * sp;
    const assets = num(cash) + num(savings) + goldValue + silverValue + num(business);
    const net = Math.max(0, assets - num(debts));
    const goldNisab = GOLD_NISAB_GRAMS * gp;
    const silverNisab = SILVER_NISAB_GRAMS * sp;
    // Standard practice: use the lower of the two nisabs when both prices are known.
    const nisab = gp > 0 && sp > 0 ? Math.min(goldNisab, silverNisab) : gp > 0 ? goldNisab : silverNisab;
    const due = nisab > 0 && net >= nisab;
    return { assets, net, goldValue, silverValue, goldNisab, silverNisab, nisab, due, zakat: due ? net * 0.025 : 0 };
  }, [cash, savings, goldGrams, silverGrams, business, debts, goldPrice, silverPrice]);

  const fmt = (n: number) =>
    n.toLocaleString(undefined, { maximumFractionDigits: 2 });

  const field = (
    id: string, label: string, value: string, set: (v: string) => void, suffix?: string,
  ) => (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm text-[var(--dim)]">{label}</label>
      <div className="flex items-center gap-2">
        <input
          id={id}
          inputMode="decimal"
          value={value}
          onChange={(e) => set(e.target.value)}
          placeholder="0"
          className="min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 tabular-nums text-[var(--text)]"
        />
        {suffix && <span className="text-sm text-[var(--dim)]">{suffix}</span>}
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <Card>
        <SectionTitle>Zakat Calculator — 2.5%</SectionTitle>
        <p className="mb-4 text-sm text-[var(--dim)]">
          Enter what you own and what you owe. Gold and silver are valued with the per-gram prices you enter
          (check today's local price — this app does not fetch live metal prices). Zakat is 2.5% of net
          zakatable wealth when it reaches the nisab and a lunar year has passed over it.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="zk-currency" className="mb-1 block text-sm text-[var(--dim)]">Currency label</label>
            <input
              id="zk-currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[var(--text)]"
            />
          </div>
          {field("zk-cash", `Cash in hand & bank (${currency})`, cash, setCash)}
          {field("zk-savings", `Savings / investments (${currency})`, savings, setSavings)}
          {field("zk-business", `Business assets & stock (${currency})`, business, setBusiness)}
          {field("zk-debts", `Debts you owe (deducted) (${currency})`, debts, setDebts)}
          {field("zk-gold-g", "Gold you own (grams)", goldGrams, setGoldGrams, "g")}
          {field("zk-gold-p", `Gold price per gram (${currency})`, goldPrice, setGoldPrice)}
          {field("zk-silver-g", "Silver you own (grams)", silverGrams, setSilverGrams, "g")}
          {field("zk-silver-p", `Silver price per gram (${currency})`, silverPrice, setSilverPrice)}
        </div>
      </Card>

      <Card>
        <SectionTitle>Result</SectionTitle>
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between"><dt className="text-[var(--dim)]">Gold value</dt><dd className="tabular-nums text-[var(--text)]">{fmt(calc.goldValue)} {currency}</dd></div>
          <div className="flex justify-between"><dt className="text-[var(--dim)]">Silver value</dt><dd className="tabular-nums text-[var(--text)]">{fmt(calc.silverValue)} {currency}</dd></div>
          <div className="flex justify-between"><dt className="text-[var(--dim)]">Total assets</dt><dd className="tabular-nums text-[var(--text)]">{fmt(calc.assets)} {currency}</dd></div>
          <div className="flex justify-between"><dt className="text-[var(--dim)]">Net zakatable wealth (after debts)</dt><dd className="tabular-nums font-semibold text-[var(--text)]">{fmt(calc.net)} {currency}</dd></div>
          <div className="flex justify-between">
            <dt className="text-[var(--dim)]">Nisab threshold</dt>
            <dd className="tabular-nums text-[var(--text)]">
              {calc.nisab > 0
                ? `${fmt(calc.nisab)} ${currency} (gold nisab ${fmt(calc.goldNisab)}, silver nisab ${fmt(calc.silverNisab)} — lower applies)`
                : "Enter a gold or silver price to compute the nisab"}
            </dd>
          </div>
        </dl>
        <div className="mt-4 rounded-lg border border-[var(--accent)] bg-[var(--surface-2)] p-4 text-center">
          {calc.nisab === 0 ? (
            <p className="text-[var(--text)]">Add metal prices above to see whether Zakat is due.</p>
          ) : calc.due ? (
            <>
              <p className="text-sm text-[var(--dim)]">Zakat due (2.5% of net wealth)</p>
              <p className="font-display text-4xl font-bold text-[var(--accent-bright)]">{fmt(calc.zakat)} {currency}</p>
            </>
          ) : (
            <p className="text-[var(--text)]">
              Your net wealth ({fmt(calc.net)} {currency}) is below the nisab ({fmt(calc.nisab)} {currency}), so Zakat is not obligatory on these figures.
            </p>
          )}
        </div>
        <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
          Nisab: 87.48 g of gold or 612.36 g of silver. This calculator is a guide for common cases only —
          for personal or complex situations (business stock valuation, pensions, shared assets, debts due
          over time), please consult a qualified scholar.
        </p>
      </Card>
    </div>
  );
}
