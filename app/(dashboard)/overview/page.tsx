import type { Metadata } from "next";
import Link from "next/link";
import { PiggyBank, Receipt, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { BalanceHistoryChart, CategoryDonut, IncomeExpenseChart, SavingsTrendChart } from "@/components/charts/charts";
import { AddTransactionButton } from "@/components/dashboard/add-button";
import { FilterBar } from "@/components/dashboard/filter-bar";
import { InsightsPanel, RecentTransactions, TopCategories } from "@/components/dashboard/lists";
import { ChangeBadge, EmptyState, KpiCard, Money, PageHeader } from "@/components/dashboard/ui";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/session";
import { loadDashboard } from "@/lib/data/dashboard";
import { withUser } from "@/lib/database";
import { formatDate } from "@/lib/dates";
import { formatPercent } from "@/lib/money";
import { getPageFilters } from "@/lib/page-filters";

export const metadata: Metadata = { title: "Overview" };

export default async function OverviewPage({ searchParams }: PageProps<"/overview">) {
  const user = await requireUser();
  const filters = await getPageFilters(searchParams);
  const data = await withUser(user.id, (tx) => loadDashboard(tx, filters));
  const firstName = user.name.split(" ")[0];

  if (data.accounts.length === 0) {
    return (
      <>
        <PageHeader title={`Welcome, ${firstName}`} description="Let's set up FinPilot." />
        <EmptyState
          icon={<Wallet />}
          title="Add your first account"
          description="Accounts hold your balances: a salary account, savings, cash or a wallet. Then record transactions against them."
          action={
            <Link href="/accounts" className={buttonVariants()}>
              Go to accounts
            </Link>
          }
        />
      </>
    );
  }

  const { summary, changes } = data;
  const accountsInScope = filters.accountId ? data.accounts.filter((a) => a.id === filters.accountId) : data.accounts;

  return (
    <>
      <PageHeader
        title={`Hello, ${firstName}`}
        description={`${formatDate(data.range.from)} – ${formatDate(data.range.to)}, compared with ${formatDate(data.previous.from)} – ${formatDate(data.previous.to)}.`}
      />
      <FilterBar label={data.label} />

      {!data.hasAnyData ? (
        <EmptyState
          icon={<Receipt />}
          title="No transactions yet"
          description="Record income, spending, refunds and transfers to see your KPIs, charts and insights here."
          action={<AddTransactionButton label="Add your first transaction" />}
        />
      ) : (
        <div className="space-y-5">
          <section aria-label="Key figures" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <KpiCard
              testId="kpi-balance"
              label={filters.accountId ? "Account balance" : "Total balance"}
              icon={<Wallet />}
              value={<Money paise={data.totalBalance} />}
              footer={<ChangeBadge change={changes.balance} goodWhen="up" />}
            />
            <KpiCard
              testId="kpi-income"
              label="Total income"
              icon={<TrendingUp />}
              value={<Money paise={summary.income} />}
              footer={<ChangeBadge change={changes.income} goodWhen="up" hasPrevious={data.hasPreviousData} />}
            />
            <KpiCard
              testId="kpi-expenditure"
              label="Total expenditure"
              icon={<TrendingDown />}
              value={<Money paise={summary.netExpenditure} />}
              footer={<ChangeBadge change={changes.expenditure} goodWhen="down" hasPrevious={data.hasPreviousData} />}
            />
            <KpiCard
              testId="kpi-net"
              label="Net cash flow"
              icon={<Receipt />}
              value={<Money paise={summary.netCashFlow} signed />}
              footer={<ChangeBadge change={changes.netCashFlow} goodWhen="up" hasPrevious={data.hasPreviousData} />}
            />
            <KpiCard
              testId="kpi-savings-rate"
              label="Savings rate"
              icon={<PiggyBank />}
              value={summary.savingsRate === null ? <span className="text-muted-foreground">No income</span> : formatPercent(summary.savingsRate)}
              footer={<ChangeBadge points={changes.savingsRatePoints} goodWhen="up" hasPrevious={data.hasPreviousData} />}
            />
          </section>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
            <div className="lg:col-span-3">
              <IncomeExpenseChart data={data.monthly} />
            </div>
            <div className="lg:col-span-2">
              <CategoryDonut data={data.breakdown} />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <BalanceHistoryChart data={data.balanceHistory} accounts={accountsInScope} />
            <SavingsTrendChart data={data.monthly} />
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <InsightsPanel insights={data.insights.slice(0, 5)} />
            <TopCategories data={data.breakdown} />
            <RecentTransactions rows={data.recent} />
          </div>
          {filters.categoryId ? (
            <p className="text-xs text-muted-foreground">
              Balances are account-level, so the balance chart and total balance ignore the category filter.
            </p>
          ) : null}
        </div>
      )}
    </>
  );
}
