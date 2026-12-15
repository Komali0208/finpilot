"use client";

import { useId, useState } from "react";
import { BarChart3, Table2 } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ChartTable {
  columns: string[];
  rows: (string | number)[][];
}

/**
 * Every chart ships with a table view of the same numbers: it is the
 * accessible alternative for screen readers and for anyone who cannot rely on
 * colour, and it is handy for reading exact values.
 */
export function ChartFrame({
  title,
  description,
  summary,
  table,
  height = 280,
  className,
  legend,
  children,
}: {
  title: string;
  description?: string;
  summary: string;
  table: ChartTable;
  height?: number;
  className?: string;
  legend?: React.ReactNode;
  children: React.ReactNode;
}) {
  const [view, setView] = useState<"chart" | "table">("chart");
  const id = useId();
  return (
    <figure className={cn("rounded-xl border bg-card p-4 shadow-[0_1px_2px_rgba(15,30,61,0.04)] sm:p-5", className)} aria-labelledby={`${id}-title`}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="space-y-0.5">
          <h2 id={`${id}-title`} className="text-base font-semibold">
            {title}
          </h2>
          {description ? <p className="text-xs text-muted-foreground">{description}</p> : null}
        </div>
        <div className="flex shrink-0 rounded-lg bg-muted p-0.5" role="group" aria-label={`${title} view`}>
          <button
            type="button"
            aria-pressed={view === "chart"}
            onClick={() => setView("chart")}
            className={cn("grid size-7 place-items-center rounded-md text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none", view === "chart" && "bg-card text-foreground shadow-sm")}
          >
            <BarChart3 className="size-4" aria-hidden />
            <span className="sr-only">Show chart</span>
          </button>
          <button
            type="button"
            aria-pressed={view === "table"}
            onClick={() => setView("table")}
            className={cn("grid size-7 place-items-center rounded-md text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none", view === "table" && "bg-card text-foreground shadow-sm")}
          >
            <Table2 className="size-4" aria-hidden />
            <span className="sr-only">Show table</span>
          </button>
        </div>
      </div>
      <figcaption className="sr-only">{summary}</figcaption>
      {view === "chart" ? (
        <>
          {legend}
          <div style={{ height }} className="w-full" aria-hidden={false}>
            {children}
          </div>
        </>
      ) : (
        <div className="overflow-auto" style={{ maxHeight: height + 40 }}>
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-card">
              <tr className="border-b text-left text-xs text-muted-foreground">
                {table.columns.map((c, i) => (
                  <th key={c} scope="col" className={cn("py-2 pr-3 font-medium", i > 0 && "text-right")}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, r) => (
                <tr key={r} className="border-b last:border-0">
                  {row.map((cell, i) =>
                    i === 0 ? (
                      <th key={i} scope="row" className="py-2 pr-3 text-left font-normal">
                        {cell}
                      </th>
                    ) : (
                      <td key={i} className="tabular py-2 pr-3 text-right">
                        {cell}
                      </td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </figure>
  );
}

export function Legend({ items }: { items: { label: string; color: string; dashed?: boolean }[] }) {
  return (
    <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {items.map((i) => (
        <li key={i.label} className="inline-flex items-center gap-1.5">
          {i.dashed ? (
            <span aria-hidden className="inline-block h-0 w-4 border-t-2 border-dashed" style={{ borderColor: i.color }} />
          ) : (
            <span aria-hidden className="inline-block size-2.5 rounded-[3px]" style={{ backgroundColor: i.color }} />
          )}
          <span className="text-foreground">{i.label}</span>
        </li>
      ))}
    </ul>
  );
}

/** Tooltip body shared by all charts: text in text inks, a swatch carries identity. */
export function TooltipCard({
  title,
  rows,
}: {
  title: string;
  rows: { label: string; value: string; color?: string; strong?: boolean }[];
}) {
  return (
    <div className="min-w-[10rem] rounded-lg border bg-popover px-3 py-2 text-xs shadow-md">
      <p className="mb-1.5 font-medium text-foreground">{title}</p>
      <ul className="space-y-1">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              {r.color ? <span aria-hidden className="inline-block size-2 rounded-[2px]" style={{ backgroundColor: r.color }} /> : null}
              {r.label}
            </span>
            <span className={cn("tabular text-foreground", r.strong && "font-semibold")}>{r.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export const AXIS_TICK = { fill: "var(--chart-axis)", fontSize: 12 };
export const GRID_STROKE = "var(--chart-grid)";
