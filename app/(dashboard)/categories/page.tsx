import type { Metadata } from "next";
import { CategoryDonut } from "@/components/charts/charts";
import { CategoryActions, CategoryDialog } from "@/components/dashboard/manage-ui";
import { ColorDot, Money, PageHeader, Panel } from "@/components/dashboard/ui";
import type { CategorySpend } from "@/lib/analytics/core";
import { requireUser } from "@/lib/auth/session";
import { listCategories, type CategoryRow } from "@/lib/data/categories";
import { withUser } from "@/lib/database";
import { formatDate } from "@/lib/dates";
import { formatPercent } from "@/lib/money";
import { getPageFilters } from "@/lib/page-filters";

export const metadata: Metadata = { title: "Categories" };

export default async function CategoriesPage({ searchParams }: PageProps<"/categories">) {
  const user = await requireUser();
  const filters = await getPageFilters(searchParams);
  const categories = await withUser(user.id, (tx) => listCategories(tx, filters.range));
  const expense = categories.filter((c) => c.kind === "EXPENSE");
  const income = categories.filter((c) => c.kind === "INCOME");
  const totalSpend = expense.reduce((s, c) => s + c.periodAmount, 0);
  const totalIncome = income.reduce((s, c) => s + c.periodAmount, 0);

  const breakdown: CategorySpend[] = expense
    .filter((c) => c.periodAmount !== 0)
    .map((c) => ({
      categoryId: c.id,
      name: c.name,
      color: c.color,
      gross: c.periodAmount,
      refunds: 0,
      amount: c.periodAmount,
      share: totalSpend > 0 ? (c.periodAmount / totalSpend) * 100 : null,
      count: c.transactionCount,
    }))
    .sort((a, b) => b.amount - a.amount);

  return (
    <>
      <PageHeader
        title="Categories"
        description={`${filters.label}: ${formatDate(filters.range.from)} – ${formatDate(filters.range.to)}`}
        actions={<CategoryDialog />}
      />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <CategoryDonut data={breakdown} title="Expense distribution" />
        </div>
        <div className="space-y-5 lg:col-span-3">
          <CategoryTable title="Expense categories" rows={expense} total={totalSpend} siblings={expense} />
          <CategoryTable title="Income categories" rows={income} total={totalIncome} siblings={income} />
        </div>
      </div>
    </>
  );
}

function CategoryTable({ title, rows, total, siblings }: { title: string; rows: CategoryRow[]; total: number; siblings: CategoryRow[] }) {
  const sorted = [...rows].sort((a, b) => b.periodAmount - a.periodAmount || a.name.localeCompare(b.name));
  return (
    <Panel title={title} description="Amounts are for the selected period and net of refunds. Transaction counts are all-time.">
      <div className="relative overflow-x-auto">
        <table className="w-full min-w-[460px] text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th scope="col" className="py-2 pr-3 font-medium">Category</th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">Period amount</th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">Share</th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">Transactions</th>
              <th scope="col" className="w-10 py-2">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((c) => (
              <tr key={c.id} className="border-b last:border-0">
                <th scope="row" className="py-2 pr-3 text-left font-normal">
                  <span className="inline-flex items-center gap-2">
                    <ColorDot color={c.color} />
                    <span className="font-medium">{c.name}</span>
                  </span>
                </th>
                <td className="py-2 pr-3 text-right">
                  <Money paise={c.periodAmount} whole />
                </td>
                <td className="tabular py-2 pr-3 text-right text-muted-foreground">{total > 0 ? formatPercent((c.periodAmount / total) * 100) : "—"}</td>
                <td className="tabular py-2 pr-3 text-right text-muted-foreground">{c.transactionCount}</td>
                <td className="py-1 text-right">
                  <CategoryActions
                    category={{ id: c.id, name: c.name, kind: c.kind, color: c.color, icon: c.icon, transactionCount: c.transactionCount }}
                    siblings={siblings.filter((s) => s.id !== c.id).map((s) => ({ id: s.id, name: s.name }))}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
