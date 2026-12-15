import { redirect } from "next/navigation";
import { BarChart3, Lock, Wallet } from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { getCurrentUser } from "@/lib/auth/session";

export default async function AuthLayout({ children }: LayoutProps<"/">) {
  if (await getCurrentUser()) redirect("/overview");
  return (
    <div className="grid min-h-svh lg:grid-cols-[1.1fr_1fr]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#0f1e3d] p-12 text-white lg:flex">
        <Logo className="[&>span]:text-white" />
        <div className="max-w-md space-y-8">
          <h2 className="text-3xl leading-tight font-semibold">
            Understand where your money goes, month by month.
          </h2>
          <ul className="space-y-5 text-sm text-white/80">
            <li className="flex gap-3">
              <Wallet className="mt-0.5 size-5 text-emerald-300" aria-hidden />
              Income, spending, balances and net cash flow from your own transactions.
            </li>
            <li className="flex gap-3">
              <BarChart3 className="mt-0.5 size-5 text-emerald-300" aria-hidden />
              Category breakdowns, period comparisons and data-driven insights.
            </li>
            <li className="flex gap-3">
              <Lock className="mt-0.5 size-5 text-emerald-300" aria-hidden />
              Stored in local PostgreSQL with row-level security per user.
            </li>
          </ul>
        </div>
        <p className="text-xs text-white/50">Amounts in Indian rupees. Demo data is entirely fictional.</p>
      </aside>
      <main className="flex items-center justify-center px-5 py-12 sm:px-10">
        <div className="w-full max-w-sm">
          <Logo className="mb-10 lg:hidden" />
          {children}
        </div>
      </main>
    </div>
  );
}
