import { expect, test } from "@playwright/test";

// Pages anyone can open. These need no account, so they also run in CI.

test("portal home page has a property search", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Find your next home");
  await expect(page.getByRole("search")).toBeVisible();
  await page.getByRole("search").getByPlaceholder("City").fill("bangalore");
  await page.getByRole("search").getByRole("button", { name: "Search" }).click();
  await expect(page).toHaveURL(/\/explore\?.*city=bangalore/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("in Bengaluru");
});

test("home value page asks for the area before giving a range", async ({ page }) => {
  await page.goto("/estimate");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("What is my home worth");
  await page.getByLabel("City").fill("Pune");
  await page.getByRole("button", { name: "See the range" }).click();
  await expect(page.getByText("Enter the area in sq ft")).toBeVisible();
});

test("broker landing page explains the product and links to sign-up", async ({ page }) => {
  await page.goto("/agents");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("CRM for property brokers");
  await expect(page.getByRole("link", { name: "Start free" }).first()).toBeVisible();
});

test("unknown portal listing shows not found", async ({ page }) => {
  const res = await page.goto("/property/00000000-0000-4000-8000-000000000000");
  expect(res?.status()).toBe(404);
});

test("register page offers Google sign-up", async ({ page }) => {
  await page.goto("/register");
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
});

test("login page offers email and Google sign-in", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Log in to Brix4" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
});

test("dashboard sends signed-out visitors to login", async ({ page }) => {
  await page.goto("/dashboard/leads");
  await expect(page).toHaveURL(/\/login/);
});

test("unknown agent site shows not found", async ({ page }) => {
  const res = await page.goto("/b/no-such-agent-xyz");
  expect(res?.status()).toBe(404);
});

test("compare asks signed-out visitors to sign in, then comes back", async ({ page }) => {
  await page.goto("/compare");
  const link = page.getByRole("link", { name: "Sign in to continue" });
  await expect(link).toHaveAttribute("href", /\/account\/login\?next=%2Fcompare/);
});
