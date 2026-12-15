import { cookies } from "next/headers";
import { Suspense } from "react";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { TopBar } from "@/components/layout/top-bar";
import { ReferenceDataProvider } from "@/components/dashboard/reference-data";
import { TransactionDialogProvider } from "@/components/forms/transaction-dialog";
import { requireUser } from "@/lib/auth/session";
import { withUser } from "@/lib/database";
import { DEFAULT_PRESET, RANGE_PRESETS, type RangePreset } from "@/lib/filters";
import { DEFAULT_RANGE_COOKIE } from "@/lib/page-filters";

export default async function DashboardLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const [accounts, categories] = await withUser(user.id, (tx) =>
    Promise.all([
      tx.account.findMany({
        select: { id: true, name: true, type: true, color: true, isArchived: true },
        orderBy: [{ isArchived: "asc" }, { createdAt: "asc" }],
      }),
      tx.category.findMany({ select: { id: true, name: true, kind: true, color: true }, orderBy: { name: "asc" } }),
    ]),
  );
  const store = await cookies();
  const saved = store.get(DEFAULT_RANGE_COOKIE)?.value;
  const defaultPreset = (RANGE_PRESETS.some((p) => p.id === saved && saved !== "custom") ? saved : DEFAULT_PRESET) as RangePreset;
  const sidebarOpen = store.get("sidebar_state")?.value !== "false";

  return (
    <ReferenceDataProvider value={{ accounts, categories, user: { name: user.name, email: user.email, isDemo: user.isDemo } }}>
      <TransactionDialogProvider>
        <SidebarProvider defaultOpen={sidebarOpen}>
          <a href="#main" className="sr-only z-50 rounded-md bg-card px-3 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
            Skip to content
          </a>
          <AppSidebar />
          <SidebarInset className="min-w-0 bg-background">
            <Suspense>
              <TopBar defaultPreset={defaultPreset} />
            </Suspense>
            <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
              {children}
            </main>
          </SidebarInset>
        </SidebarProvider>
      </TransactionDialogProvider>
    </ReferenceDataProvider>
  );
}
