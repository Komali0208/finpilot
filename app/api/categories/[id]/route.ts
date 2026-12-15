import { NextResponse } from "next/server";
import { z } from "zod";
import { authed, readJson } from "@/lib/api";
import { deleteCategory, updateCategory } from "@/lib/data/categories";
import { withUser } from "@/lib/database";
import { categoryInput } from "@/lib/validation/schemas";

const id = z.string().uuid();

export const PATCH = authed<{ id: string }>(async (req, { params, user }) => {
  const categoryId = id.parse((await params).id);
  const input = categoryInput.parse(await readJson(req));
  return NextResponse.json(await withUser(user.id, (tx) => updateCategory(tx, categoryId, input)));
});

/** DELETE /api/categories/:id?reassignTo=<categoryId> */
export const DELETE = authed<{ id: string }>(async (req, { params, user }) => {
  const categoryId = id.parse((await params).id);
  const reassign = req.nextUrl.searchParams.get("reassignTo");
  const reassignTo = reassign ? id.parse(reassign) : null;
  await withUser(user.id, (tx) => deleteCategory(tx, categoryId, reassignTo));
  return new NextResponse(null, { status: 204 });
});
