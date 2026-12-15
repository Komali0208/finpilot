import type { Metadata } from "next";
import { AlertTriangle } from "lucide-react";
import { CategoryComparisonChart, SavingsTrendChart } from "@/components/charts/charts";
import { FilterBar } from "@/components/dashboard/filter-bar";
import { InsightsPanel } from "@/components/dashboard/lists";
import { ChangeBadge, ColorDot, EmptyState, Money, PageHeader, Panel } from "@/components/dashboard/ui";
import { change as pct, type Change } from "@/lib/analytics/core";
import { requireUser } from "@/lib/auth/session";
import { loadDashboard } from "@/lib/data/dashboard";
import { withUser } from "@/lib/database";
import { daysBetweenInclusive, formatDate, formatMonthKey } from "@/lib/dates";
import { formatINR, formatPercent } from "@/lib/money";
import { getPageFilters } from "@/lib/page-filters";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Analytics" };

function ChangeCell({ change, goodWhen }: { change: Change | null; goodWhen: "up" | "down" }) {
  if (!change) return <span className="text-muted-foreground">—</span>;
  if (change.percent === null) return <span className="text-muted-foreground">New</span>;
  const good = change.direction === "flat" ? null : change.direction === goodWhen;
  return (
    <span className={cn("tabular", good === true && "text-positive", good === false && "text-negative")}>
      {change.direction === "up" ? "▲" : change.direction === "down" ? "▼" : "•"} {formatPercent(Math.abs(change.percent))}
    </span>
  );
}

export default async function AnalyticsPage({ searchParams }: PageProps<"/analytics">) {
  const user = await requireUser();
  const filters = await getPageFilters(searchParams);
  const d = await withUser(user.id, (tx) => loadDashboard(tx, filters));
  const cur = d.summary;
  const prev = d.previousSummary;
  const currentLabel = `${formatDate(d.range.from)} – ${formatDate(d.range.to)}`;
  const previousLabel = `${formatDate(d.previous.from)} – ${formatDate(d.previous.to)}`;

  const rows: { label: string; current: React.ReactNode; previous: React.ReactNode; change: React.ReactNode; note?: string }[] = [
    { label: "Income", current: <Money paise={cur.income} />, previous: <Money paise={prev.income} />, change: <ChangeCell change={d.changes.income} goodWhen="up" /> },
    {
      label: "Gross expenditure",
      current: <Money paise={cur.grossExpenditure} />,
      previous: <Money paise={prev.grossExpenditure} />,
      change: <ChangeCell change={d.hasPreviousData ? { ...pct(cur.grossExpenditure, prev.grossExpenditure) } : null} goodWhen="down" />,
    },
    { label: "Refunds", current: <Money paise={cur.refunds} />, previous: <Money paise={prev.refunds} />, change: <ChangeCell change={pct(cur.refunds, prev.refunds)} goodWhen="up" /> },
    {
      label: "Net expenditure",
      current: <Money paise={cur.netExpenditure} />,
      previous: <Money paise={prev.netExpenditure} />,
      change: <ChangeCell change={d.changes.expenditure} goodWhen="down" />,
      note: "Gross expenditure − refunds",
    },
    {
      label: "Net cash flow",
      current: <Money paise={cur.netCashFlow} signed />,
      previous: <Money paise={prev.netCashFlow} signed />,
      change: <ChangeCell change={d.changes.netCashFlow} goodWhen="up" />,
      note: "Income − net expenditure",
    },
    {
      label: "Savings rate",
      current: formatPercent(cur.savingsRate),
      previous: formatPercent(prev.savingsRate),
      change:
        d.changes.savingsRatePoints === null ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <span className={cn("tabular", d.changes.savingsRatePoints >= 0 ? "text-positive" : "text-negative")}>
            {d.changes.savingsRatePoints >= 0 ? "▲" : "▼"} {Math.abs(d.changes.savingsRatePoints).toFixed(1)} pts
          </span>
        ),
      note: "Net cash flow ÷ income × 100",
    },
    {
      label: "Average daily spending",
      current: <Money paise={d.averageDaily} />,
      previous: <Money paise={d.previousAverageDaily} />,
      change: <ChangeCell change={d.changes.averageDaily} goodWhen="down" />,
      note: `Net expenditure ÷ ${daysBetweenInclusive(d.range.from, d.range.to)} calendar days`,
    },
    {
      label: "Transactions",
      current: <span className="tabular">{cur.transactionCount}</span>,
      previous: <span className="tabular">{prev.transactionCount}</span>,
      change: <span className="text-muted-foreground">—</span>,
      note: "Excludes transfers",
    },
  ];

  return (
    <>
      <PageHeader title="Analytics" description={`${currentLabel}, compared with ${previousLabel}.`} />
      <FilterBar label={d.label} />

      {!d.hasAnyData ? (
        <EmptyState title="Nothing to analyse yet" description="Once you record transactions, period comparisons and spending trends appear here." />
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
            <Panel title="Period comparison" description="Every figure is computed from your PostgreSQL transaction records." className="lg:col-span-3">
              <div className="relative overflow-x-auto">
                <table className="w-full min-w-[520px] text-sm" data-testid="period-comparison">
                  <thead>
                    <tr className="border-b text-left text-xs text-muted-foreground">
                      <th scope="col" className="py-2 pr-3 font-medium">Metric</th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">This period</th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">Previous</th>
                      <th scope="col" className="py-2 text-right font-medium">Change</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.label} className="border-b last:border-0">
                        <th scope="row" className="py-2.5 pr-3 text-left font-normal">
                          <span className="font-medium">{r.label}</span>
                          {r.note ? <span className="block text-xs text-muted-foreground">{r.note}</span> : null}
                        </th>
                        <td className="py-2.5 pr-3 text-right">{r.current}</td>
                        <td className="py-2.5 pr-3 text-right text-muted-foreground">{r.previous}</td>
                        <td className="py-2.5 text-right text-sm">{r.change}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!d.hasPreviousData ? <p className="mt-3 text-xs text-muted-foreground">There is no data in the previous period, so percentage changes are not defined.</p> : null}
            </Panel>
            <InsightsPanel insights={d.insights} className="lg:col-span-2" />
          </div>

          <CategoryComparisonChart data={d.comparisons} currentLabel="This period" previousLabel="the previous period" />

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
            <Panel title="Monthly breakdown" description="Monthly change is measured against the month before." className="lg:col-span-3">
              <div className="relative overflow-x-auto">
                <table className="w-full min-w-[560px] text-sm" data-testid="monthly-table">
                  <thead>
                    <tr className="border-b text-left text-xs text-muted-foreground">
                      <th scope="col" className="py-2 pr-3 font-medium">Month</th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">Income</th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">Expenditure</th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">vs prior month</th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">Net</th>
                      <th scope="col" className="py-2 text-right font-medium">Savings rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.monthly.map((m) => (
                      <tr key={m.month} className="border-b last:border-0">
                        <th scope="row" className="py-2.5 pr-3 text-left font-medium">
                          {formatMonthKey(m.month)}
                        </th>
                        <td className="py-2.5 pr-3 text-right">
                          <Money paise={m.income} whole />
                        </td>
                        <td className="py-2.5 pr-3 text-right">
                          <Money paise={m.expenditure} whole />
                        </td>
                        <td className="py-2.5 pr-3 text-right text-xs">
                          {m.expenditureChange ? (
                            <span className={cn("tabular", m.expenditureChange.absolute > 0 ? "text-negative" : m.expenditureChange.absolute < 0 ? "text-positive" : "text-muted-foreground")}>
                              {formatINR(m.expenditureChange.absolute, { whole: true, signed: true })}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 text-right">
                          <Money paise={m.net} whole signed />
                        </td>
                        <td className="tabular py-2.5 text-right">{formatPercent(m.savingsRate)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
            <Panel
              title="Unusual increases"
              description="Months where a regular category ran at least 1.5× its median month and ₹1,500 above it."
              className="lg:col-span-2"
            >
              {d.spikes.length === 0 ? (
                <p className="text-sm text-muted-foreground">No unusual spending detected in this period.</p>
              ) : (
                <ul className="space-y-3" data-testid="spikes">
                  {d.spikes.slice(0, 6).map((s) => (
                    <li key={`${s.categoryId}-${s.month}`} className="flex items-start gap-3">
                      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-negative" aria-label="Unusual" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">
                          {s.name} · {formatMonthKey(s.month)}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatINR(s.amount, { whole: true })} vs a typical {formatINR(s.baseline, { whole: true })}
                          {Number.isFinite(s.ratio) ? ` (${s.ratio.toFixed(1)}×)` : ""}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <SavingsTrendChart data={d.monthly} />
            <Panel title="Largest expense categories" description="Net of refunds, with share of total net expenditure.">
              <ul className="divide-y">
                {d.breakdown.slice(0, 8).map((c) => (
                  <li key={c.categoryId} className="flex items-center gap-2 py-2 text-sm">
                    <ColorDot color={c.color} />
                    <span className="flex-1 truncate">{c.name}</span>
                    <span className="tabular w-12 text-right text-xs text-muted-foreground">{formatPercent(c.share)}</span>
                    <span className="tabular w-28 text-right font-medium">{formatINR(c.amount, { whole: true })}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-3">
                <ChangeBadge change={d.changes.expenditure} goodWhen="down" hasPrevious={d.hasPreviousData} />
              </div>
            </Panel>
          </div>
        </div>
      )}
    </>
  );
}

