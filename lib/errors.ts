import { Prisma } from "@prisma/client";
import { ZodError } from "zod";

/** An error whose message is safe to show to the user. */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly fieldErrors?: Record<string, string>,
  ) {
    super(message);
  }
}

export function notFound(what = "Record") {
  return new AppError(404, `${what} not found.`);
}

export function zodFieldErrors(error: ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "form";
    out[key] ??= issue.message;
  }
  return out;
}

/** Maps database and validation errors to a status code and a safe message. */
export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (error instanceof ZodError) return new AppError(422, "Please correct the highlighted fields.", zodFieldErrors(error));
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") return new AppError(409, "A record with this name already exists.");
    if (error.code === "P2003") return new AppError(409, "This record is still referenced by other records.");
    if (error.code === "P2025") return new AppError(404, "Record not found.");
  }
  const message = error instanceof Error ? error.message : "";
  // CHECK constraints and trigger exceptions raised by PostgreSQL.
  if (/check constraint|check_violation|23514|require an? (income|expense) category/i.test(message)) {
    return new AppError(422, "The database rejected this record because it failed validation.");
  }
  if (/row-level security/i.test(message)) return new AppError(403, "You do not have access to this record.");
  return new AppError(500, "Something went wrong. Please try again.");
}
