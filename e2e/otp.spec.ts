import { expect, test, type Page } from "@playwright/test";

async function mockEmailVerificationApi(page: Page) {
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
        body: JSON.stringify({ message: "Account created." }),
      });
      return;
    }
    if (url.pathname.endsWith("/verify")) {
      const body = route.request().postDataJSON() as { code: string };
      expect(body.code).toBe("654321");
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ accessToken: "browser-test-token", next: "onboarding" }),
      });
      return;
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({}) });
  });
}

async function completeSignup(page: Page, language: "en" | "hi") {
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => consoleErrors.push(error.message));
  await mockEmailVerificationApi(page);
  await page.goto("/#register");
  if (language === "hi") await page.getByRole("button", { name: "Change language" }).click();
  const labels =
    language === "hi"
      ? {
          name: "पूरा नाम",
          email: "ईमेल पता",
          mobile: "मोबाइल नंबर",
          date: "जन्म तिथि (DD-MM-YYYY)",
          password: "पासवर्ड",
          confirm: "पासवर्ड की पुष्टि करें",
          create: "खाता बनाएँ",
          digit: "6 में से अंक 1",
          success: "आपकी नई शुरुआत यहाँ से है।",
        }
      : {
          name: "Full name",
          email: "Email address",
          mobile: "Mobile number",
          date: "Date of birth (DD-MM-YYYY)",
          password: "Password",
          confirm: "Confirm password",
          create: "Create account",
          digit: "Digit 1 of 6",
          success: "Your next chapter starts here.",
        };

  await page.getByLabel(labels.name).fill("Browser Test Member");
  await page.getByLabel(labels.email).fill(`browser-${language}@example.test`);
  await page.getByLabel(labels.mobile).fill("6306843661");
  await page.getByLabel(labels.date).fill("20-01-1990");
  await page.getByLabel(labels.password, { exact: true }).fill("A-safe-password-2026");
  await page.getByLabel(labels.confirm, { exact: true }).fill("A-safe-password-2026");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: labels.create }).click();

  const codeInput = page.getByRole("textbox", { name: labels.digit });
  await expect(codeInput).toBeVisible();
  const inputBounds = await codeInput.boundingBox();
  expect(inputBounds?.width).toBeGreaterThanOrEqual(44);
  expect(inputBounds?.height).toBeGreaterThanOrEqual(44);
  await codeInput.fill("654321");
  await expect(page.getByRole("heading", { name: labels.success })).toBeVisible();
  await expect(page.getByRole("heading", { name: labels.success })).toBeFocused();
  await expect(
    page.getByRole("button", { name: language === "hi" ? "ऑनबोर्डिंग जारी रखें" : "Continue to onboarding" }),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  );
  expect(consoleErrors).toEqual([]);
}

test("completes the English email-verification sign-up flow", async ({ page }) => {
  await completeSignup(page, "en");
});

test("completes the Hindi email-verification sign-up flow", async ({ page }) => {
  await completeSignup(page, "hi");
});
