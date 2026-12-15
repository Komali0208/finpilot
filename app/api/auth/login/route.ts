import { NextResponse } from "next/server";
import { publicRoute, readJson } from "@/lib/api";
import { verifyCredentials } from "@/lib/auth/service";
import { startSession } from "@/lib/auth/session";
import { prisma } from "@/lib/database";
import { AppError } from "@/lib/errors";
import { loginInput } from "@/lib/validation/schemas";

export const POST = publicRoute(async (req) => {
  const { email, password } = loginInput.parse(await readJson(req));
  const userId = await verifyCredentials(prisma, email, password);
  // One message for both cases, so the endpoint does not reveal registered emails.
  if (!userId) throw new AppError(401, "Incorrect email or password.");
  await startSession(userId);
  return NextResponse.json({ ok: true });
});
