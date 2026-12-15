import { resetTestDatabase } from "../../scripts/db/reset-test-db";

export default async function setup() {
  await resetTestDatabase();
}
