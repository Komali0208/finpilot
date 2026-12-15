/**
 * Deterministic, data-derived insights. Every sentence is computed from the
 * user's own transactions; nothing is generated or hardcoded. When the data
 * cannot support a statement (e.g. no income, no prior period) the insight is
 * simply omitted.
 */
import { formatMonthKey, isWeekend } from "@/lib/dates";
import { formatINR, formatPercent, type Paise } from "@/lib/money";
import type { CategoryComparison, CategorySpend, Spike, Summary, Txn } from "./core";

export interface Insight {
  id: string;
  tone: "positive" | "negative" | "neutral";
  title: string;
  detail: string;
}

export interface InsightInput {
  current: Summary;
  previous: Summary;
  categories: CategorySpend[];
  comparisons: CategoryComparison[];
  spikes: Spike[];
  transactions: Txn[];
  averageDaily: Paise;
  previousAverageDaily: Paise;
  hasPreviousData: boolean;
}

export function buildInsights(input: InsightInput): Insight[] {
  const { current, previous } = input;
  const insights: Insight[] = [];
  if (current.transactionCount === 0) return insights;

  // 1. Savings rate.
  if (current.savingsRate !== null) {
    const pp =
      input.hasPreviousData && previous.savingsRate !== null ? current.savingsRate - previous.savingsRate : null;
    insights.push({
      id: "savings-rate",
      tone: current.savingsRate >= 20 ? "positive" : current.savingsRate < 0 ? "negative" : "neutral",
      title: `You kept ${formatPercent(current.savingsRate)} of your income`,
      detail:
        pp === null
          ? `Net cash flow was ${formatINR(current.netCashFlow, { whole: true })} on ${formatINR(current.income, { whole: true })} of income.`
          : `That is ${Math.abs(pp).toFixed(1)} percentage points ${pp >= 0 ? "higher" : "lower"} than the previous period (${formatPercent(previous.savingsRate)}).`,
    });
  } else if (current.netExpenditure > 0) {
    insights.push({
      id: "no-income",
      tone: "negative",
      title: "No income recorded in this period",
      detail: `Spending of ${formatINR(current.netExpenditure, { whole: true })} was funded from existing balances. Savings rate is undefined without income.`,
    });
  }

  // 2. Largest category.
  const top = input.categories[0];
  if (top && top.share !== null && top.amount > 0) {
    insights.push({
      id: "top-category",
      tone: "neutral",
      title: `${top.name} is your largest expense`,
      detail: `${formatINR(top.amount, { whole: true })}, or ${formatPercent(top.share)} of net expenditure across ${top.count} transaction${top.count === 1 ? "" : "s"}.`,
    });
  }

  // 3. Biggest category increase versus the previous period.
  if (input.hasPreviousData) {
    const riser = input.comparisons
      .filter((c) => c.previous > 0 && c.change.absolute >= 1_000_00)
      .sort((a, b) => b.change.absolute - a.change.absolute)[0];
    if (riser) {
      insights.push({
        id: "category-increase",
        tone: "negative",
        title: `${riser.name} spending rose ${formatPercent(riser.change.percent, 0)}`,
        detail: `Up ${formatINR(riser.change.absolute, { whole: true })} on the previous period (${formatINR(riser.previous, { whole: true })} → ${formatINR(riser.current, { whole: true })}).`,
      });
    }
    const faller = input.comparisons
      .filter((c) => c.previous > 0 && c.change.absolute <= -1_000_00)
      .sort((a, b) => a.change.absolute - b.change.absolute)[0];
    if (faller) {
      insights.push({
        id: "category-decrease",
        tone: "positive",
        title: `${faller.name} spending fell ${formatPercent(Math.abs(faller.change.percent ?? 0), 0)}`,
        detail: `Down ${formatINR(-faller.change.absolute, { whole: true })} on the previous period.`,
      });
    }
  }

  // 4. Unusual category-month spikes.
  for (const spike of input.spikes.slice(0, 2)) {
    const ratio = Number.isFinite(spike.ratio) ? `${spike.ratio.toFixed(1)}× ` : "well above ";
    insights.push({
      id: `spike-${spike.categoryId}-${spike.month}`,
      tone: "negative",
      title: `Unusual ${spike.name.toLowerCase()} spending in ${formatMonthKey(spike.month)}`,
      detail: `${formatINR(spike.amount, { whole: true })} was ${ratio}your typical month (median ${formatINR(spike.baseline, { whole: true })}).`,
    });
  }

  // 5. Average daily spending.
  if (input.hasPreviousData && input.previousAverageDaily > 0) {
    const diff = input.averageDaily - input.previousAverageDaily;
    const pct = (diff / input.previousAverageDaily) * 100;
    if (Math.abs(pct) >= 5) {
      insights.push({
        id: "daily-spend",
        tone: diff > 0 ? "negative" : "positive",
        title: `Daily spending ${diff > 0 ? "up" : "down"} ${Math.abs(pct).toFixed(0)}%`,
        detail: `You spent ${formatINR(input.averageDaily, { whole: true })} a day on average, against ${formatINR(input.previousAverageDaily, { whole: true })} in the previous period.`,
      });
    }
  }

  // 6. Weekend share of spending.
  let weekend = 0;
  let total = 0;
  for (const t of input.transactions) {
    if (t.type !== "EXPENSE") continue;
    total += t.amount;
    if (isWeekend(t.date)) weekend += t.amount;
  }
  if (total > 0) {
    const share = (weekend / total) * 100;
    // Weekends are 2/7 ≈ 28.6% of days; only mention a clear skew.
    if (share >= 35 || share <= 20) {
      insights.push({
        id: "weekend-share",
        tone: "neutral",
        title: `${formatPercent(share, 0)} of spending happens at weekends`,
        detail: `Saturdays and Sundays are 29% of days; ${formatINR(weekend, { whole: true })} of ${formatINR(total, { whole: true })} gross spending fell on them.`,
      });
    }
  }

  // 7. Refunds recovered.
  if (current.refunds > 0) {
    insights.push({
      id: "refunds",
      tone: "positive",
      title: `${formatINR(current.refunds, { whole: true })} came back as refunds`,
      detail: `Refunds are netted against the category they came from, reducing net expenditure to ${formatINR(current.netExpenditure, { whole: true })}.`,
    });
  }

  // 8. Negative cash flow warning.
  if (current.netCashFlow < 0 && current.income > 0) {
    insights.push({
      id: "negative-cash-flow",
      tone: "negative",
      title: "You spent more than you earned",
      detail: `Net cash flow was ${formatINR(current.netCashFlow, { whole: true })} for the period.`,
    });
  }

  return insights;
}
