import { expect, test, type Page } from "@playwright/test";

const uniqueEmail = () => `e2e.${Date.now()}.${Math.floor(Math.random() * 1e6)}@example.test`;

async function loginDemo(page: Page) {
  await page.goto("/login");
  await page.getByRole("button", { name: "Explore the demo profile" }).click();
  await expect(page).toHaveURL(/\/overview/);
  await expect(page.getByRole("heading", { name: "Hello, Aditi" })).toBeVisible();
}

test.describe("authentication", () => {
  test("protects dashboard routes", async ({ page }) => {
    await page.goto("/analytics");
    await expect(page).toHaveURL(/\/login\?next=%2Fanalytics/);
    const res = await page.request.get("/api/analytics");
    expect(res.status()).toBe(401);
  });

  test("register, see an empty dashboard, log out and log back in", async ({ page }) => {
    const email = uniqueEmail();
    await page.goto("/register");
    await page.getByLabel("Full name").fill("Priya Test");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill("short");
    await page.getByLabel("Confirm password").fill("short");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("Use at least 10 characters.")).toBeVisible();

    await page.getByLabel("Password", { exact: true }).fill("finpilot-test-2026");
    await page.getByLabel("Confirm password").fill("finpilot-test-2026");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/overview/);
    await expect(page.getByText("Add your first account")).toBeVisible();

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);

    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("wrong-password-1");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.getByText("Incorrect email or password.")).toBeVisible();

    await page.getByLabel("Password").fill("finpilot-test-2026");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/overview/);
  });

  test("a new user's account flow: create an account, then a transaction", async ({ page }) => {
    await page.goto("/register");
    await page.getByLabel("Full name").fill("Fresh User");
    await page.getByLabel("Email").fill(uniqueEmail());
    await page.getByLabel("Password", { exact: true }).fill("finpilot-test-2026");
    await page.getByLabel("Confirm password").fill("finpilot-test-2026");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/overview/);

    await page.goto("/accounts");
    await page.getByRole("button", { name: "Add account" }).first().click();
    await page.getByLabel("Account name").fill("Everyday Bank");
    await page.getByLabel("Opening balance (₹)").fill("25,000");
    await page.getByRole("dialog").getByRole("button", { name: "Add account" }).click();
    await expect(page.getByTestId("account-balance")).toHaveText("₹25,000.00");

    await page.goto("/overview");
    await expect(page.getByText("No transactions yet")).toBeVisible();
    await page.getByRole("button", { name: "Add your first transaction" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Amount (₹)").fill("1500");
    await dialog.getByLabel("Description").fill("Groceries at DMart");
    await dialog.getByLabel("Category").selectOption({ label: "Groceries" });
    await dialog.getByRole("button", { name: "Add transaction" }).click();
    await expect(page.getByTestId("kpi-expenditure")).toContainText("₹1,500.00");
    await expect(page.getByTestId("kpi-balance")).toContainText("₹23,500.00");
    await expect(page.getByTestId("kpi-savings-rate")).toContainText("No income");
  });
});

test.describe("demo profile", () => {
  test.beforeEach(async ({ page }) => {
    await loginDemo(page);
  });

  test("overview shows KPIs, charts and insights from the database", async ({ page }) => {
    for (const id of ["kpi-balance", "kpi-income", "kpi-expenditure", "kpi-net", "kpi-savings-rate"]) {
      await expect(page.getByTestId(id)).toContainText(/₹|%/);
    }
    await expect(page.getByRole("heading", { name: "Income vs expenditure" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Spending by category" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Account balance history" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Monthly savings" })).toBeVisible();
    await expect(page.getByTestId("insight").first()).toBeVisible();
    await expect(page.locator(".recharts-surface").first()).toBeVisible();
  });

  test("date range and filters update the figures", async ({ page }) => {
    const income6m = await page.getByTestId("kpi-income").innerText();
    await page.getByLabel("Date range").selectOption("12m");
    await expect(page).toHaveURL(/range=12m/);
    await expect(page.getByTestId("kpi-income")).not.toHaveText(income6m);

    const expenditureAll = await page.getByTestId("kpi-expenditure").innerText();
    await page.locator("#filter-category").selectOption({ label: "Groceries" });
    await expect(page).toHaveURL(/category=/);
    await expect(page.getByTestId("kpi-expenditure")).not.toHaveText(expenditureAll);
    await expect(page.getByTestId("kpi-income")).toContainText("₹0.00");

    await page.locator("#filter-account").selectOption({ label: "Cash Wallet" });
    await expect(page.getByTestId("kpi-balance")).toContainText("Account balance");

    // Chart table view is available for accessibility.
    await page.getByRole("button", { name: "Show table" }).first().click();
    await expect(page.getByRole("columnheader", { name: "Income" }).first()).toBeVisible();
  });

  test("custom date range", async ({ page }) => {
    await page.getByLabel("Date range").selectOption("custom");
    await page.getByLabel("From date").fill("2026-11-01");
    await page.getByLabel("To date").fill("2026-11-30");
    await page.getByRole("button", { name: "Apply" }).click();
    await expect(page).toHaveURL(/range=custom&from=2026-11-01&to=2026-11-30/);
    await expect(page.getByText("1 Nov 2026 – 30 Nov 2026").first()).toBeVisible();
  });

  test("create, edit and delete a transaction and a transfer", async ({ page }) => {
    await page.goto("/transactions?range=this-month");
    const openDialog = () => page.locator("header").getByRole("button", { name: "Add transaction" }).click();

    await openDialog();
    let dialog = page.getByRole("dialog");
    await dialog.getByLabel("Amount (₹)").fill("2,345.67");
    await dialog.getByLabel("Description").fill("E2E concert tickets");
    await dialog.getByLabel("Category").selectOption({ label: "Entertainment" });
    await dialog.getByRole("button", { name: "Add transaction" }).click();
    const row = page.getByRole("row", { name: /E2E concert tickets/ });
    await expect(row).toContainText("−₹2,345.67");

    await row.getByRole("button", { name: /Actions for/ }).click();
    await page.getByRole("menuitem", { name: "Edit" }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByLabel("Amount (₹)").fill("2000");
    await dialog.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Transaction updated")).toBeVisible();
    await expect(page.getByRole("row", { name: /E2E concert tickets/ })).toContainText("−₹2,000.00");

    await page.getByRole("row", { name: /E2E concert tickets/ }).getByRole("button", { name: /Actions for/ }).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
    // While the confirm dialog is open the table is hidden from role queries, so wait
    // for the server-confirmed toast and the dialog to close before checking the row.
    await expect(page.getByText("Transaction deleted")).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByText("E2E concert tickets")).toHaveCount(0);

    // A transfer changes balances but not income or spending.
    await page.goto("/overview?range=this-month");
    const income = await page.getByTestId("kpi-income").textContent();
    const spend = await page.getByTestId("kpi-expenditure").textContent();
    const total = await page.getByTestId("kpi-balance").textContent();
    await openDialog();
    dialog = page.getByRole("dialog");
    await dialog.getByRole("radio", { name: "Transfer" }).click();
    await dialog.getByLabel("Amount (₹)").fill("5000");
    const transferName = `E2E move to savings ${Date.now()}`;
    await dialog.getByLabel("Description").fill(transferName);
    await dialog.getByLabel("From account").selectOption({ label: "Salary Account" });
    await dialog.getByLabel("To account").selectOption({ label: "Savings Account" });
    await dialog.getByRole("button", { name: "Add transaction" }).click();
    await expect(page.getByText("Transaction added")).toBeVisible();
    await expect(page.getByTestId("kpi-income")).toHaveText(income!);
    await expect(page.getByTestId("kpi-expenditure")).toHaveText(spend!);
    await expect(page.getByTestId("kpi-balance")).toHaveText(total!);
    await expect(page.getByText(transferName)).toBeVisible();
  });

  test("search, sort, paginate and export CSV", async ({ page }) => {
    await page.goto("/transactions?range=12m");
    await expect(page.getByText(/Showing 1–25 of \d+/)).toBeVisible();
    await page.getByRole("link", { name: "Next" }).click();
    await expect(page).toHaveURL(/page=2/);

    await page.getByLabel("Search descriptions and notes").fill("swiggy");
    await expect(page).toHaveURL(/q=swiggy/);
    const descriptions = page.getByTestId("transactions-table").locator("tbody tr");
    await expect(descriptions.first()).toContainText("Swiggy");

    await page.getByRole("link", { name: /Sort by Amount/ }).click();
    await expect(page).toHaveURL(/sort=amount/);

    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("link", { name: "Export CSV" }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^finpilot-transactions-\d{4}-\d{2}-\d{2}\.csv$/);
    const text = await (await download.createReadStream()).toArray().then((chunks) => Buffer.concat(chunks).toString("utf8"));
    const lines = text.replace(/^﻿/, "").trim().split("\r\n");
    expect(lines[0]).toContain("Date,Description,Type,Amount (INR)");
    expect(lines.length).toBeGreaterThan(5);
    expect(lines.slice(1).every((l) => /swiggy/i.test(l))).toBe(true);
  });

  test("analytics, accounts, categories and settings pages", async ({ page }) => {
    await page.goto("/analytics");
    await expect(page.getByTestId("period-comparison")).toContainText("Net cash flow");
    await expect(page.getByTestId("monthly-table")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Unusual increases" })).toBeVisible();

    await page.goto("/accounts");
    await expect(page.getByTestId("account-card")).toHaveCount(3);

    await page.goto("/categories");
    await expect(page.getByRole("heading", { name: "Expense categories" })).toBeVisible();

    await page.goto("/settings");
    await page.getByRole("button", { name: "Reset demo data" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Reset" }).click();
    await expect(page.getByText(/Demo data restored/)).toBeVisible();
  });

  test("another user cannot open the demo user's transaction", async ({ page, browser }) => {
    await page.goto("/transactions?range=12m");
    const first = page.getByTestId("transactions-table").locator("tbody tr").first();
    await first.getByRole("button", { name: /Actions for/ }).click();
    // Grab an id from the API instead of the DOM.
    const list = await page.request.get("/api/transactions?range=12m&pageSize=5");
    const id = (await list.json()).rows[0].id as string;

    const other = await browser.newContext();
    const p2 = await other.newPage();
    await p2.goto("/register");
    await p2.getByLabel("Full name").fill("Intruder");
    await p2.getByLabel("Email").fill(uniqueEmail());
    await p2.getByLabel("Password", { exact: true }).fill("finpilot-test-2026");
    await p2.getByLabel("Confirm password").fill("finpilot-test-2026");
    await p2.getByRole("button", { name: "Create account" }).click();
    await expect(p2).toHaveURL(/\/overview/);
    expect((await p2.request.get(`/api/transactions/${id}`)).status()).toBe(404);
    expect((await p2.request.delete(`/api/transactions/${id}`)).status()).toBe(404);
    await other.close();

    expect((await page.request.get(`/api/transactions/${id}`)).status()).toBe(200);
  });
});
