import { describe, expect, it } from "vitest";
import { generateDemoData, MONTHLY_RANGES, type AccountKey } from "@/lib/demo/generator";

const ANCHOR = "2026-12-15";
const data = generateDemoData({ anchor: ANCHOR });

describe("demo dataset", () => {
  it("is reproducible for the same seed and anchor date", () => {
    expect(generateDemoData({ anchor: ANCHOR })).toEqual(data);
    expect(generateDemoData({ anchor: ANCHOR, seed: 1 })).not.toEqual(data);
  });

  it("covers the most recent 12 months", () => {
    expect(data.range).toEqual({ from: "2026-01-01", to: ANCHOR });
    const dates = data.transactions.map((t) => t.date).sort();
    expect(dates[0] >= data.range.from).toBe(true);
    expect(dates[dates.length - 1] <= ANCHOR).toBe(true);
  });

  it("has 500–800 transactions including every required pattern", () => {
    expect(data.transactions.length).toBeGreaterThanOrEqual(500);
    expect(data.transactions.length).toBeLessThanOrEqual(800);
    const has = (re: RegExp) => data.transactions.some((t) => re.test(t.description));
    expect(data.transactions.filter((t) => t.category === "Salary" && t.amountPaise === 68_500_00)).toHaveLength(12);
    expect(data.transactions.some((t) => t.category === "Freelance")).toBe(true);
    expect(data.transactions.filter((t) => t.type === "REFUND").length).toBeGreaterThanOrEqual(3);
    expect(data.transactions.some((t) => t.category === "Travel")).toBe(true);
    expect(data.transactions.some((t) => t.category === "Health" && t.amountPaise > 5_000_00)).toBe(true);
    expect(data.transactions.some((t) => t.category === "Gifts & festivals" && /Diwali/.test(t.description))).toBe(true);
    expect(data.transfers.some((t) => t.description === "Monthly savings transfer")).toBe(true);
    for (const merchant of [/Swiggy/, /Zomato/, /Amazon/, /BigBasket/, /Uber/, /Bengaluru Metro/, /Airtel/]) {
      expect(has(merchant), String(merchant)).toBe(true);
    }
  });

  it("keeps regular categories within the brief's monthly ranges in full, ordinary months", () => {
    const totals = new Map<string, number>();
    for (const t of data.transactions) {
      if (t.type === "INCOME") continue;
      const key = `${t.date.slice(0, 7)}|${t.category}`;
      totals.set(key, (totals.get(key) ?? 0) + (t.type === "REFUND" ? -t.amountPaise : t.amountPaise));
    }
    const fullMonths = [...new Set(data.transactions.map((t) => t.date.slice(0, 7)))].filter((m) => m !== ANCHOR.slice(0, 7));
    for (const month of fullMonths) {
      for (const [category, [lo, hi]] of Object.entries(MONTHLY_RANGES)) {
        // Shopping is deliberately high in festive / big-purchase months and lowered by refunds.
        if (category === "Shopping") continue;
        const total = (totals.get(`${month}|${category}`) ?? 0) / 100;
        expect(total, `${category} in ${month}`).toBeGreaterThanOrEqual(lo);
        expect(total, `${category} in ${month}`).toBeLessThanOrEqual(hi);
      }
    }
  });

  it("reconciles: opening balance plus every movement equals the closing balance, never below zero", () => {
    const balance: Record<AccountKey, number> = { salary: 0, savings: 0, cash: 0 };
    for (const a of data.accounts) balance[a.key] = a.openingBalancePaise;
    type Move = { date: string; account: AccountKey; delta: number; order: number };
    const moves: Move[] = [];
    for (const t of data.transactions) {
      moves.push({ date: t.date, account: t.account, delta: t.type === "EXPENSE" ? -t.amountPaise : t.amountPaise, order: t.type === "EXPENSE" ? 1 : 0 });
    }
    for (const t of data.transfers) {
      moves.push({ date: t.date, account: t.from, delta: -t.amountPaise, order: 0 });
      moves.push({ date: t.date, account: t.to, delta: t.amountPaise, order: 0 });
    }
    moves.sort((a, b) => (a.date === b.date ? a.order - b.order : a.date < b.date ? -1 : 1));
    for (const m of moves) {
      balance[m.account] += m.delta;
    }
    expect(balance).toEqual(data.closingBalancesPaise);
    // End-of-day balances never go negative.
    const eod: Record<AccountKey, number> = { salary: 0, savings: 0, cash: 0 };
    for (const a of data.accounts) eod[a.key] = a.openingBalancePaise;
    const byDate = new Map<string, Move[]>();
    for (const m of moves) byDate.set(m.date, [...(byDate.get(m.date) ?? []), m]);
    for (const [, list] of [...byDate].sort()) {
      for (const m of list) eod[m.account] += m.delta;
      for (const v of Object.values(eod)) expect(v).toBeGreaterThanOrEqual(0);
    }
  });

  it("uses only positive amounts and marks the employer and banks as fictional", () => {
    expect(data.transactions.every((t) => t.amountPaise > 0)).toBe(true);
    expect(data.transfers.every((t) => t.amountPaise > 0 && t.from !== t.to)).toBe(true);
    expect(data.accounts.filter((a) => a.type !== "CASH").every((a) => a.institution.includes("fictional"))).toBe(true);
    expect(data.transactions.filter((t) => t.category === "Salary").every((t) => t.description.includes("fictional"))).toBe(true);
  });
});
