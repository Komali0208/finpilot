import "server-only";
import { cookies } from "next/headers";
import { parseFilters, RANGE_PRESETS, type Filters } from "@/lib/filters";
import { transactionQuery, type TransactionQuery } from "@/lib/validation/schemas";

export const DEFAULT_RANGE_COOKIE = "fp_default_range";

/** Global filters for a page: URL first, then the user's saved default range. */
export async function getPageFilters(searchParams: Promise<Record<string, string | string[] | undefined>>): Promise<Filters> {
  const params = { ...(await searchParams) };
  if (!params.range) {
    const saved = (await cookies()).get(DEFAULT_RANGE_COOKIE)?.value;
    if (saved && saved !== "custom" && RANGE_PRESETS.some((p) => p.id === saved)) params.range = saved;
  }
  return parseFilters(params);
}

/** Transaction list/export query: explicit filters plus the global date range. */
export async function getTransactionQuery(params: Record<string, string | string[] | undefined>): Promise<TransactionQuery> {
  const filters = await getPageFilters(Promise.resolve(params));
  const flat = Object.fromEntries(Object.entries(params).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  return transactionQuery.parse({ ...flat, from: filters.range.from, to: filters.range.to });
}
