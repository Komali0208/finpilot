import { NextResponse } from "next/server";
import { publicRoute } from "@/lib/api";
import { startSession } from "@/lib/auth/session";
import { prisma } from "@/lib/database";
import { ensureDemoUser, seedDemoUser } from "@/lib/demo/seed";

/** One-click demo login. Creates and loads the fictional demo profile on first use. */
export const POST = publicRoute(async () => {
  const { userId, created } = await ensureDemoUser(prisma);
  if (created) await seedDemoUser(prisma);
  await startSession(userId);
  return NextResponse.json({ ok: true });
});
