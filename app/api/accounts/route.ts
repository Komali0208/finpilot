import { NextResponse } from "next/server";
import { authed, readJson } from "@/lib/api";
import { createAccount, loadAccounts } from "@/lib/data/accounts";
import { withUser } from "@/lib/database";
import { accountInput } from "@/lib/validation/schemas";

export const GET = authed(async (_req, { user }) => {
  return NextResponse.json(await withUser(user.id, (tx) => loadAccounts(tx)));
});

export const POST = authed(async (req, { user }) => {
  const input = accountInput.parse(await readJson(req));
  const created = await withUser(user.id, (tx) => createAccount(tx, user.id, input));
  return NextResponse.json(created, { status: 201 });
});
