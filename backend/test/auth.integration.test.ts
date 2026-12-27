import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import request, { type SuperTest, type Test } from "supertest";

const mailState = vi.hoisted(() => ({
  codes: [] as Array<{ email: string; purpose: string; code: string }>,
}));

vi.mock("node:dns/promises", () => ({
  resolveMx: vi.fn(async () => [{ exchange: "mx.example.test", priority: 10 }]),
}));

vi.mock("../src/services/email.service.js", () => ({
  deliverOtp: vi.fn(async (email: string, _userId: string, purpose: string, code: string) => {
    mailState.codes.push({ email, purpose, code });
  }),
  sendWelcomeEmail: vi.fn(async () => {}),
}));

import { app } from "../src/app.js";
import { User } from "../src/models/index.js";
import { OtpChallenge, OtpSend } from "../src/models/otp.js";
import { otpRepository } from "../src/repositories/otp.repository.js";

type ApiClient = { agent: SuperTest<Test>; csrf: string; ip: string };
const authPath = "/api/v1/auth";
let mongo: MongoMemoryServer;

async function createClient(ip: string): Promise<ApiClient> {
  const agent = request.agent(app);
  const response = await agent.get(`${authPath}/csrf`);
  return { agent, csrf: response.body.csrfToken as string, ip };
}

function post(client: ApiClient, path: string, body: Record<string, unknown>) {
  return client.agent
    .post(`${authPath}/${path}`)
    .set("X-CSRF-Token", client.csrf)
    .set("X-Forwarded-For", client.ip)
    .send(body);
}

function registration(email: string, mobile = "6306843661") {
  return {
    fullName: "Test Member",
    email,
    mobile,
    password: "A-safe-password-2026",
    dateOfBirth: "1990-01-20",
    consent: true,
    language: "en",
  };
}

async function createVerifiedMember(client: ApiClient, email: string, mobile?: string): Promise<string> {
  const registered = await post(client, "register", registration(email, mobile));
  expect(registered.status).toBe(201);
  const code = mailState.codes.at(-1)?.code;
  if (!code) throw new Error("The test mail transport did not capture a verification code.");
  const verified = await post(client, "verify", { identity: email, code });
  expect(verified.status).toBe(200);
  return code;
}

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  await Promise.all([User.init(), OtpChallenge.init(), OtpSend.init()]);
}, 60_000);

beforeEach(async () => {
  mailState.codes.length = 0;
  await Promise.all([User.deleteMany({}), OtpChallenge.deleteMany({}), OtpSend.deleteMany({})]);
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

describe("authentication API", () => {
  it("registers, blocks pre-verification login, then verifies and logs in", async () => {
    const client = await createClient("198.51.100.11");
    const email = "member@example.test";
    const registered = await post(client, "register", registration(email));
    expect(registered.status).toBe(201);
    expect(registered.body).not.toHaveProperty("developmentOtp");
    expect(mailState.codes).toHaveLength(1);

    const stored = await OtpChallenge.findOne({ purpose: "email_verify" }).select("+codeHash").lean();
    expect(stored?.codeHash).toMatch(/^[0-9a-f]{64}$/);
    expect(stored?.codeHash).not.toBe(mailState.codes[0]?.code);

    const beforeVerification = await post(client, "login", { identity: email, password: "A-safe-password-2026" });
    expect(beforeVerification.status).toBe(403);
    expect(beforeVerification.body.code).toBe("ACCOUNT_UNVERIFIED");
    expect(beforeVerification.body.error).toContain("Verify your email");

    const verified = await post(client, "verify", { identity: email, code: mailState.codes[0]!.code });
    expect(verified.status).toBe(200);
    expect(verified.body.next).toBe("onboarding");

    const login = await post(client, "login", { identity: email, password: "A-safe-password-2026" });
    expect(login.status).toBe(200);
    expect(login.body.accessToken).toEqual(expect.any(String));
  });

  it("normalizes email and Indian mobile identities during sign-in", async () => {
    const client = await createClient("198.51.100.17");
    const email = "member-login@example.test";
    await createVerifiedMember(client, email);

    const emailLogin = await post(client, "login", {
      identity: "  MEMBER-LOGIN@EXAMPLE.TEST ",
      password: "A-safe-password-2026",
    });
    const mobileLogin = await post(client, "login", {
      identity: " 06306843661 ",
      password: "A-safe-password-2026",
    });

    expect(emailLogin.status).toBe(200);
    expect(mobileLogin.status).toBe(200);
  });

  it("distinguishes missing accounts from incorrect passwords", async () => {
    const client = await createClient("198.51.100.18");
    const missing = await post(client, "login", {
      identity: "missing@example.test",
      password: "A-safe-password-2026",
    });
    expect(missing.status).toBe(401);
    expect(missing.body.code).toBe("ACCOUNT_NOT_FOUND");
    expect(missing.body.error).toContain("No account was found");

    const email = "wrong-password@example.test";
    await createVerifiedMember(client, email);
    const wrongPassword = await post(client, "login", { identity: email, password: "incorrect-password" });
    expect(wrongPassword.status).toBe(401);
    expect(wrongPassword.body.code).toBe("PASSWORD_INCORRECT");
    expect(wrongPassword.body.details.attemptsLeft).toBe(4);
  });

  it("locks a member after five incorrect passwords and reports the remaining time", async () => {
    const client = await createClient("198.51.100.19");
    const email = "locked-account@example.test";
    await createVerifiedMember(client, email);

    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const response = await post(client, "login", { identity: email, password: "incorrect-password" });
      if (attempt < 5) {
        expect(response.status).toBe(401);
        expect(response.body.code).toBe("PASSWORD_INCORRECT");
      } else {
        expect(response.status).toBe(429);
        expect(response.body.code).toBe("ACCOUNT_LOCKED");
        expect(response.body.details.retryAfterSeconds).toBeGreaterThan(0);
        expect(response.body.error).toContain("Too many sign-in attempts");
      }
    }

    const correctPassword = await post(client, "login", { identity: email, password: "A-safe-password-2026" });
    expect(correctPassword.status).toBe(429);
    expect(correctPassword.body.code).toBe("ACCOUNT_LOCKED");
  });

  it("validates the authenticated session, refreshes it, and logs out", async () => {
    const client = await createClient("198.51.100.20");
    const email = "session-flow@example.test";
    await createVerifiedMember(client, email);

    const login = await post(client, "login", { identity: email, password: "A-safe-password-2026" });
    expect(login.status).toBe(200);
    const me = await client.agent.get("/api/v1/me").set("Authorization", `Bearer ${login.body.accessToken as string}`);
    expect(me.status).toBe(200);
    expect(me.body.user.isEmailVerified).toBe(true);

    const refreshed = await post(client, "refresh", {});
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.accessToken).toEqual(expect.any(String));

    const logout = await post(client, "logout", {});
    expect(logout.status).toBe(200);
    expect(logout.body.message).toBe("Signed out.");
    const afterLogout = await post(client, "refresh", {});
    expect(afterLogout.status).toBe(401);
  });

  it("rejects disposable addresses and duplicate normalized mobile numbers", async () => {
    const client = await createClient("198.51.100.12");
    const disposable = await post(client, "register", registration("member@mailinator.com"));
    expect(disposable.status).toBe(422);
    expect(disposable.body.code).toBe("EMAIL_DISPOSABLE");
    expect(await User.countDocuments()).toBe(0);

    const first = await post(client, "register", registration("first@example.test", "06306843661"));
    expect(first.status).toBe(201);
    const duplicateMobile = await post(client, "register", registration("second@example.test", "+916306843661"));
    expect(duplicateMobile.status).toBe(409);
    const duplicateEmail = await post(client, "register", registration("first@example.test", "9630684361"));
    expect(duplicateEmail.status).toBe(409);
    expect(await User.countDocuments()).toBe(1);
  });

  it("uses an enumeration-safe verification resend response", async () => {
    const client = await createClient("198.51.100.13");
    await post(client, "register", registration("existing@example.test"));
    const existing = await post(client, "request-verification", { identity: "existing@example.test" });
    const unknown = await post(client, "request-verification", { identity: "unknown@example.test" });
    expect(existing.body).toEqual(unknown.body);
    expect(existing.body.resendAvailableInSeconds).toBeGreaterThan(0);
  });

  it("resets a password through the one-time email link without revealing account existence", async () => {
    const client = await createClient("198.51.100.14");
    const email = "reset@example.test";
    await createVerifiedMember(client, email);
    const user = await User.findOne({ email });
    await OtpSend.updateOne({ userId: user?._id }, { $set: { lastSentAt: new Date(Date.now() - 61_000) } });

    const known = await post(client, "forgot-password", { identity: email });
    const unknown = await post(client, "forgot-password", { identity: "unknown@example.test" });
    expect(known.body.message).toBe(unknown.body.message);

    const resetCode = mailState.codes.at(-1)?.code;
    expect(resetCode).toBeDefined();
    const reset = await post(client, "reset-password", {
      identity: email,
      code: resetCode,
      password: "A-new-password-2026",
    });
    expect(reset.status, JSON.stringify(reset.body)).toBe(200);
    const login = await post(client, "login", { identity: email, password: "A-new-password-2026" });
    expect(login.status).toBe(200);

    const reused = await post(client, "reset-password", {
      identity: email,
      code: resetCode,
      password: "Another-password-2026",
    });
    expect(reused.status).toBe(400);
  });

  it("rate-limits each verification endpoint by client IP", async () => {
    const client = await createClient("198.51.100.15");
    let lastResponse;
    for (let attempt = 0; attempt < 22; attempt += 1) {
      lastResponse = await post(client, "verify", { identity: "nobody@example.test", code: "123456" });
    }
    expect(lastResponse?.status).toBe(429);
  });

  it("allows one resend per minute while enforcing five sends in the rolling hour", async () => {
    const user = await User.create({
      fullName: "Rate Limited",
      email: "rate-limit@example.test",
      mobile: "+916306843661",
      passwordHash: "unused",
      dateOfBirth: new Date("1990-01-20"),
      consentAcceptedAt: new Date(),
    });
    let now = new Date("2026-01-01T00:00:00.000Z");
    expect((await otpRepository.reserveSend(user.id, now)).allowed).toBe(true);
    expect((await otpRepository.reserveSend(user.id, now)).allowed).toBe(false);
    for (let send = 1; send < 5; send += 1) {
      now = new Date(now.getTime() + 60_000);
      expect((await otpRepository.reserveSend(user.id, now)).allowed).toBe(true);
    }
    now = new Date(now.getTime() + 60_000);
    expect((await otpRepository.reserveSend(user.id, now)).allowed).toBe(false);
  });

  it("rejects users who are under 18", async () => {
    const client = await createClient("198.51.100.16");
    const response = await post(client, "register", {
      ...registration("young@example.test"),
      dateOfBirth: "2015-01-20",
    });
    expect(response.status).toBe(422);
    expect(response.body.code).toBe("ADULTS_ONLY");
  });
});
