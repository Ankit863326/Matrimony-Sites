import { randomBytes, randomInt, randomUUID } from "node:crypto";
import { resolve } from "node:path";
import dotenv from "dotenv";
import mongoose from "mongoose";
import { expect, test, type Page } from "@playwright/test";

async function mockAuthApi(page: Page, credentials: { email: string; password: string }) {
  let loginAccepted = false;
  let logoutCount = 0;
  await page.route("**/api/v1/auth/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/csrf")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ csrfToken: "browser-test-csrf" }),
      });
      return;
    }
    if (url.pathname.endsWith("/register")) {
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({ message: "Created." }),
      });
      return;
    }
    if (url.pathname.endsWith("/verify")) {
      const body = route.request().postDataJSON() as { code: string };
      expect(body.code).toBe("654321");
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ accessToken: "browser-test-access-token", next: "onboarding" }),
      });
      return;
    }
    if (url.pathname.endsWith("/login")) {
      const body = route.request().postDataJSON() as { identity: string; password: string };
      loginAccepted = body.identity === credentials.email && body.password === credentials.password;
      await route.fulfill({
        status: loginAccepted ? 200 : 401,
        contentType: "application/json",
        body: JSON.stringify(
          loginAccepted
            ? { accessToken: "browser-test-access-token" }
            : { error: "Incorrect password.", code: "PASSWORD_INCORRECT" },
        ),
      });
      return;
    }
    if (url.pathname.endsWith("/logout")) logoutCount += 1;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ message: "OK." }) });
  });
  await page.route("**/api/v1/me", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ user: { isEmailVerified: true }, profile: null }),
    });
  });
  await page.route("**/api/v1/me/**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ isActive: false, expiresAt: null }),
    });
  });
  await page.route("**/api/v1/public/settings", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ data: { siteName: "Lovely Friendship Club", meetingFee: 499 } }),
    });
  });
  await page.route("**/api/v1/profiles**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ data: [], meta: { page: 1, limit: 3, total: 0, pages: 0 } }),
    });
  });
  return {
    wasLoginAccepted: () => loginAccepted,
    logoutCount: () => logoutCount,
  };
}

test("registers, verifies, signs in, and signs out in the browser", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  const credentials = {
    email: `browser-login-${randomUUID()}@example.test`,
    password: randomBytes(18).toString("base64url"),
  };
  const auth = await mockAuthApi(page, credentials);
  await page.goto("/#register");

  await page.getByLabel("Full name").fill("Browser Test Member");
  await page.getByLabel("Email address").fill(credentials.email);
  await page.getByLabel("Mobile number").fill("6306843661");
  await page.getByLabel("Date of birth (DD-MM-YYYY)").fill("20-01-1990");
  await page.getByLabel("Password", { exact: true }).fill(credentials.password);
  await page.getByLabel("Confirm password", { exact: true }).fill(credentials.password);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByRole("textbox", { name: "Digit 1 of 6" }).fill("654321");
  await expect(page.getByRole("heading", { name: "Your next chapter starts here." })).toBeVisible();

  await page.getByRole("button", { name: "Continue to onboarding" }).click();
  await expect(page.getByRole("heading", { name: "Your space, on your terms." })).toBeVisible();
  const firstLogout = page.waitForResponse(
    (response) => new URL(response.url()).pathname.endsWith("/auth/logout") && response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Sign out" }).click();
  expect((await firstLogout).status()).toBe(200);
  await expect(page).toHaveURL(/#home$/);
  await expect(
    page.getByRole("heading", { name: "Meet thoughtful friends in your city, at your own pace." }),
  ).toBeVisible();

  await page.goto("/#login");
  await expect(page).toHaveURL(/#login$/);
  await expect(page.getByLabel("Email or mobile")).toBeVisible();
  await page.getByLabel("Email or mobile").fill(credentials.email);
  await page.getByLabel("Password", { exact: true }).fill(credentials.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your space, on your terms." })).toBeVisible();
  expect(auth.wasLoginAccepted()).toBe(true);
  const secondLogout = page.waitForResponse(
    (response) => new URL(response.url()).pathname.endsWith("/auth/logout") && response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Sign out" }).click();
  expect((await secondLogout).status()).toBe(200);
  await expect(page).toHaveURL(/#home$/);
  await expect(
    page.getByRole("heading", { name: "Meet thoughtful friends in your city, at your own pace." }),
  ).toBeVisible();
  expect(auth.logoutCount()).toBe(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  );
  expect(errors).toEqual([]);
});

test("shows credential and verification failures with a working resend option", async ({ page }) => {
  let resendCount = 0;
  await page.route("**/api/v1/auth/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/csrf")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ csrfToken: "browser-test-csrf" }),
      });
    } else if (url.pathname.endsWith("/login")) {
      const { identity } = route.request().postDataJSON() as { identity: string };
      const error =
        identity === "unverified@example.test"
          ? { status: 403, body: { error: "Verify your email address before signing in.", code: "ACCOUNT_UNVERIFIED" } }
          : identity === "wrong-password@example.test"
            ? {
                status: 401,
                body: { error: "Incorrect password. Check it and try again.", code: "PASSWORD_INCORRECT" },
              }
            : {
                status: 401,
                body: { error: "No account was found for that email or mobile.", code: "ACCOUNT_NOT_FOUND" },
              };
      await route.fulfill({
        status: error.status,
        contentType: "application/json",
        body: JSON.stringify(error.body),
      });
    } else if (url.pathname.endsWith("/request-verification")) {
      resendCount += 1;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          message: "If an account matches, a verification email has been sent.",
          resendAvailableInSeconds: 60,
        }),
      });
    } else if (url.pathname.endsWith("/verify")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ accessToken: "browser-test-access-token" }),
      });
    } else {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({}) });
    }
  });
  await page.route("**/api/v1/me", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ user: { isEmailVerified: true }, profile: null }),
    });
  });
  await page.goto("/#login");

  await page.getByLabel("Email or mobile").fill("missing@example.test");
  await page.getByLabel("Password", { exact: true }).fill("not-a-secret-test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("No account was found");

  await page.getByLabel("Email or mobile").fill("wrong-password@example.test");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Incorrect password");

  await page.getByLabel("Email or mobile").fill("unverified@example.test");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Verify your email address");
  await expect(page.getByRole("textbox", { name: "Digit 1 of 6" })).toBeVisible();
  const resend = page.getByRole("button", { name: "Resend code" });
  await expect(resend).toBeEnabled();
  await resend.click();
  expect(resendCount).toBe(1);
  await expect(resend).toBeDisabled();
  await page.getByRole("textbox", { name: "Digit 1 of 6" }).fill("654321");
  await expect(page.getByRole("heading", { name: "Your space, on your terms." })).toBeVisible();
});

test("shows a clear error when the sign-in service is unavailable", async ({ page }) => {
  await page.route("**/api/v1/auth/csrf", async (route) => {
    await route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ error: "Service unavailable." }),
    });
  });
  await page.goto("/#login");
  await page.getByLabel("Email or mobile").fill("member@example.test");
  await page.getByLabel("Password", { exact: true }).fill("not-a-secret-test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("The sign-in service is unavailable");
});

test("keeps the profile form open and shows an error when saving fails", async ({ page }) => {
  const password = randomBytes(18).toString("base64url");
  await page.route("**/api/v1/auth/csrf", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ csrfToken: "browser-test-csrf" }),
    }),
  );
  await page.route("**/api/v1/auth/login", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ accessToken: "browser-test-access-token" }),
    }),
  );
  await page.route("**/api/v1/me", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ user: { isEmailVerified: true }, profile: null }),
    }),
  );
  await page.route("**/api/v1/me/membership", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ isActive: false, expiresAt: null }),
    }),
  );
  await page.route("**/api/v1/me/profile", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ error: "Profile save failed.", code: "SERVER_UNAVAILABLE" }),
    }),
  );
  await page.goto("/#login");
  await page.getByLabel("Email or mobile").fill(`profile-save-${randomUUID()}@example.test`);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your space, on your terms." })).toBeVisible();
  await page.locator('[name="displayName"]').fill("Test Member");
  await page.locator('[name="city"]').fill("Pune");
  const saveResponse = page.waitForResponse((response) => response.url().endsWith("/me/profile"));
  await page.getByRole("button", { name: "Save profile" }).click();
  expect((await saveResponse).status()).toBe(503);
  await expect(page).toHaveURL(/#panel$/);
  await expect(page.getByRole("button", { name: "Save profile" })).toBeVisible();
  await expect(page.locator(".toast.bad")).toContainText("Profile save failed.");
});

let userId: string | null = null;
let fixtureEmail = "";
let fixturePassword = "";
let UserModel: typeof import("../backend/src/models/index.js").User;
let hashSecret: typeof import("../backend/src/utils/security.js").hashSecret;

test.describe("live API login", () => {
  test.beforeEach(async () => {
    dotenv.config({ path: resolve(process.cwd(), "backend", ".env") });
    const [{ env }, models, security] = await Promise.all([
      import("../backend/src/config/env.js"),
      import("../backend/src/models/index.js"),
      import("../backend/src/utils/security.js"),
    ]);
    UserModel = models.User;
    hashSecret = security.hashSecret;
    await mongoose.connect(env.MONGODB_URI);
    await UserModel.init();
    fixturePassword = randomBytes(24).toString("base64url");
    fixtureEmail = `login-e2e-${randomUUID()}@example.test`;
    const mobile = `+91${randomInt(6, 10)}${randomInt(0, 1_000_000_000).toString().padStart(9, "0")}`;
    const user = await UserModel.create({
      fullName: "Temporary Login Test",
      email: fixtureEmail,
      mobile,
      passwordHash: await hashSecret(fixturePassword),
      dateOfBirth: new Date("1990-01-20"),
      isAdultVerified: true,
      isEmailVerified: true,
      consentAcceptedAt: new Date(),
    });
    userId = user.id;
  });

  test.afterEach(async () => {
    if (userId && UserModel) await UserModel.deleteOne({ _id: userId });
    userId = null;
    fixtureEmail = "";
    fixturePassword = "";
    await mongoose.disconnect();
  });

  test("authenticates against the live API, checks /me, and clears the refresh cookie on logout", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("pageerror", (error) => errors.push(error.message));
    const loginResponse = page.waitForResponse(
      (response) => new URL(response.url()).pathname.endsWith("/auth/login") && response.request().method() === "POST",
    );
    const meResponse = page.waitForResponse(
      (response) => new URL(response.url()).pathname === "/api/v1/me" && response.request().method() === "GET",
    );
    await page.goto("/#login");
    await page.getByLabel("Email or mobile").fill(fixtureEmail);
    await page.getByLabel("Password", { exact: true }).fill(fixturePassword);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();

    const login = await loginResponse;
    expect(login.status()).toBe(200);
    expect((await meResponse).status()).toBe(200);
    await expect(page.getByRole("heading", { name: "Your space, on your terms." })).toBeVisible();
    const logoutResponse = page.waitForResponse(
      (response) => new URL(response.url()).pathname.endsWith("/auth/logout") && response.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Sign out" }).click();
    expect((await logoutResponse).status()).toBe(200);
    await expect(
      page.getByRole("heading", { name: "Meet thoughtful friends in your city, at your own pace." }),
    ).toBeVisible();
    const cookies = await page.context().cookies("http://localhost:5173");
    expect(cookies.some((cookie) => cookie.name === "refreshToken")).toBe(false);
    expect(errors).toEqual([]);
  });
});
