import { previousPeriod, type DateRange } from "@/lib/analytics/core";
import {
  addMonths,
  daysBetweenInclusive,
  endOfMonth,
  formatDate,
  isISODate,
  startOfMonth,
  todayISO,
  type ISODate,
} from "@/lib/dates";

export const RANGE_PRESETS = [
  { id: "this-month", label: "This month" },
  { id: "last-month", label: "Last month" },
  { id: "3m", label: "Last 3 months" },
  { id: "6m", label: "Last 6 months" },
  { id: "12m", label: "Last 12 months" },
  { id: "ytd", label: "Year to date" },
  { id: "custom", label: "Custom range" },
] as const;

export type RangePreset = (typeof RANGE_PRESETS)[number]["id"];
export const DEFAULT_PRESET: RangePreset = "6m";
const MAX_RANGE_DAYS = 366 * 5;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface Filters {
  preset: RangePreset;
  range: DateRange;
  previous: DateRange;
  accountId: string | null;
  categoryId: string | null;
  label: string;
}

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Resolves a preset to concrete dates. `monthsSpan` drives the comparison period. */
export function resolvePreset(preset: RangePreset, today: ISODate): { range: DateRange; monthsSpan: number | null } {
  switch (preset) {
    case "this-month":
      return { range: { from: startOfMonth(today), to: today }, monthsSpan: 1 };
    case "last-month": {
      const start = startOfMonth(addMonths(today, -1));
      return { range: { from: start, to: endOfMonth(start) }, monthsSpan: 1 };
    }
    case "3m":
    case "6m":
    case "12m": {
      const n = Number.parseInt(preset, 10);
      return { range: { from: startOfMonth(addMonths(today, -(n - 1))), to: today }, monthsSpan: n };
    }
    case "ytd":
      return { range: { from: `${today.slice(0, 4)}-01-01`, to: today }, monthsSpan: 12 };
    case "custom":
      return { range: { from: startOfMonth(today), to: today }, monthsSpan: null };
  }
}

/**
 * Reads the global filters from the URL. Invalid values fall back to
 * defaults instead of erroring, so a hand-edited URL never breaks a page.
 */
export function parseFilters(params: SearchParams, today: ISODate = todayISO()): Filters {
  const rawPreset = first(params.range);
  let preset: RangePreset = RANGE_PRESETS.some((p) => p.id === rawPreset) ? (rawPreset as RangePreset) : DEFAULT_PRESET;
  let { range, monthsSpan } = resolvePreset(preset, today);

  if (preset === "custom") {
    const from = first(params.from);
    const to = first(params.to);
    if (from && to && isISODate(from) && isISODate(to) && from <= to && daysBetweenInclusive(from, to) <= MAX_RANGE_DAYS) {
      range = { from, to };
      monthsSpan = null;
    } else {
      preset = DEFAULT_PRESET;
      ({ range, monthsSpan } = resolvePreset(preset, today));
    }
  }

  const accountId = first(params.account);
  const categoryId = first(params.category);
  const label =
    preset === "custom"
      ? `${formatDate(range.from)} – ${formatDate(range.to)}`
      : RANGE_PRESETS.find((p) => p.id === preset)!.label;

  return {
    preset,
    range,
    previous: previousPeriod(range, monthsSpan),
    accountId: accountId && UUID.test(accountId) ? accountId : null,
    categoryId: categoryId && UUID.test(categoryId) ? categoryId : null,
    label,
  };
}

/** Builds a query string preserving the global filters, with overrides. */
export function filtersToSearch(filters: Filters, overrides: Record<string, string | null> = {}): string {
  const params = new URLSearchParams();
  params.set("range", filters.preset);
  if (filters.preset === "custom") {
    params.set("from", filters.range.from);
    params.set("to", filters.range.to);
  }
  if (filters.accountId) params.set("account", filters.accountId);
  if (filters.categoryId) params.set("category", filters.categoryId);
  for (const [key, value] of Object.entries(overrides)) {
    if (value === null) params.delete(key);
    else params.set(key, value);
  }
  return params.toString();
}
