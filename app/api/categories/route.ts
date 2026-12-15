import { NextResponse } from "next/server";
import { authed, readJson } from "@/lib/api";
import { createCategory, listCategories } from "@/lib/data/categories";
import { withUser } from "@/lib/database";
import { categoryInput } from "@/lib/validation/schemas";

export const GET = authed(async (_req, { user }) => {
  return NextResponse.json(await withUser(user.id, (tx) => listCategories(tx)));
});

export const POST = authed(async (req, { user }) => {
  const input = categoryInput.parse(await readJson(req));
  const created = await withUser(user.id, (tx) => createCategory(tx, user.id, input));
  return NextResponse.json(created, { status: 201 });
});
