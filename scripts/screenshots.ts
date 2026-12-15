/**
 * Captures README screenshots of a running FinPilot instance, signed in as the
 * fictional demo profile. Usage:  npm run screenshots -- [baseUrl]
 * (defaults to http://localhost:3410). Writes PNGs to docs/screenshots/.
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Page } from "@playwright/test";

const BASE = process.argv[2] ?? "http://localhost:3410";
const OUT = join(process.cwd(), "docs", "screenshots");
const channel = process.env.CI ? undefined : (process.env.PW_CHANNEL ?? "msedge");

async function settle(page: Page) {
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(900); // let chart animations finish
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ channel });

  const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: "en-IN" });
  const page = await desktop.newPage();

  await page.goto(`${BASE}/login`);
  await settle(page);
  await page.screenshot({ path: join(OUT, "login.png") });

  await page.getByRole("button", { name: "Explore the demo profile" }).click();
  await page.waitForURL(/\/overview/);

  const shots: [string, string, boolean][] = [
    ["overview", "/overview", true],
    ["transactions", "/transactions", false],
    ["analytics", "/analytics", true],
    ["accounts", "/accounts", false],
    ["categories", "/categories", false],
    ["settings", "/settings", false],
  ];
  for (const [name, path, full] of shots) {
    await page.goto(`${BASE}${path}`);
    await settle(page);
    if (full) {
      // Grow the viewport to the page height so the fixed sidebar spans the whole image.
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      await page.setViewportSize({ width: 1440, height });
      await settle(page);
    }
    await page.screenshot({ path: join(OUT, `${name}.png`) });
    await page.setViewportSize({ width: 1440, height: 900 });
    console.log(`saved ${name}.png`);
  }

  await page.goto(`${BASE}/transactions`);
  await settle(page);
  await page.locator("header").getByRole("button", { name: "Add transaction" }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(OUT, "add-transaction.png") });

  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "en-IN" });
  await mobile.addCookies(await desktop.cookies());
  const m = await mobile.newPage();
  await m.goto(`${BASE}/overview`);
  await settle(m);
  await m.screenshot({ path: join(OUT, "mobile-overview.png") });
  console.log("saved mobile-overview.png");

  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
