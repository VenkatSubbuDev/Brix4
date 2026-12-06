import { expect, test, type Page } from "@playwright/test";

// A broker's day, end to end, against the real Supabase project in .env.local.
// Needs a test account: set E2E_EMAIL and E2E_PASSWORD in .env.local (use a separate account, not your own;
// the test adds a listing and leads whose names start with "E2E").
const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;
test.skip(!email || !password, "Set E2E_EMAIL and E2E_PASSWORD in .env.local to run the signed-in tests.");

const stamp = Date.now().toString().slice(-6);

async function logIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email!);
  await page.getByLabel("Password").fill(password!);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  // The first dashboard load compiles on the dev server, so allow more than the default 5 s.
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 30_000 });
}

test("dashboard welcome shows today's counts", async ({ page }) => {
  await logIn(page);
  await expect(page.getByText("Calls due today")).toBeVisible();
  await expect(page.getByText("Open leads")).toBeVisible();
  await expect(page.getByText("Active listings")).toBeVisible();
});

test("add a listing, add a matching lead, log a call", async ({ page }, testInfo) => {
  const tag = `${stamp}${testInfo.project.name === "phone" ? "p" : "d"}`;
  await logIn(page);

  // Listing
  await page.goto("/dashboard/properties/new");
  await page.getByLabel(/^Title/).fill(`E2E 3 BHK Whitefield ${tag}`);
  await page.getByLabel(/^Price/).fill("1.5 Cr");
  await page.getByLabel(/^Locality/).fill("Whitefield");
  await page.getByLabel(/^City/).fill("Bengaluru");
  await page.getByLabel(/^BHK/).fill("3");
  await page.getByRole("button", { name: "Save listing" }).click();
  await expect(page.getByRole("heading", { name: `E2E 3 BHK Whitefield ${tag}` })).toBeVisible();
  await expect(page.getByText("₹1.5 Cr").first()).toBeVisible();

  // Lead who wants exactly that
  await page.goto("/dashboard/leads/new");
  await page.getByLabel(/^Name/).fill(`E2E Buyer ${tag}`);
  await page.getByLabel(/^Phone/).fill(`98${Date.now().toString().slice(-8)}`);
  await page.getByText("No follow-up", { exact: true }).click();
  await page.locator('input[name="bhk_min"]').fill("3");
  await page.locator('input[name="bhk_max"]').fill("3");
  await page.locator('input[name="budget_max_lakh"]').fill("160");
  await page.locator('input[name="localities"]').fill("Whitefield");
  await page.getByRole("button", { name: "Save lead" }).click();
  await expect(page.getByRole("heading", { name: `E2E Buyer ${tag}` })).toBeVisible();

  // The listing shows up as a match on the lead
  await expect(page.getByRole("link", { name: `E2E 3 BHK Whitefield ${tag}` })).toBeVisible();

  // Log a call with a follow-up
  const log = page.locator("form").filter({ has: page.getByText("How did it go?") });
  await log.getByLabel("How did it go?").selectOption("connected");
  await log.getByPlaceholder("Wants east facing, will visit Sunday").fill("E2E: wants to visit Saturday");
  await log.getByText("Tomorrow", { exact: true }).click();
  await log.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("E2E: wants to visit Saturday")).toBeVisible();
});
