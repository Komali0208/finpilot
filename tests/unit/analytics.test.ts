import { describe, expect, it } from "vitest";
import {
  averageDailySpending,
  balanceHistory,
  categoryBreakdown,
  change,
  compareCategories,
  median,
  monthlySeries,
  pointChange,
  previousPeriod,
  savingsRate,
  signedAmount,
  spendingSpikes,
  summarize,
  type CategoryInfo,
  type Txn,
} from "@/lib/analytics/core";
import { buildInsights } from "@/lib/analytics/insights";

const A = "acc-a";
const B = "acc-b";
const FOOD = "cat-food";
const RENT = "cat-rent";
const SALARY = "cat-salary";
const categories: CategoryInfo[] = [
  { id: FOOD, name: "Food", color: "#00B894", kind: "EXPENSE" },
  { id: RENT, name: "Rent", color: "#257DE0", kind: "EXPENSE" },
  { id: SALARY, name: "Salary", color: "#05704F", kind: "INCOME" },
];

const t = (date: string, type: Txn["type"], rupees: number, categoryId: string | null = null, accountId = A): Txn => ({
  date,
  type,
  amount: rupees * 100,
  accountId,
  categoryId,
});

const sample: Txn[] = [
  t("2026-01-01", "INCOME", 50_000, SALARY),
  t("2026-01-03", "EXPENSE", 15_000, RENT),
  t("2026-01-10", "EXPENSE", 4_000, FOOD),
  t("2026-01-12", "REFUND", 1_000, FOOD),
  t("2026-01-15", "TRANSFER_OUT", 10_000, null, A),
  t("2026-01-15", "TRANSFER_IN", 10_000, null, B),
];

describe("summarize", () => {
  it("nets refunds against expenditure and ignores transfers", () => {
    const s = summarize(sample);
    expect(s.income).toBe(5_000_000);
    expect(s.grossExpenditure).toBe(1_900_000);
    expect(s.refunds).toBe(100_000);
    expect(s.netExpenditure).toBe(1_800_000);
    expect(s.netCashFlow).toBe(3_200_000);
    expect(s.savingsRate).toBeCloseTo(64, 10);
    expect(s.transactionCount).toBe(4);
    expect(s.transferVolume).toBe(1_000_000);
  });

  it("leaves savings rate undefined when there is no income", () => {
    const s = summarize([t("2026-01-03", "EXPENSE", 500, FOOD)]);
    expect(s.savingsRate).toBeNull();
    expect(s.netCashFlow).toBe(-50_000);
    expect(savingsRate(0, 0)).toBeNull();
  });

  it("handles an empty dataset", () => {
    const s = summarize([]);
    expect(s).toMatchObject({ income: 0, netExpenditure: 0, netCashFlow: 0, savingsRate: null, transactionCount: 0 });
  });

  it("gives each type the right sign for balances", () => {
    expect(signedAmount({ type: "INCOME", amount: 5 })).toBe(5);
    expect(signedAmount({ type: "REFUND", amount: 5 })).toBe(5);
    expect(signedAmount({ type: "TRANSFER_IN", amount: 5 })).toBe(5);
    expect(signedAmount({ type: "EXPENSE", amount: 5 })).toBe(-5);
    expect(signedAmount({ type: "TRANSFER_OUT", amount: 5 })).toBe(-5);
  });
});

describe("change", () => {
  it("computes percentage change", () => {
    expect(change(120, 100)).toEqual({ percent: 20, absolute: 20, direction: "up" });
    expect(change(80, 100).percent).toBeCloseTo(-20);
  });

  it("returns null (not Infinity) when the previous value is zero", () => {
    expect(change(500, 0)).toEqual({ percent: null, absolute: 500, direction: "up" });
    expect(change(0, 0)).toEqual({ percent: 0, absolute: 0, direction: "flat" });
  });

  it("uses the magnitude of a negative base so the sign stays meaningful", () => {
    // From −1000 to −500 is an improvement of 50%.
    expect(change(-500, -1000).percent).toBe(50);
  });

  it("compares rates in percentage points", () => {
    expect(pointChange(40, 35)).toBe(5);
    expect(pointChange(null, 35)).toBeNull();
  });
});

describe("monthlySeries", () => {
  it("buckets by month, includes empty months and computes month-over-month change", () => {
    const series = monthlySeries(
      [...sample, t("2026-03-02", "EXPENSE", 2_000, FOOD)],
      "2026-01-01",
      "2026-03-31",
    );
    expect(series.map((m) => m.month)).toEqual(["2026-01", "2026-02", "2026-03"]);
    expect(series[0].expenditure).toBe(1_800_000);
    expect(series[1]).toMatchObject({ income: 0, expenditure: 0, savingsRate: null });
    expect(series[1].expenditureChange?.absolute).toBe(-1_800_000);
    expect(series[2].expenditureChange?.percent).toBeNull(); // previous month was zero
    expect(series[0].expenditureChange).toBeNull();
  });
});

describe("categoryBreakdown", () => {
  it("nets refunds per category and computes shares of net expenditure", () => {
    const rows = categoryBreakdown(sample, categories);
    expect(rows.map((r) => r.name)).toEqual(["Rent", "Food"]);
    const food = rows.find((r) => r.name === "Food")!;
    expect(food.amount).toBe(300_000);
    expect(food.share).toBeCloseTo((3_000 / 18_000) * 100);
    expect(rows.reduce((s, r) => s + (r.share ?? 0), 0)).toBeCloseTo(100);
  });

  it("reports no share when total spend is not positive", () => {
    const rows = categoryBreakdown([t("2026-01-02", "REFUND", 100, FOOD)], categories);
    expect(rows[0].amount).toBe(-10_000);
    expect(rows[0].share).toBeNull();
  });

  it("compares categories across periods, including ones that disappeared", () => {
    const cur = categoryBreakdown([t("2026-02-01", "EXPENSE", 100, FOOD)], categories);
    const prev = categoryBreakdown([t("2026-01-01", "EXPENSE", 50, FOOD), t("2026-01-01", "EXPENSE", 900, RENT)], categories);
    const cmp = compareCategories(cur, prev);
    expect(cmp.find((c) => c.name === "Food")!.change.percent).toBe(100);
    expect(cmp.find((c) => c.name === "Rent")!.current).toBe(0);
  });
});

describe("balances and averages", () => {
  it("rolls month-end balances forward from the starting balance", () => {
    const history = balanceHistory(
      [
        { id: A, name: "A", color: "#000000", openingBalance: 0 },
        { id: B, name: "B", color: "#000000", openingBalance: 0 },
      ],
      { [A]: 1_000_000, [B]: 0 },
      sample,
      "2026-01-01",
      "2026-02-28",
    );
    // A: 10,000 + 50,000 − 15,000 − 4,000 + 1,000 − 10,000 = 32,000; B: +10,000
    expect(history[0].balances[A]).toBe(3_200_000);
    expect(history[0].balances[B]).toBe(1_000_000);
    expect(history[0].total).toBe(4_200_000);
    expect(history[1].total).toBe(4_200_000); // no activity in February
  });

  it("divides net expenditure by calendar days in the period", () => {
    expect(averageDailySpending(3_100_000, "2026-01-01", "2026-01-31")).toBe(100_000);
    expect(averageDailySpending(0, "2026-01-01", "2026-01-31")).toBe(0);
  });
});

describe("previousPeriod", () => {
  it("shifts month-based ranges back by whole months", () => {
    expect(previousPeriod({ from: "2026-07-01", to: "2026-12-15" }, 6)).toEqual({ from: "2026-01-01", to: "2026-06-15" });
  });

  it("uses an equal-length window for custom ranges", () => {
    expect(previousPeriod({ from: "2026-03-11", to: "2026-03-20" }, null)).toEqual({ from: "2026-03-01", to: "2026-03-10" });
  });
});

describe("spendingSpikes", () => {
  it("flags a month far above a regular category's median", () => {
    const txns = [
      t("2026-01-05", "EXPENSE", 3_000, FOOD),
      t("2026-02-05", "EXPENSE", 3_200, FOOD),
      t("2026-03-05", "EXPENSE", 2_900, FOOD),
      t("2026-04-05", "EXPENSE", 9_500, FOOD),
    ];
    const spikes = spendingSpikes(txns, categories, "2026-01-01", "2026-04-30");
    expect(spikes).toHaveLength(1);
    expect(spikes[0]).toMatchObject({ name: "Food", month: "2026-04", amount: 950_000, baseline: 300_000 });
  });

  it("ignores irregular categories with no baseline and short periods", () => {
    const txns = [t("2026-04-05", "EXPENSE", 9_500, RENT)];
    expect(spendingSpikes(txns, categories, "2026-01-01", "2026-04-30")).toEqual([]);
    expect(spendingSpikes(txns, categories, "2026-03-01", "2026-04-30")).toEqual([]);
  });

  it("computes medians", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(3); // rounds 2.5 up
    expect(median([])).toBe(0);
  });
});

describe("insights", () => {
  it("returns nothing for an empty period", () => {
    const empty = summarize([]);
    expect(
      buildInsights({ current: empty, previous: empty, categories: [], comparisons: [], spikes: [], transactions: [], averageDaily: 0, previousAverageDaily: 0, hasPreviousData: false }),
    ).toEqual([]);
  });

  it("derives every statement from the data", () => {
    const cur = summarize(sample);
    const breakdown = categoryBreakdown(sample, categories);
    const insights = buildInsights({
      current: cur,
      previous: summarize([]),
      categories: breakdown,
      comparisons: [],
      spikes: [],
      transactions: sample,
      averageDaily: 0,
      previousAverageDaily: 0,
      hasPreviousData: false,
    });
    const ids = insights.map((i) => i.id);
    expect(ids).toContain("savings-rate");
    expect(ids).toContain("top-category");
    expect(ids).toContain("refunds");
    expect(insights.find((i) => i.id === "savings-rate")!.title).toBe("You kept 64.0% of your income");
    expect(insights.find((i) => i.id === "top-category")!.title).toBe("Rent is your largest expense");
  });

  it("explains a period with spending but no income", () => {
    const current = summarize([t("2026-01-03", "EXPENSE", 500, FOOD)]);
    const insights = buildInsights({
      current,
      previous: summarize([]),
      categories: categoryBreakdown([t("2026-01-03", "EXPENSE", 500, FOOD)], categories),
      comparisons: [],
      spikes: [],
      transactions: [],
      averageDaily: 0,
      previousAverageDaily: 0,
      hasPreviousData: false,
    });
    expect(insights[0].id).toBe("no-income");
  });
});
