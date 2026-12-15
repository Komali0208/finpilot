import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import type { Change } from "@/lib/analytics/core";
import { formatINR, formatPercent, type Paise } from "@/lib/money";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold sm:text-[1.75rem]">{title}</h1>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function Panel({
  title,
  description,
  action,
  className,
  children,
}: {
  title?: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("min-w-0 rounded-xl border bg-card p-4 shadow-[0_1px_2px_rgba(15,30,61,0.04)] sm:p-5", className)}>
      {title ? (
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-base font-semibold">{title}</h2>
            {description ? <p className="text-xs text-muted-foreground">{description}</p> : null}
          </div>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** A money amount. `signed` adds +/− and colours it. */
export function Money({
  paise,
  signed,
  whole,
  className,
}: {
  paise: Paise;
  signed?: boolean;
  whole?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "tabular whitespace-nowrap",
        signed && paise > 0 && "text-positive",
        signed && paise < 0 && "text-negative",
        className,
      )}
    >
      {formatINR(paise, { signed, whole })}
    </span>
  );
}

/**
 * Change badge for a KPI. `goodWhen` says which direction is favourable, so
 * rising spending reads as negative and rising income as positive. Arrows and
 * words carry the meaning, not colour alone.
 */
export function ChangeBadge({
  change,
  points,
  goodWhen = "up",
  hasPrevious = true,
}: {
  change?: Change;
  points?: number | null;
  goodWhen?: "up" | "down";
  hasPrevious?: boolean;
}) {
  if (!hasPrevious) return <span className="text-xs text-muted-foreground">No data in the previous period</span>;
  let text: string;
  let direction: "up" | "down" | "flat";
  if (points !== undefined) {
    if (points === null) return <span className="text-xs text-muted-foreground">No comparable rate</span>;
    direction = Math.abs(points) < 0.05 ? "flat" : points > 0 ? "up" : "down";
    text = `${Math.abs(points).toFixed(1)} pts`;
  } else if (change) {
    direction = change.direction;
    if (change.percent === null) return <span className="text-xs text-muted-foreground">New this period (previously ₹0)</span>;
    text = formatPercent(Math.abs(change.percent));
  } else {
    return null;
  }
  const good = direction === "flat" ? null : direction === goodWhen;
  const Icon = direction === "up" ? ArrowUpRight : direction === "down" ? ArrowDownRight : Minus;
  return (
    <span className="inline-flex items-center gap-1 text-xs">
      <span
        className={cn(
          "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-medium",
          good === true && "bg-emerald-50 text-positive",
          good === false && "bg-red-50 text-negative",
          good === null && "bg-muted text-muted-foreground",
        )}
      >
        <Icon className="size-3.5" aria-hidden />
        <span className="sr-only">{direction === "up" ? "Up" : direction === "down" ? "Down" : "Unchanged"}</span>
        {text}
      </span>
      <span className="text-muted-foreground">vs previous period</span>
    </span>
  );
}

export function KpiCard({
  label,
  value,
  footer,
  icon,
  testId,
}: {
  label: string;
  value: React.ReactNode;
  footer?: React.ReactNode;
  icon?: React.ReactNode;
  testId?: string;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border bg-card p-4 shadow-[0_1px_2px_rgba(15,30,61,0.04)]" data-testid={testId}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        {icon ? <span className="text-muted-foreground [&_svg]:size-4">{icon}</span> : null}
      </div>
      <p className="text-2xl font-semibold tracking-tight">{value}</p>
      {footer ? <div className="min-h-5">{footer}</div> : null}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description: React.ReactNode;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed bg-card/60 px-6 py-12 text-center">
      {icon ? <span className="grid size-11 place-items-center rounded-full bg-accent text-accent-foreground [&_svg]:size-5">{icon}</span> : null}
      <div className="space-y-1">
        <p className="font-medium">{title}</p>
        <p className="mx-auto max-w-md text-sm text-muted-foreground">{description}</p>
      </div>
      {action}
    </div>
  );
}

export function ColorDot({ color, className }: { color: string; className?: string }) {
  return <span aria-hidden className={cn("inline-block size-2.5 shrink-0 rounded-full", className)} style={{ backgroundColor: color }} />;
}
