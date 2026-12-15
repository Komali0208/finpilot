import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
import { DemoReset, PreferencesForm, ProfileForm } from "@/components/dashboard/settings-ui";
import { PageHeader, Panel } from "@/components/dashboard/ui";
import { requireUser } from "@/lib/auth/session";
import { withUser } from "@/lib/database";
import { formatDate, toISODate } from "@/lib/dates";
import { getPageFilters } from "@/lib/page-filters";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUser();
  const filters = await getPageFilters(Promise.resolve({}));
  const meta = await withUser(user.id, async (tx) => ({
    user: await tx.user.findUniqueOrThrow({ where: { id: user.id }, select: { createdAt: true } }),
    sessions: await tx.session.count(),
    transactions: await tx.transaction.count(),
  }));

  return (
    <>
      <PageHeader title="Settings" description="Profile, preferences and data." />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Panel title="Profile" description={`Signed in as ${user.email} · member since ${formatDate(toISODate(meta.user.createdAt))}`}>
            <ProfileForm initial={{ name: user.name, occupation: user.occupation, city: user.city }} />
          </Panel>
          <Panel title="Preferences">
            <PreferencesForm defaultRange={filters.preset} />
          </Panel>
          {user.isDemo ? (
            <Panel title="Demo data" description="This is the fictional demo profile. Every record here is generated sample data.">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground">{meta.transactions} transaction records, including both legs of each transfer.</p>
                <DemoReset />
              </div>
            </Panel>
          ) : null}
        </div>
        <Panel title="Privacy and security">
          <ul className="space-y-3 text-sm text-muted-foreground">
            <li className="flex gap-2">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-positive" aria-hidden />
              Your records live in a local PostgreSQL database. Row-level security policies only return rows whose owner matches the signed-in user, enforced by the database itself.
            </li>
            <li className="flex gap-2">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-positive" aria-hidden />
              Passwords are hashed with scrypt. Sessions use random tokens; only their SHA-256 hash is stored.
            </li>
            <li className="flex gap-2">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-positive" aria-hidden />
              {meta.sessions} active session{meta.sessions === 1 ? "" : "s"} on this account.
            </li>
          </ul>
        </Panel>
      </div>
    </>
  );
}
