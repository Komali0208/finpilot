import { NextResponse } from "next/server";
import { authed } from "@/lib/api";
import { withUser } from "@/lib/database";
import { loadDemoData } from "@/lib/demo/seed";
import { AppError } from "@/lib/errors";

/** Restores the demo profile's data. Only the demo account can do this. */
export const POST = authed(async (_req, { user }) => {
  if (!user.isDemo) throw new AppError(403, "Only the demo profile can be reset.");
  const result = await withUser(user.id, (tx) => loadDemoData(tx, user.id), { timeout: 60_000 });
  return NextResponse.json({ ok: true, transactions: result.transactions, transfers: result.transfers });
});
