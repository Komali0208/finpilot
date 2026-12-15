import { NextResponse } from "next/server";
import { authed, searchParamsObject } from "@/lib/api";
import { loadDashboard } from "@/lib/data/dashboard";
import { withUser } from "@/lib/database";
import { parseFilters } from "@/lib/filters";

/**
 * GET /api/analytics?range=6m&account=<id>&category=<id>
 * All KPIs, chart series and insights for the given filters, computed from
 * the user's PostgreSQL records. Amounts are integer paise.
 */
export const GET = authed(async (req, { user }) => {
  const filters = parseFilters(searchParamsObject(req));
  return NextResponse.json(await withUser(user.id, (tx) => loadDashboard(tx, filters)));
});
