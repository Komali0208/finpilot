import { NextResponse } from "next/server";
import { authed, readJson } from "@/lib/api";
import { withUser } from "@/lib/database";
import { profileInput } from "@/lib/validation/schemas";

export const PATCH = authed(async (req, { user }) => {
  const input = profileInput.parse(await readJson(req));
  await withUser(user.id, (tx) => tx.user.update({ where: { id: user.id }, data: input }));
  return NextResponse.json({ ok: true });
});
