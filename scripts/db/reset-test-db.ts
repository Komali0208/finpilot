import "dotenv/config";
import { execSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";

/**
 * Recreates the test database schema from the migrations. Only ever touches
 * TEST_* URLs, and refuses to run against a database not named *_test.
 */
export async function resetTestDatabase() {
  const appUrl = process.env.TEST_DATABASE_URL;
  const ownerUrl = process.env.TEST_MIGRATION_DATABASE_URL;
  if (!appUrl || !ownerUrl) throw new Error("TEST_DATABASE_URL and TEST_MIGRATION_DATABASE_URL must be set (see .env.example).");
  for (const url of [appUrl, ownerUrl]) {
    if (!new URL(url).pathname.endsWith("_test")) throw new Error(`Refusing to reset a non-test database: ${new URL(url).pathname}`);
  }

  const owner = new PrismaClient({ datasources: { db: { url: ownerUrl } } });
  try {
    await owner.$executeRawUnsafe("DROP SCHEMA IF EXISTS public CASCADE");
    await owner.$executeRawUnsafe("CREATE SCHEMA public");
  } finally {
    await owner.$disconnect();
  }

  execSync("npx prisma migrate deploy", {
    stdio: "pipe",
    env: { ...process.env, DATABASE_URL: appUrl, MIGRATION_DATABASE_URL: ownerUrl },
  });
}

if (process.argv[1]?.endsWith("reset-test-db.ts")) {
  resetTestDatabase()
    .then(() => console.log("Test database reset and migrated."))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
