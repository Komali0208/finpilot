import { expect, test } from "@playwright/test";

test("mobile layout: demo login, sidebar sheet and readable KPIs", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Explore the demo profile" }).click();
  await expect(page).toHaveURL(/\/overview/);
  await expect(page.getByTestId("kpi-balance")).toBeVisible();

  // No horizontal page overflow.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);

  await page.getByRole("button", { name: "Toggle sidebar", exact: true }).click();
  await page.getByRole("link", { name: "Transactions" }).click();
  await expect(page).toHaveURL(/\/transactions/);
  await expect(page.getByRole("heading", { name: "Transactions", level: 1 })).toBeVisible();
});
