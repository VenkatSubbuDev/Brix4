import { expect, test, type Page } from "@playwright/test";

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

// Password reset. Supabase's sign-in server is faked, so no email is sent and no account changes.
const user = { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", email: "agent@example.com", app_metadata: {}, user_metadata: {} };

function resetLink(query = "") {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const token = `${part({ alg: "HS256", typ: "JWT" })}.${part({ sub: user.id, exp: Math.floor(Date.now() / 1000) + 3600 })}.c2lnbmF0dXJl`;
  return `/login/new-password${query}#access_token=${token}&refresh_token=fake&expires_in=3600&token_type=bearer&type=recovery`;
}

/** Answers every call to the sign-in server and lists the ones made. `linkWorks: false` = used or expired link. */
async function fakeAuth(page: Page, linkWorks = true) {
  const calls: { call: string; body: string }[] = [];
  await page.route("**/auth/v1/**", async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
    const url = new URL(request.url());
    calls.push({ call: `${request.method()} ${url.pathname.split("/v1")[1]}${url.search}`, body: request.postData() ?? "" });
    const headers = { "access-control-allow-origin": "*" };
    if (url.pathname.endsWith("/user") && !linkWorks) return route.fulfill({ status: 403, headers, json: { code: "session_not_found", message: "Session not found" } });
    if (url.pathname.endsWith("/user")) return route.fulfill({ headers, json: user });
    if (url.pathname.endsWith("/token")) return route.fulfill({ status: 400, headers, json: { code: "invalid_credentials", message: "Invalid login credentials" } });
    return route.fulfill({ headers, json: {} });
  });
  return calls;
}

test("forgot password asks for an email and sends a link that works on any device", async ({ page }) => {
  const calls = await fakeAuth(page);
  await page.goto("/login");
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(page.getByRole("heading", { name: "Forgot your password?" })).toBeVisible();
  await page.getByLabel("Email").fill("agent@example.com");
  await page.getByRole("button", { name: "Email me a link" }).click();
  await expect(page.getByRole("main").getByRole("status")).toContainText("If agent@example.com has a Brix4 account");
  expect(calls).toHaveLength(1);
  expect(decodeURIComponent(calls[0].call)).toMatch(/^POST \/recover\?redirect_to=http:\/\/[^/]+\/login\/new-password$/);
  // A code challenge would tie the link to this browser.
  expect(JSON.parse(calls[0].body).code_challenge ?? null).toBeNull();
});

test("reset link sets a new password, signs out other devices, then signs in", async ({ page }) => {
  const calls = await fakeAuth(page);
  await page.goto(resetLink());
  await page.getByLabel("New password", { exact: true }).fill("a-new-password");
  await page.getByLabel("Confirm new password").fill("something-else");
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page.getByText("Passwords do not match.")).toBeVisible();
  expect(calls).toHaveLength(0);

  await page.getByLabel("Confirm new password").fill("a-new-password");
  await page.getByRole("button", { name: "Save new password" }).click();
  // The fake server refuses the sign-in, so the page falls back to asking for a log in.
  await expect(page.getByRole("heading", { name: "Password changed" })).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "Log in" })).toBeVisible();
  expect(calls.map((c) => c.call)).toEqual(["GET /user", "PUT /user", "POST /logout?scope=global", "POST /token?grant_type=password"]);
  expect(JSON.parse(calls[1].body).password).toBe("a-new-password");
  expect(page.url()).not.toContain("access_token");
});

test("reset asked for in the phone app sends people back to the app", async ({ page }) => {
  const calls = await fakeAuth(page);
  await page.goto(resetLink("?from=app"));
  await page.getByLabel("New password", { exact: true }).fill("a-new-password");
  await page.getByLabel("Confirm new password").fill("a-new-password");
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page.getByRole("main").getByRole("status")).toContainText("Go back to the Brix4 app");
  expect(calls.some((c) => c.call.startsWith("POST /token"))).toBe(false);
});

test("used or expired reset links offer a new one", async ({ page }) => {
  await fakeAuth(page, false);
  await page.goto("/login/new-password#error=access_denied&error_code=otp_expired");
  await expect(page.getByRole("link", { name: "Send a new link" })).toBeVisible();

  await page.goto("/login");
  await page.goto(resetLink());
  await page.getByLabel("New password", { exact: true }).fill("a-new-password");
  await page.getByLabel("Confirm new password").fill("a-new-password");
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page.getByRole("link", { name: "Send a new link" })).toBeVisible();
});
