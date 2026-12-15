// Creates .env from .env.example with freshly generated role passwords.
// Refuses to overwrite an existing .env.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

if (existsSync(".env")) {
  console.log(".env already exists; leaving it unchanged.");
  process.exit(0);
}

const secret = () => randomBytes(24).toString("base64url");
const owner = secret();
const app = secret();

const env = readFileSync(".env.example", "utf8")
  .replaceAll("change-me-owner-password", owner)
  .replaceAll("change-me-app-password", app);

writeFileSync(".env", env, "utf8");
console.log("Created .env with new random passwords for finpilot_owner and finpilot_app.");
