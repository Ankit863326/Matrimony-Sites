import { expect, test, type Page } from "@playwright/test";
import { randomBytes, randomUUID } from "node:crypto";

type MemberAccount = { name: string; city: string; email: string; password: string };

async function createMember(page: Page, name: string, city: string): Promise<MemberAccount> {
  const mobile = `9${randomBytes(5).toString("hex").replace(/\D/g, "").padEnd(9, "7").slice(0, 9)}`;
  const account = { name, city: `${city}-${randomUUID().slice(0, 8)}`, email: `social-${randomUUID()}@example.test`, password: `Social-${randomBytes(18).toString("hex")}!` };

  await page.goto("/#register");
  await page.locator('[name="fullName"]').fill(`E2E ${name}`);
  await page.locator('[name="email"]').fill(account.email);
  await page.locator('[name="mobile"]').fill(`+91 ${mobile}`);
  await page.locator('[name="dateOfBirth"]').fill("20-01-2004");
  await page.locator('[name="password"]').fill(account.password);
  await page.locator('[name="confirmPassword"]').fill(account.password);
  await page.locator('[name="consent"]').check();
  const registrationResponsePromise = page.waitForResponse((response) => response.url().endsWith("/auth/register"));
  await page.getByRole("button", { name: "Create account" }).click();
  expect((await registrationResponsePromise).status()).toBe(201);

  await expect(page.getByRole("heading", { name: "Enter the OTP to verify your account." })).toBeVisible();
  const otp = await page.locator(".dev-code b").textContent();
  if (!otp) throw new Error("Development OTP was not displayed.");
  await page.locator('[name="code"]').fill(otp);
  await page.getByRole("button", { name: "Verify account" }).click();
  await expect(page.getByRole("heading", { name: "Sign in to your space." })).toBeVisible();
  await login(page, account);
  await page.locator('[name="displayName"]').fill(name);
  await page.locator('[name="city"]').fill(account.city);
  const profileResponsePromise = page.waitForResponse((response) => response.url().endsWith("/me/profile"));
  await page.getByRole("button", { name: "Save profile" }).click();
  expect((await profileResponsePromise).status()).toBe(200);
  await expect(page.locator(".toast")).toContainText("Your profile and privacy choices are saved.", { timeout: 2500 });
  return account;
}

async function login(page: Page, account: MemberAccount): Promise<void> {
  await page.goto("/#login");
  await page.locator('[name="identity"]').fill(account.email);
  await page.locator('[name="password"]').fill(account.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your space, on your terms." })).toBeVisible();
}

async function signOut(page: Page): Promise<void> {
  await page.getByRole("button", { name: "My space" }).click();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Meet thoughtful friends in your city, at your own pace." })).toBeVisible();
}

async function findMember(page: Page, city: string, name: string) {
  await page.goto("/#discover");
  await page.getByRole("textbox", { name: "City" }).fill(city);
  const responsePromise = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname.endsWith("/profiles") && url.searchParams.get("city") === city;
  });
  await page.getByRole("button", { name: "Search" }).click();
  expect((await responsePromise).status()).toBe(200);
  const memberCard = page.locator(".member-card").filter({ has: page.getByRole("heading", { name, exact: true }) });
  await expect(memberCard).toBeVisible();
  return memberCard;
}

async function requestDeletion(page: Page, password: string): Promise<void> {
  await page.getByRole("button", { name: "My space" }).click();
  await page.getByRole("button", { name: "Support & safety" }).click();
  await page.locator("details.danger-zone summary").click();
  await page.locator("details.danger-zone input[name='password']").fill(password);
  const responsePromise = page.waitForResponse((response) => response.url().endsWith("/me/account"));
  await page.getByRole("button", { name: "Request deletion" }).click();
  expect((await responsePromise).status()).toBe(200);
  await expect(page.locator(".toast.good")).toContainText("Your profile is hidden and deletion has been requested.");
}

test("friend requests, notifications, reporting, blocking and account privacy", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Run the multi-account social flow once.");
  const apiFailures: string[] = [];
  page.on("response", (response) => {
    if (response.url().includes("/api/") && response.status() >= 400) apiFailures.push(`${response.status()} ${new URL(response.url()).pathname}`);
  });
  await expect.poll(async () => {
    const response = await page.request.get("http://127.0.0.1:5000/api/v1/public/status").catch(() => null);
    if (!response?.ok()) return false;
    const health = await response.json();
    return health.database.connected === true;
  }, { timeout: 30_000 }).toBe(true);

  const riya = await createMember(page, "Riya", "Pune");
  await page.screenshot({ path: testInfo.outputPath("member-profile.png"), fullPage: true });
  await signOut(page);
  const meera = await createMember(page, "Meera", "Jaipur");
  await signOut(page);

  await login(page, riya);
  const meeraCard = await findMember(page, meera.city, meera.name);
  await page.screenshot({ path: testInfo.outputPath("discover-members.png"), fullPage: true });
  const requestToMeera = page.waitForResponse((response) => response.url().endsWith("/friendship-requests") && response.request().method() === "POST");
  await meeraCard.getByRole("button", { name: "Send a request" }).click();
  expect((await requestToMeera).status()).toBe(201);
  await expect(page.locator(".toast.good")).toContainText("Request sent to Meera.");
  await signOut(page);

  await login(page, meera);
  await page.getByRole("button", { name: "Notifications" }).click();
  const incomingNotification = page.locator(".request-list article").filter({ hasText: "New friendship request" });
  await expect(incomingNotification).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("member-notifications.png"), fullPage: true });
  await incomingNotification.getByRole("button", { name: "Mark read" }).click();
  await expect(incomingNotification.getByRole("button", { name: "Mark read" })).toHaveCount(0);
  await page.getByRole("button", { name: "Friendship requests" }).click();
  const requestFromRiya = page.locator(".request-list article").filter({ hasText: "E2E Riya" });
  await expect(requestFromRiya).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("member-requests.png"), fullPage: true });
  await requestFromRiya.getByRole("button", { name: "Accept" }).click();
  await expect(page.locator(".toast.good")).toContainText("Friendship request accepted.");
  await signOut(page);

  await login(page, meera);
  const riyaCard = await findMember(page, riya.city, riya.name);
  const requestToRiya = page.waitForResponse((response) => response.url().endsWith("/friendship-requests") && response.request().method() === "POST");
  await riyaCard.getByRole("button", { name: "Send a request" }).click();
  expect((await requestToRiya).status()).toBe(201);
  await signOut(page);

  const tara = await createMember(page, "Tara", "Indore");
  const riyaCardForTara = await findMember(page, riya.city, riya.name);
  const requestFromTara = page.waitForResponse((response) => response.url().endsWith("/friendship-requests") && response.request().method() === "POST");
  await riyaCardForTara.getByRole("button", { name: "Send a request" }).click();
  expect((await requestFromTara).status()).toBe(201);
  await signOut(page);
  await login(page, riya);

  await page.getByRole("button", { name: "Friendship requests" }).click();
  const requestFromTaraCard = page.locator(".request-list article").filter({ hasText: "E2E Tara" });
  await expect(requestFromTaraCard).toBeVisible();
  await requestFromTaraCard.getByRole("button", { name: "Decline" }).click();
  await expect(page.locator(".toast.good")).toContainText("Friendship request declined.");

  const meeraCardAgain = await findMember(page, meera.city, meera.name);
  const reportResponsePromise = page.waitForResponse((response) => response.url().endsWith("/reports"));
  await meeraCardAgain.getByRole("button", { name: "Report", exact: true }).click();
  expect((await reportResponsePromise).status()).toBe(201);
  await expect(page.locator(".toast")).toContainText("Report submitted to the safety team.", { timeout: 2000 });
  expect(apiFailures).toEqual([]);
  await meeraCardAgain.getByRole("button", { name: "Block", exact: true }).click();
  await expect(page.locator(".toast.good")).toContainText("Meera has been blocked.");
  await page.getByRole("textbox", { name: "City" }).fill(meera.city);
  const filteredResponse = page.waitForResponse((response) => new URL(response.url()).searchParams.get("city") === meera.city);
  await page.getByRole("button", { name: "Search" }).click();
  expect((await filteredResponse).status()).toBe(200);
  await expect(page.locator(".member-card").getByRole("heading", { name: meera.name, exact: true })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("member-blocked-results.png"), fullPage: true });
  await requestDeletion(page, riya.password);
  expect((await page.context().cookies()).some((cookie) => cookie.name === "refreshToken")).toBe(false);

  expect(apiFailures).toEqual([]);
});
