import { NextResponse } from "next/server";
import { publicRoute, readJson } from "@/lib/api";
import { EmailTakenError, registerUser } from "@/lib/auth/service";
import { startSession } from "@/lib/auth/session";
import { prisma } from "@/lib/database";
import { AppError } from "@/lib/errors";
import { registerInput } from "@/lib/validation/schemas";

export const POST = publicRoute(async (req) => {
  const input = registerInput.parse(await readJson(req));
  try {
    const userId = await registerUser(prisma, input);
    await startSession(userId);
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    if (error instanceof EmailTakenError) {
      throw new AppError(409, error.message, { email: error.message });
    }
    throw error;
  }
});
