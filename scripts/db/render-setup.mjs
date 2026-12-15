// Renders scripts/db/setup.template.sql into scripts/db/setup.local.sql using
// the role passwords found in DATABASE_URL and MIGRATION_DATABASE_URL.
// setup.local.sql contains secrets and is git-ignored.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import "dotenv/config";

const here = dirname(fileURLToPath(import.meta.url));

function passwordFor(envName, expectedUser) {
  const raw = process.env[envName];
  if (!raw) throw new Error(`${envName} is not set. Copy .env.example to .env first.`);
  const url = new URL(raw);
  if (decodeURIComponent(url.username) !== expectedUser) {
    throw new Error(`${envName} must connect as ${expectedUser}, found ${url.username}.`);
  }
  const password = decodeURIComponent(url.password);
  if (!password || password.startsWith("change-me")) {
    throw new Error(`${envName} still has a placeholder password. Run \`npm run env:init\` or set one.`);
  }
  if (password.includes("'")) throw new Error(`${envName} password must not contain a single quote.`);
  return password;
}

const sql = readFileSync(join(here, "setup.template.sql"), "utf8")
  .replace("__OWNER_PASSWORD__", passwordFor("MIGRATION_DATABASE_URL", "finpilot_owner"))
  .replace("__APP_PASSWORD__", passwordFor("DATABASE_URL", "finpilot_app"));

const out = join(here, "setup.local.sql");
writeFileSync(out, sql, "utf8");
console.log(`Wrote ${out}`);
console.log("Run it once as a PostgreSQL superuser, for example:");
console.log('  & "C:\\Program Files\\PostgreSQL\\18\\bin\\psql.exe" -U postgres -h localhost -d postgres -f scripts\\db\\setup.local.sql');
