import { NextResponse } from "next/server";
import { z } from "zod";
import { authed, readJson } from "@/lib/api";
import { deleteEntry, getTransaction, updateEntry } from "@/lib/data/transactions";
import { withUser } from "@/lib/database";
import { transactionInput } from "@/lib/validation/schemas";

const id = z.string().uuid();

export const GET = authed<{ id: string }>(async (_req, { params, user }) => {
  const txId = id.parse((await params).id);
  return NextResponse.json(await withUser(user.id, (tx) => getTransaction(tx, txId)));
});

export const PATCH = authed<{ id: string }>(async (req, { params, user }) => {
  const txId = id.parse((await params).id);
  const input = transactionInput.parse(await readJson(req));
  const newId = await withUser(user.id, (tx) => updateEntry(tx, user.id, txId, input));
  return NextResponse.json({ id: newId });
});

export const DELETE = authed<{ id: string }>(async (_req, { params, user }) => {
  const txId = id.parse((await params).id);
  await withUser(user.id, (tx) => deleteEntry(tx, txId));
  return new NextResponse(null, { status: 204 });
});
