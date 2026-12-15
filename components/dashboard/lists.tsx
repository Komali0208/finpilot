import Link from "next/link";
import { AlertTriangle, ArrowRight, CircleCheck, Info } from "lucide-react";
import type { CategorySpend } from "@/lib/analytics/core";
import type { Insight } from "@/lib/analytics/insights";
import type { RecentTransaction } from "@/lib/data/dashboard";
import { formatDate } from "@/lib/dates";
import { formatINR, formatPercent } from "@/lib/money";
import { cn } from "@/lib/utils";
import { ColorDot, Panel } from "./ui";

export function InsightsPanel({ insights, className }: { insights: Insight[]; className?: string }) {
  return (
    <Panel title="Insights" description="Derived from your transactions in this period." className={className}>
      {insights.length === 0 ? (
        <p className="text-sm text-muted-foreground">Not enough activity in this period to draw conclusions yet.</p>
      ) : (
        <ul className="space-y-3">
          {insights.map((i) => {
            const Icon = i.tone === "positive" ? CircleCheck : i.tone === "negative" ? AlertTriangle : Info;
            return (
              <li key={i.id} className="flex gap-3" data-testid="insight">
                <Icon
                  className={cn(
                    "mt-0.5 size-4 shrink-0",
                    i.tone === "positive" && "text-positive",
                    i.tone === "negative" && "text-negative",
                    i.tone === "neutral" && "text-muted-foreground",
                  )}
                  aria-label={i.tone === "positive" ? "Positive" : i.tone === "negative" ? "Needs attention" : "Note"}
                />
                <div className="space-y-0.5">
                  <p className="text-sm font-medium">{i.title}</p>
                  <p className="text-xs leading-relaxed text-muted-foreground">{i.detail}</p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

export function TopCategories({ data, className, limit = 5 }: { data: CategorySpend[]; className?: string; limit?: number }) {
  const rows = data.filter((d) => d.amount > 0).slice(0, limit);
  const max = rows[0]?.amount ?? 0;
  return (
    <Panel
      title="Highest spending categories"
      className={className}
      action={
        <Link href="/categories" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
          All categories <ArrowRight className="size-3" aria-hidden />
        </Link>
      }
    >
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No spending recorded in this period.</p>
      ) : (
        <ol className="space-y-3.5">
          {rows.map((r) => (
            <li key={r.categoryId} className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm">
                <ColorDot color={r.color} />
                <span className="flex-1 truncate">{r.name}</span>
                <span className="tabular text-xs text-muted-foreground">{formatPercent(r.share, 0)}</span>
                <span className="tabular w-24 text-right font-medium">{formatINR(r.amount, { whole: true })}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                <div className="h-full rounded-full" style={{ width: `${max ? (r.amount / max) * 100 : 0}%`, backgroundColor: r.color }} />
              </div>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

export function RecentTransactions({ rows, className }: { rows: RecentTransaction[]; className?: string }) {
  return (
    <Panel
      title="Recent activity"
      className={className}
      action={
        <Link href="/transactions" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
          View all <ArrowRight className="size-3" aria-hidden />
        </Link>
      }
    >
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No transactions in this period.</p>
      ) : (
        <ul className="divide-y">
          {rows.map((r) => {
            const transfer = r.type === "TRANSFER_OUT" || r.type === "TRANSFER_IN";
            const sign = r.type === "INCOME" || r.type === "REFUND" ? 1 : r.type === "EXPENSE" ? -1 : 0;
            return (
              <li key={r.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                <ColorDot color={r.categoryColor ?? "#9AA1AE"} className="size-2" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{r.description}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {formatDate(r.date)} ·{" "}
                    {transfer
                      ? `Transfer ${r.type === "TRANSFER_OUT" ? `to ${r.counterpartyAccountName}` : `from ${r.counterpartyAccountName}`}`
                      : `${r.categoryName} · ${r.accountName}`}
                    {r.type === "REFUND" ? " · Refund" : ""}
                  </p>
                </div>
                <span
                  className={cn(
                    "tabular text-sm font-medium whitespace-nowrap",
                    sign > 0 && "text-positive",
                    sign === 0 && "text-muted-foreground",
                  )}
                >
                  {sign > 0 ? "+" : sign < 0 ? "−" : ""}
                  {formatINR(r.amount)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
