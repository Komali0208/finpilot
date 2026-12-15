import { NextResponse } from "next/server";
import { authed, readJson, searchParamsObject } from "@/lib/api";
import { createEntry, listTransactions } from "@/lib/data/transactions";
import { withUser } from "@/lib/database";
import { getTransactionQuery } from "@/lib/page-filters";
import { transactionInput } from "@/lib/validation/schemas";

export const GET = authed(async (req, { user }) => {
  const query = await getTransactionQuery(searchParamsObject(req));
  const page = await withUser(user.id, (tx) => listTransactions(tx, query));
  return NextResponse.json(page);
});

export const POST = authed(async (req, { user }) => {
  const input = transactionInput.parse(await readJson(req));
  const id = await withUser(user.id, (tx) => createEntry(tx, user.id, input));
  return NextResponse.json({ id }, { status: 201 });
});
