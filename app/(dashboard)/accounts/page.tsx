import type { Metadata } from "next";
import { Wallet } from "lucide-react";
import { BalanceHistoryChart } from "@/components/charts/charts";
import { AccountActions, AccountDialog } from "@/components/dashboard/manage-ui";
import { EmptyState, Money, PageHeader } from "@/components/dashboard/ui";
import { requireUser } from "@/lib/auth/session";
import { loadAccounts } from "@/lib/data/accounts";
import { withUser } from "@/lib/database";
import { formatDate } from "@/lib/dates";
import { ACCOUNT_TYPE_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Accounts" };

export default async function AccountsPage() {
  const user = await requireUser();
  const data = await withUser(user.id, (tx) => loadAccounts(tx));
  const active = data.accounts.filter((a) => !a.isArchived);

  return (
    <>
      <PageHeader
        title="Accounts"
        description={
          <>
            Balances as of {formatDate(data.asOf)}. Total: <Money paise={data.totalBalance} className="font-semibold text-foreground" />
          </>
        }
        actions={<AccountDialog />}
      />
      {data.accounts.length === 0 ? (
        <EmptyState icon={<Wallet />} title="No accounts yet" description="Add a bank account, savings account, cash wallet or digital wallet to start tracking balances." action={<AccountDialog />} />
      ) : (
        <div className="space-y-5">
          <section aria-label="Accounts" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {data.accounts.map((a) => (
              <article key={a.id} className={cn("relative overflow-hidden rounded-xl border bg-card p-4", a.isArchived && "opacity-70")} data-testid="account-card">
                <span aria-hidden className="absolute inset-y-0 left-0 w-1" style={{ backgroundColor: a.color }} />
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="truncate font-semibold">{a.name}</h2>
                    <p className="truncate text-xs text-muted-foreground">
                      {ACCOUNT_TYPE_LABEL[a.type]}
                      {a.institution ? ` · ${a.institution}` : ""}
                      {a.isArchived ? " · Archived" : ""}
                    </p>
                  </div>
                  <AccountActions
                    account={{ id: a.id, name: a.name, type: a.type, institution: a.institution, openingBalance: a.openingBalance, color: a.color, isArchived: a.isArchived }}
                    transactionCount={a.transactionCount}
                  />
                </div>
                <p className="mt-3 text-2xl font-semibold tracking-tight" data-testid="account-balance">
                  <Money paise={a.balance} />
                </p>
                <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <dt className="text-muted-foreground">Opening</dt>
                    <dd className="mt-0.5 font-medium">
                      <Money paise={a.openingBalance} whole />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Money in</dt>
                    <dd className="mt-0.5 font-medium text-positive">
                      <Money paise={a.inflow} whole />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Money out</dt>
                    <dd className="mt-0.5 font-medium">
                      <Money paise={a.outflow} whole />
                    </dd>
                  </div>
                </dl>
                <p className="mt-3 text-xs text-muted-foreground">
                  {a.transactionCount} transactions{a.lastActivity ? ` · last on ${formatDate(a.lastActivity)}` : ""}
                </p>
              </article>
            ))}
          </section>
          {active.length ? (
            <BalanceHistoryChart
              title="Balance history, last 12 months"
              data={data.history}
              accounts={active.map((a) => ({ id: a.id, name: a.name, color: a.color }))}
            />
          ) : null}
          <p className="text-xs text-muted-foreground">
            Balance = opening balance + income + refunds + transfers in − expenses − transfers out. Transfers move money between your
            accounts without counting as income or spending.
          </p>
        </div>
      )}
    </>
  );
}
