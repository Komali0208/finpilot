import type { Metadata } from "next";
import { Receipt } from "lucide-react";
import { AddTransactionButton } from "@/components/dashboard/add-button";
import { Pagination, RowActions, SortHeader, TransactionsToolbar } from "@/components/dashboard/transactions-ui";
import { ColorDot, EmptyState, Money, PageHeader } from "@/components/dashboard/ui";
import { requireUser } from "@/lib/auth/session";
import { listTransactions } from "@/lib/data/transactions";
import { withUser } from "@/lib/database";
import { formatDate } from "@/lib/dates";
import { PAYMENT_METHOD_LABEL } from "@/lib/labels";
import { getPageFilters, getTransactionQuery } from "@/lib/page-filters";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Transactions" };

const TYPE_BADGE: Record<string, { label: string; className: string }> = {
  INCOME: { label: "Income", className: "bg-emerald-50 text-positive" },
  EXPENSE: { label: "Expense", className: "bg-muted text-muted-foreground" },
  REFUND: { label: "Refund", className: "bg-sky-50 text-sky-800" },
  TRANSFER_OUT: { label: "Transfer", className: "bg-indigo-50 text-indigo-800" },
  TRANSFER_IN: { label: "Transfer", className: "bg-indigo-50 text-indigo-800" },
};

export default async function TransactionsPage({ searchParams }: PageProps<"/transactions">) {
  const user = await requireUser();
  const filters = await getPageFilters(searchParams);
  const query = await getTransactionQuery(await searchParams);
  const page = await withUser(user.id, (tx) => listTransactions(tx, query));
  const { summary } = page;

  return (
    <>
      <PageHeader
        title="Transactions"
        description={`${filters.label}: ${formatDate(filters.range.from)} – ${formatDate(filters.range.to)}`}
        actions={<AddTransactionButton />}
      />
      <TransactionsToolbar />

      <dl className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Income", value: <Money paise={summary.income} /> },
          { label: "Net expenditure", value: <Money paise={summary.netExpenditure} /> },
          { label: "Refunds", value: <Money paise={summary.refunds} /> },
          { label: "Net cash flow", value: <Money paise={summary.netCashFlow} signed /> },
        ].map((s) => (
          <div key={s.label} className="rounded-xl border bg-card px-4 py-3">
            <dt className="text-xs text-muted-foreground">{s.label}</dt>
            <dd className="mt-0.5 text-base font-semibold">{s.value}</dd>
          </div>
        ))}
      </dl>

      {page.total === 0 ? (
        <EmptyState
          icon={<Receipt />}
          title="No transactions match"
          description="Try a different date range or clear the filters, or record a new transaction."
          action={<AddTransactionButton />}
        />
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card">
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm" data-testid="transactions-table">
              <caption className="sr-only">Transactions, {page.total} results</caption>
              <thead>
                <tr className="border-b bg-muted/50 text-left text-xs text-muted-foreground">
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    <SortHeader field="date" label="Date" />
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    <SortHeader field="description" label="Description" />
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-medium">Category</th>
                  <th scope="col" className="hidden px-4 py-2.5 font-medium md:table-cell">Account</th>
                  <th scope="col" className="hidden px-4 py-2.5 font-medium lg:table-cell">Method</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">
                    <SortHeader field="amount" label="Amount" align="right" />
                  </th>
                  <th scope="col" className="w-12 px-2 py-2.5">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {page.rows.map((r) => {
                  const badge = TYPE_BADGE[r.type];
                  const transfer = Boolean(r.transferId);
                  return (
                    <tr key={r.id} className="border-b last:border-0 hover:bg-muted/30">
                      <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">{formatDate(r.date)}</td>
                      <td className="max-w-[18rem] px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="truncate font-medium">{r.description}</span>
                          <span className={cn("shrink-0 rounded-full px-1.5 py-0.5 text-[11px] font-medium", badge.className)}>{badge.label}</span>
                        </div>
                        {r.notes ? <p className="truncate text-xs text-muted-foreground">{r.notes}</p> : null}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {transfer ? (
                          <span className="text-muted-foreground">
                            {r.type === "TRANSFER_OUT" ? `To ${r.counterpartyAccountName}` : `From ${r.counterpartyAccountName}`}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5">
                            <ColorDot color={r.categoryColor ?? "#9AA1AE"} />
                            {r.categoryName}
                          </span>
                        )}
                      </td>
                      <td className="hidden px-4 py-3 whitespace-nowrap text-muted-foreground md:table-cell">{r.accountName}</td>
                      <td className="hidden px-4 py-3 whitespace-nowrap text-muted-foreground lg:table-cell">{PAYMENT_METHOD_LABEL[r.paymentMethod]}</td>
                      <td className="px-4 py-3 text-right font-medium">
                        {transfer ? <Money paise={r.amount} className="text-muted-foreground" /> : <Money paise={r.signedAmount} signed />}
                      </td>
                      <td className="px-2 py-3 text-right">
                        <RowActions row={r} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {page.total > 0 ? <Pagination page={page.page} pageCount={page.pageCount} total={page.total} pageSize={page.pageSize} /> : null}
    </>
  );
}
