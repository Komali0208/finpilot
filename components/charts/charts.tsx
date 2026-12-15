"use client";

import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { BalancePoint, CategoryComparison, CategorySpend, MonthPoint } from "@/lib/analytics/core";
import { formatMonthKey } from "@/lib/dates";
import { formatINR, formatINRCompact, formatPercent } from "@/lib/money";
import { AXIS_TICK, ChartFrame, GRID_STROKE, Legend, TooltipCard } from "./chart-frame";

const INCOME = "#05704F";
const EXPENSE = "#E8776B";
const NAVY = "#0F1E3D";
const PREVIOUS = "#A3ACBD";
const CURRENT = "#2F5FB8";
const OTHER = "#9AA1AE";

const money = (v: number) => formatINR(v, { whole: true });

// ---------------------------------------------------------------------------

export function IncomeExpenseChart({ data }: { data: MonthPoint[] }) {
  const rows = data.map((d) => ({ ...d, label: formatMonthKey(d.month, data.length > 6) }));
  const totalIn = data.reduce((s, d) => s + d.income, 0);
  const totalOut = data.reduce((s, d) => s + d.expenditure, 0);
  return (
    <ChartFrame
      title="Income vs expenditure"
      description="Monthly totals. Expenditure is net of refunds; transfers are excluded."
      summary={`Across ${data.length} months, income totalled ${money(totalIn)} and net expenditure ${money(totalOut)}.`}
      legend={<Legend items={[{ label: "Income", color: INCOME }, { label: "Expenditure", color: EXPENSE }]} />}
      table={{
        columns: ["Month", "Income", "Expenditure", "Net cash flow"],
        rows: data.map((d) => [formatMonthKey(d.month), money(d.income), money(d.expenditure), formatINR(d.net, { whole: true, signed: true })]),
      }}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} barGap={2} barCategoryGap="22%" margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID_STROKE} />
          <XAxis dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: GRID_STROKE }} />
          <YAxis tickFormatter={formatINRCompact} tick={AXIS_TICK} tickLine={false} axisLine={false} width={58} />
          <Tooltip
            cursor={{ fill: "rgba(15,30,61,0.04)" }}
            content={({ active, payload }) =>
              active && payload?.length ? (
                <TooltipCard
                  title={formatMonthKey((payload[0].payload as MonthPoint).month)}
                  rows={[
                    { label: "Income", value: money((payload[0].payload as MonthPoint).income), color: INCOME },
                    { label: "Expenditure", value: money((payload[0].payload as MonthPoint).expenditure), color: EXPENSE },
                    { label: "Net cash flow", value: formatINR((payload[0].payload as MonthPoint).net, { whole: true, signed: true }), strong: true },
                  ]}
                />
              ) : null
            }
          />
          <Bar animationDuration={500} dataKey="income" name="Income" fill={INCOME} radius={[4, 4, 0, 0]} maxBarSize={28} />
          <Bar animationDuration={500} dataKey="expenditure" name="Expenditure" fill={EXPENSE} radius={[4, 4, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
}

// ---------------------------------------------------------------------------

export function SavingsTrendChart({ data }: { data: MonthPoint[] }) {
  const rows = data.map((d) => ({ ...d, label: formatMonthKey(d.month, data.length > 6) }));
  return (
    <ChartFrame
      title="Monthly savings"
      description="Net cash flow each month (income minus net expenditure)."
      summary={`Net cash flow was positive in ${data.filter((d) => d.net > 0).length} of ${data.length} months.`}
      legend={<Legend items={[{ label: "Saved", color: INCOME }, { label: "Overspent", color: EXPENSE }]} />}
      table={{
        columns: ["Month", "Net cash flow", "Savings rate"],
        rows: data.map((d) => [formatMonthKey(d.month), formatINR(d.net, { whole: true, signed: true }), formatPercent(d.savingsRate)]),
      }}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID_STROKE} />
          <XAxis dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={false} />
          <YAxis tickFormatter={formatINRCompact} tick={AXIS_TICK} tickLine={false} axisLine={false} width={58} />
          <ReferenceLine y={0} stroke="#C9C3B6" />
          <Tooltip
            cursor={{ fill: "rgba(15,30,61,0.04)" }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as MonthPoint;
              return (
                <TooltipCard
                  title={formatMonthKey(p.month)}
                  rows={[
                    { label: "Net cash flow", value: formatINR(p.net, { whole: true, signed: true }), color: p.net >= 0 ? INCOME : EXPENSE, strong: true },
                    { label: "Savings rate", value: formatPercent(p.savingsRate) },
                    { label: "Income", value: money(p.income) },
                  ]}
                />
              );
            }}
          />
          <Bar animationDuration={500} dataKey="net" name="Net cash flow" radius={4} maxBarSize={32}>
            {rows.map((d) => (
              <Cell key={d.month} fill={d.net >= 0 ? INCOME : EXPENSE} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
}

// ---------------------------------------------------------------------------

export function BalanceHistoryChart({
  data,
  accounts,
  title = "Account balance history",
}: {
  data: BalancePoint[];
  accounts: { id: string; name: string; color: string }[];
  title?: string;
}) {
  // At most four account lines (fixed entity colours); the total is always shown.
  const shown = accounts.slice(0, 4);
  const showTotal = accounts.length > 1;
  const rows = data.map((p) => ({ label: formatMonthKey(p.month, data.length > 6), month: p.month, total: p.total, ...p.balances }));
  const last = data[data.length - 1];
  return (
    <ChartFrame
      title={title}
      description="Month-end balances: opening balance plus all signed activity, including transfers."
      summary={last ? `Balance at the end of ${formatMonthKey(last.month)} was ${money(last.total)}.` : "No balance history."}
      legend={
        <Legend
          items={[
            ...shown.map((a) => ({ label: a.name, color: a.color })),
            ...(showTotal ? [{ label: "Total", color: NAVY, dashed: true }] : []),
          ]}
        />
      }
      table={{
        columns: ["Month", ...shown.map((a) => a.name), ...(showTotal ? ["Total"] : [])],
        rows: data.map((p) => [
          formatMonthKey(p.month),
          ...shown.map((a) => money(p.balances[a.id] ?? 0)),
          ...(showTotal ? [money(p.total)] : []),
        ]),
      }}
    >
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID_STROKE} />
          <XAxis dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={false} />
          <YAxis tickFormatter={formatINRCompact} tick={AXIS_TICK} tickLine={false} axisLine={false} width={58} />
          <Tooltip
            cursor={{ stroke: "#C9C3B6", strokeWidth: 1 }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as Record<string, number | string>;
              return (
                <TooltipCard
                  title={formatMonthKey(String(p.month))}
                  rows={[
                    ...shown.map((a) => ({ label: a.name, value: money(Number(p[a.id] ?? 0)), color: a.color })),
                    ...(showTotal ? [{ label: "Total", value: money(Number(p.total)), strong: true }] : []),
                  ]}
                />
              );
            }}
          />
          {shown.length === 1 && !showTotal ? (
            <Area type="monotone" dataKey={shown[0].id} stroke={shown[0].color} fill={shown[0].color} fillOpacity={0.12} strokeWidth={2} dot={{ r: 3 }} />
          ) : (
            shown.map((a) => (
              <Line key={a.id} animationDuration={500} type="monotone" dataKey={a.id} name={a.name} stroke={a.color} strokeWidth={2} dot={{ r: 3, strokeWidth: 0, fill: a.color }} activeDot={{ r: 5, stroke: "#fff", strokeWidth: 2 }} />
            ))
          )}
          {showTotal ? <Line animationDuration={500} type="monotone" dataKey="total" name="Total" stroke={NAVY} strokeWidth={2} strokeDasharray="5 4" dot={false} activeDot={{ r: 5, stroke: "#fff", strokeWidth: 2 }} /> : null}
        </ComposedChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
}

// ---------------------------------------------------------------------------

/** Folds categories past the top `max` into "Other" (never invents new hues). */
export function foldCategories(data: CategorySpend[], max = 6) {
  const positive = data.filter((d) => d.amount > 0);
  const top = positive.slice(0, max).map((d) => ({ name: d.name, color: d.color, amount: d.amount, share: d.share }));
  const rest = positive.slice(max);
  if (rest.length) {
    const amount = rest.reduce((s, d) => s + d.amount, 0);
    const share = rest.reduce((s, d) => s + (d.share ?? 0), 0);
    top.push({ name: `Other (${rest.length})`, color: OTHER, amount, share });
  }
  return top;
}

export function CategoryDonut({ data, title = "Spending by category" }: { data: CategorySpend[]; title?: string }) {
  const slices = foldCategories(data, 6);
  const total = slices.reduce((s, d) => s + d.amount, 0);
  return (
    <ChartFrame
      title={title}
      description="Share of net expenditure (expenses minus refunds)."
      summary={slices.length ? `Largest category: ${slices[0].name} at ${formatPercent(slices[0].share)} of ${money(total)}.` : "No spending in this period."}
      height={330}
      table={{
        columns: ["Category", "Net spend", "Share"],
        rows: data.filter((d) => d.amount !== 0).map((d) => [d.name, money(d.amount), formatPercent(d.share)]),
      }}
    >
      <div className="@container h-full">
      <div className="grid h-full grid-cols-1 items-center gap-4 @md:grid-cols-[150px_minmax(0,1fr)]">
        <div className="relative mx-auto h-[150px] w-[150px]">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const p = payload[0].payload as (typeof slices)[number];
                  return <TooltipCard title={p.name} rows={[{ label: "Net spend", value: money(p.amount), color: p.color }, { label: "Share", value: formatPercent(p.share) }]} />;
                }}
              />
              <Pie data={slices} dataKey="amount" nameKey="name" innerRadius="62%" outerRadius="92%" paddingAngle={1.2} stroke="#ffffff" strokeWidth={2} isAnimationActive={false}>
                {slices.map((s) => (
                  <Cell key={s.name} fill={s.color} />
                ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
            <div>
              <p className="text-xs text-muted-foreground">Total</p>
              <p className="tabular text-sm font-semibold">{formatINRCompact(total)}</p>
            </div>
          </div>
        </div>
        <ul className="space-y-1.5 text-sm">
          {slices.map((s) => (
            <li key={s.name} className="flex items-center gap-2">
              <span aria-hidden className="inline-block size-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: s.color }} />
              <span className="min-w-0 flex-1 truncate" title={s.name}>{s.name}</span>
              <span className="tabular w-9 text-right text-xs text-muted-foreground">{formatPercent(s.share, 0)}</span>
              <span className="tabular w-16 text-right font-medium">{formatINRCompact(s.amount)}</span>
            </li>
          ))}
        </ul>
      </div>
      </div>
    </ChartFrame>
  );
}

// ---------------------------------------------------------------------------

export function CategoryComparisonChart({ data, currentLabel, previousLabel }: { data: CategoryComparison[]; currentLabel: string; previousLabel: string }) {
  const rows = data.filter((d) => d.current > 0 || d.previous > 0).slice(0, 8);
  return (
    <ChartFrame
      title="Category spending: this period vs previous"
      description={`${currentLabel} compared with ${previousLabel}. Top ${rows.length} categories.`}
      summary={rows.length ? `Largest category this period: ${rows[0].name}, ${money(rows[0].current)}.` : "No spending to compare."}
      height={Math.max(220, rows.length * 38 + 30)}
      legend={<Legend items={[{ label: "This period", color: CURRENT }, { label: "Previous period", color: PREVIOUS }]} />}
      table={{
        columns: ["Category", "This period", "Previous", "Change"],
        rows: data.map((d) => [
          d.name,
          money(d.current),
          money(d.previous),
          d.change.percent === null ? "New" : `${d.change.percent >= 0 ? "+" : "−"}${formatPercent(Math.abs(d.change.percent))}`,
        ]),
      }}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} layout="vertical" barGap={2} barCategoryGap="24%" margin={{ top: 0, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid horizontal={false} stroke={GRID_STROKE} />
          <XAxis type="number" tickFormatter={formatINRCompact} tick={AXIS_TICK} tickLine={false} axisLine={false} />
          <YAxis type="category" dataKey="name" tick={AXIS_TICK} tickLine={false} axisLine={false} width={112} />
          <Tooltip
            cursor={{ fill: "rgba(15,30,61,0.04)" }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as CategoryComparison;
              return (
                <TooltipCard
                  title={p.name}
                  rows={[
                    { label: "This period", value: money(p.current), color: CURRENT },
                    { label: "Previous", value: money(p.previous), color: PREVIOUS },
                    { label: "Change", value: p.change.percent === null ? "New" : formatINR(p.change.absolute, { whole: true, signed: true }), strong: true },
                  ]}
                />
              );
            }}
          />
          <Bar animationDuration={500} dataKey="current" name="This period" fill={CURRENT} radius={[0, 4, 4, 0]} maxBarSize={14} />
          <Bar animationDuration={500} dataKey="previous" name="Previous period" fill={PREVIOUS} radius={[0, 4, 4, 0]} maxBarSize={14} />
        </BarChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
}
