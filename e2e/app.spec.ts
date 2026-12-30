import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { randomBytes, randomUUID } from "node:crypto";
import { unlink } from "node:fs/promises";
import path from "node:path";

const publicRoutes = ["about", "membership", "categories", "discover", "how", "safety", "privacy", "terms", "refund", "faq", "contact", "register", "login"];

test("public navigation, bilingual home, screenshots and serious accessibility", async ({ page }, testInfo) => {
  const consoleErrors: string[] = [];
  const failedRequests: string[] = [];
  const failedResponses: string[] = [];
  page.on("console", (message) => { if (message.type() === "error") consoleErrors.push(message.text()); });
  page.on("requestfailed", (request) => failedRequests.push(new URL(request.url()).pathname));
  page.on("response", (response) => { if (response.status() >= 500) failedResponses.push(`${response.status()} ${new URL(response.url()).pathname}`); });
  const waitForRouteData = (route: string) => {
    const apiPath = route === "membership" ? "/public/plans" : route === "discover" ? "/profiles" : "";
    return apiPath ? page.waitForResponse((response) => new URL(response.url()).pathname.endsWith(apiPath)) : null;
  };

  await expect.poll(async () => {
    const response = await page.request.get("http://127.0.0.1:5000/api/v1/public/status").catch(() => null);
    if (!response?.ok()) return false;
    const health = await response.json();
    return health.database.connected === true;
  }, { timeout: 30_000 }).toBe(true);
  const settingsResponse = await page.request.get("http://127.0.0.1:5000/api/v1/public/settings");
  expect(settingsResponse.status()).toBe(200);
  const settings = await settingsResponse.json() as { data: { meetingFee: number } };
  const homepageProfilesPromise = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname.endsWith("/profiles") && url.searchParams.get("limit") === "3";
  });
  await page.goto("/");
  expect((await homepageProfilesPromise).status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Meet thoughtful people in the club." })).toBeVisible();
  await expect(page.getByText("No online service can promise absolute security, but we follow strict safeguards and review them regularly.")).toBeVisible();
  await expect(page.getByText(/Current coordination fee:/)).toContainText(`₹${settings.data.meetingFee.toLocaleString("en-IN")}`);
  await page.screenshot({ path: testInfo.outputPath("home.png"), fullPage: true });

  await page.getByRole("button", { name: "Change language" }).click();
  await expect(page.getByRole("heading", { name: "अपने शहर में सोच-समझकर दोस्ती की शुरुआत करें।" })).toBeVisible();
  await expect(page.getByText(/वर्तमान मुलाकात समन्वय शुल्क/)).toBeVisible();
  await page.getByRole("button", { name: "Change language" }).click();

  const navLabels = ["About", "Membership", "Categories", "Discover", "How it works", "Safety"];
  for (const label of navLabels) {
    if (testInfo.project.name === "mobile") await page.getByRole("button", { name: "Toggle navigation" }).click();
    const pendingData = waitForRouteData(label === "Membership" ? "membership" : label === "Discover" ? "discover" : "");
    await page.locator("header nav").getByRole("link", { name: label }).click();
    if (pendingData) expect((await pendingData).ok()).toBe(true);
    await expect(page.locator("main h1")).toBeVisible();
    await page.waitForLoadState("networkidle");
    await page.goto("/");
    await page.waitForLoadState("networkidle");
  }

  const footerLabels = ["About", "Categories", "Safety", "Privacy", "Terms", "Refunds", "Contact support"];
  for (const label of footerLabels) {
    await page.locator("footer").getByRole("button", { name: label }).click();
    await expect(page.locator("main h1")).toBeVisible();
    await page.waitForLoadState("networkidle");
    await page.goto("/");
    await page.waitForLoadState("networkidle");
  }

  for (const route of publicRoutes) {
    const pendingData = waitForRouteData(route);
    await page.goto(`/#${route}`);
    if (pendingData) expect((await pendingData).ok()).toBe(true);
    await expect(page.locator("main h1")).toBeVisible();
    await page.waitForLoadState("networkidle");
    const bodyTextSize = await page.locator("body").evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize));
    expect(bodyTextSize).toBe(testInfo.project.name === "mobile" ? 16 : 17);
    const horizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(horizontalOverflow, `Horizontal overflow on ${route}`).toBe(false);
    const violations = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(violations.violations.filter((violation) => violation.impact === "critical" || violation.impact === "serious"), `${route}: ${JSON.stringify(violations.violations)}`).toEqual([]);
    await page.screenshot({ path: testInfo.outputPath(`${route}.png`), fullPage: true });
  }

  expect(failedRequests).toEqual([]);
  expect(failedResponses).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test("member registration, OTP, login, refresh, logout and password reset", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "Run the stateful auth lifecycle once to avoid duplicate test accounts.");
  const apiFailures: string[] = [];
  let refreshResponses = 0;
  page.on("response", (response) => {
    if (response.url().includes("/api/") && response.status() >= 400) apiFailures.push(`${response.status()} ${new URL(response.url()).pathname}`);
    if (response.url().endsWith("/auth/refresh")) refreshResponses++;
  });

  const identityPart = randomUUID();
  const mobile = `9${randomBytes(5).toString("hex").replace(/\D/g, "").padEnd(9, "7").slice(0, 9)}`;
  const email = `playwright-${identityPart}@example.test`;
  const password = `Local-${randomBytes(18).toString("hex")}!`;
  const nextPassword = `Reset-${randomBytes(18).toString("hex")}!`;

  await page.goto("/#register");
  await page.locator('[name="fullName"]').fill("Playwright Member");
  await page.locator('[name="email"]').fill(email);
  await page.locator('[name="mobile"]').fill(`+91 ${mobile}`);
  await page.locator('[name="dateOfBirth"]').fill("20-01-2004");
  await page.locator('[name="password"]').fill(password);
  await page.locator('[name="confirmPassword"]').fill(`${password}mismatch`);
  await page.locator('[name="consent"]').check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("alert")).toContainText("Passwords do not match.");
  await page.locator('[name="confirmPassword"]').fill(password);
  await page.locator('[name="dateOfBirth"]').fill("20-01-2010");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("alert")).toContainText("You must be 18 or older");
  expect(apiFailures).toContain("422 /api/v1/auth/register");
  apiFailures.length = 0;
  await page.locator('[name="dateOfBirth"]').fill("20-01-2004");
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page.getByRole("heading", { name: "Enter the OTP to verify your account." })).toBeVisible();
  const otp = await page.locator(".dev-code b").textContent();
  expect(otp).toMatch(/^\d{6}$/);
  if (!otp) throw new Error("Development OTP was not displayed.");
  await page.locator('[name="code"]').fill(otp);
  await page.getByRole("button", { name: "Verify account" }).click();
  await expect(page.getByRole("heading", { name: "Sign in to your space." })).toBeVisible();

  await page.locator('[name="identity"]').fill(mobile);
  await page.locator('[name="password"]').fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Your space, on your terms." })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("member-profile.png"), fullPage: true });
  await page.getByRole("button", { name: "Friendship requests" }).click();
  await expect(page.getByText("No pending requests right now.")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("member-requests.png"), fullPage: true });
  await page.getByRole("button", { name: "Notifications" }).click();
  await expect(page.getByText("You are all caught up.")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("member-notifications.png"), fullPage: true });
  await page.getByRole("button", { name: "Support & safety" }).click();
  await page.screenshot({ path: testInfo.outputPath("member-support.png"), fullPage: true });
  await page.getByRole("button", { name: "Profile & privacy" }).click();
  const refreshCookie = (await page.context().cookies()).find((cookie) => cookie.name === "refreshToken");
  expect(refreshCookie).toMatchObject({ httpOnly: true, secure: false, sameSite: "Lax" });

  refreshResponses = 0;
  await page.reload();
  await expect(page.getByRole("heading", { name: "Your space, on your terms." })).toBeVisible();
  expect(refreshResponses).toBe(1);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Meet thoughtful friends in your city, at your own pace." })).toBeVisible();
  expect((await page.context().cookies()).some((cookie) => cookie.name === "refreshToken")).toBe(false);

  await page.goto("/#login");
  await page.getByRole("button", { name: "Forgot password?" }).click();
  await page.locator('[name="identity"]').fill(email);
  await page.getByRole("button", { name: "Send reset code" }).click();
  await expect(page.locator(".dev-code b")).toBeVisible();
  const resetOtp = await page.locator(".dev-code b").textContent();
  if (!resetOtp) throw new Error("Password reset OTP was not displayed.");
  await page.locator('[name="code"]').fill(resetOtp);
  await page.locator('[name="password"]').fill(nextPassword);
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(page.getByRole("heading", { name: "Sign in to your space." })).toBeVisible();
  await page.locator('[name="identity"]').fill(email);
  await page.locator('[name="password"]').fill(nextPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Your space, on your terms." })).toBeVisible();

  await page.locator('[name="displayName"]').fill("Riya");
  await page.locator('[name="city"]').fill("Pune");
  const profileResponsePromise = page.waitForResponse((response) => response.url().endsWith("/me/profile"));
  await page.getByRole("button", { name: "Save profile" }).click();
  expect((await profileResponsePromise).status()).toBe(200);
  await expect(page).toHaveURL(/#home$/);
  await expect(page.locator(".toast.good")).toContainText("Your profile and privacy choices are saved.");
  await page.evaluate(() => { window.location.hash = "#panel"; });
  await expect(page.getByRole("heading", { name: "Your space, on your terms." })).toBeVisible();

  const photoResponsePromise = page.waitForResponse((response) => response.url().includes("/me/profile/photos"));
  await page.locator('input[type="file"]').setInputFiles({ name: "member.png", mimeType: "image/png", buffer: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]) });
  const photoResponse = await photoResponsePromise;
  expect(photoResponse.status()).toBe(201);
  const uploadedPhoto = (await photoResponse.json()).photos[0].url as string;
  if (uploadedPhoto.startsWith("/uploads/")) await unlink(path.resolve("backend", "uploads", path.basename(uploadedPhoto)));
  await expect(page.locator(".toast.good")).toContainText("Photo uploaded for review.");

  await page.getByRole("button", { name: "Support & safety" }).click();
  await page.locator('[name="subject"]').fill("Profile help");
  await page.locator('[name="message"]').fill("Please confirm my profile details were saved correctly.");
  const ticketResponsePromise = page.waitForResponse((response) => response.url().endsWith("/support-tickets"));
  await page.getByRole("button", { name: "Send to support" }).click();
  expect((await ticketResponsePromise).status()).toBe(201);
  await expect(page.locator(".toast.good")).toContainText("Support request sent.");
  await expect(page.locator('[name="subject"]')).toHaveValue("");

  await page.locator("details.danger-zone summary").click();
  await page.locator('[name="password"]').last().fill(nextPassword);
  const deletionResponsePromise = page.waitForResponse((response) => response.url().endsWith("/me/account"));
  await page.getByRole("button", { name: "Request deletion" }).click();
  expect((await deletionResponsePromise).status()).toBe(200);
  await expect(page.locator(".toast.good")).toContainText("Your profile is hidden and deletion has been requested.");
  expect((await page.context().cookies()).some((cookie) => cookie.name === "refreshToken")).toBe(false);
  expect(apiFailures).toEqual([]);
});

test("admin route signs in through staff auth and remains separate from member pages", async ({ page }) => {
  await page.goto("/#login");
  await expect(page.getByRole("button", { name: "Admin sign in" })).toBeVisible();
  const memberBodyStyle = await page.locator("body").evaluate((element) => ({
    background: getComputedStyle(element).backgroundColor,
    fontSize: getComputedStyle(element).fontSize,
  }));
  let adminLoginPath = "";
  await page.route("**/api/v1/admin/auth/login", async (route) => {
    adminLoginPath = new URL(route.request().url()).pathname;
    const body = route.request().postDataJSON() as { identity: string };
    const successfulLogin = body.identity === "test-admin@example.test";
    await route.fulfill({
      status: successfulLogin ? 200 : 401,
      contentType: "application/json",
      body: JSON.stringify(successfulLogin
        ? { accessToken: "test-admin-token", admin: { id: "test-admin", name: "Test Admin", role: "SUPPORT" } }
        : { error: "Invalid staff sign-in details.", code: "LOGIN_FAILED" }),
    });
  });
  await page.route("**/api/v1/admin/reports**", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ data: [], total: 0, page: 1, limit: 1 }),
  }));
  await page.route("**/api/v1/public/status", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ status: "ok", database: { status: "connected", connected: true } }),
  }));
  const adminPassword = randomBytes(18).toString("base64url");
  await page.getByRole("button", { name: "Admin sign in" }).click();
  await expect(page).toHaveURL(/#admin$/);
  await expect(page.getByRole("heading", { name: "Sign in to your staff space." })).toBeVisible();
  await page.locator('[name="identity"]').fill("unknown-staff@example.test");
  await page.locator('[name="password"]').fill("not-a-real-password");
  const loginResponsePromise = page.waitForResponse((response) => response.url().endsWith("/admin/auth/login"));
  await page.getByRole("button", { name: "Sign in as admin" }).click();
  expect((await loginResponsePromise).status()).toBe(401);
  expect(adminLoginPath).toBe("/api/v1/admin/auth/login");
  await expect(page.getByRole("alert")).toContainText("Invalid staff sign-in details");
  await page.getByRole("button", { name: "Member sign in" }).click();
  await expect(page).toHaveURL(/#login$/);
  await page.getByRole("button", { name: "Admin sign in" }).click();
  await page.locator('[name="identity"]').fill("test-admin@example.test");
  await page.locator('[name="password"]').fill(adminPassword);
  await page.getByRole("button", { name: "Sign in as admin" }).click();
  await expect(page.getByRole("heading", { name: "Staff console is prepared for Phase 2." })).toBeVisible();
  await expect(page.getByRole("status")).toContainText("API status: ok; database connected");
  await expect(page.locator(".admin-role")).toContainText("SUPPORT");
  await expect(page.locator(".admin-console")).toBeVisible();
  await page.goto("/#login");
  await expect(page.locator("header")).toBeVisible();
  expect(await page.locator("body").evaluate((element) => ({
    background: getComputedStyle(element).backgroundColor,
    fontSize: getComputedStyle(element).fontSize,
  }))).toEqual(memberBodyStyle);
  expect(await page.locator(".admin-console").count()).toBe(0);
  const violations = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.violations.filter((violation) => violation.impact === "critical" || violation.impact === "serious")).toEqual([]);
});
