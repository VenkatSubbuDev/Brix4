import { expect, test } from "@playwright/test";

// Pages anyone can open. These need no account, so they also run in CI.

test("landing page explains the product and links to sign-up", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("CRM for property brokers");
  await expect(page.getByRole("link", { name: "Start free" }).first()).toBeVisible();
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
