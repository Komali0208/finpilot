import { NextResponse } from "next/server";
import { publicRoute } from "@/lib/api";
import { endSession } from "@/lib/auth/session";

export const POST = publicRoute(async () => {
  await endSession();
  return NextResponse.json({ ok: true });
});
