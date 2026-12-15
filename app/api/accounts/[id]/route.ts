import { NextResponse } from "next/server";
import { z } from "zod";
import { authed, readJson } from "@/lib/api";
import { deleteAccount, updateAccount } from "@/lib/data/accounts";
import { withUser } from "@/lib/database";
import { accountInput } from "@/lib/validation/schemas";

const id = z.string().uuid();

export const PATCH = authed<{ id: string }>(async (req, { params, user }) => {
  const accountId = id.parse((await params).id);
  const input = accountInput.parse(await readJson(req));
  return NextResponse.json(await withUser(user.id, (tx) => updateAccount(tx, accountId, input)));
});

export const DELETE = authed<{ id: string }>(async (_req, { params, user }) => {
  const accountId = id.parse((await params).id);
  await withUser(user.id, (tx) => deleteAccount(tx, accountId));
  return new NextResponse(null, { status: 204 });
});
