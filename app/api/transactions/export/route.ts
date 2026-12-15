import { authed, searchParamsObject } from "@/lib/api";
import { exportTransactions, toCsv } from "@/lib/data/transactions";
import { withUser } from "@/lib/database";
import { todayISO } from "@/lib/dates";
import { transactionQuery } from "@/lib/validation/schemas";

/** CSV export of the transactions matching the current filters. */
export const GET = authed(async (req, { user }) => {
  const query = transactionQuery.parse(searchParamsObject(req));
  const rows = await withUser(user.id, (tx) => exportTransactions(tx, query));
  return new Response(toCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="finpilot-transactions-${todayISO()}.csv"`,
      "Cache-Control": "no-store",
    },
  });
});
