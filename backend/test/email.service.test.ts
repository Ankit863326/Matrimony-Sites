import { beforeEach, describe, expect, it, vi } from "vitest";

const mailState = vi.hoisted(() => ({
  messages: [] as Array<{ to: string; subject: string; html: string; text: string }>,
}));

vi.mock("nodemailer", () => ({
  default: {
    createTransport: () => ({
      sendMail: async (message: { to: string; subject: string; html: string; text: string }) => {
        mailState.messages.push(message);
      },
    }),
  },
}));
vi.mock("../src/config/env.js", () => ({
  env: {
    NODE_ENV: "test",
    SMTP_HOST: "smtp.example.test",
    SMTP_PORT: 587,
    SMTP_USER: "test-user",
    SMTP_PASS: "test-password",
    EMAIL_FROM: "club@example.test",
    CLIENT_URL: "https://club.example.test",
  },
  isSmtpConfigured: true,
}));

import { deliverOtp } from "../src/services/email.service.js";

describe("transactional email delivery", () => {
  beforeEach(() => {
    mailState.messages.length = 0;
  });

  it("sends password reset OTPs as one-time set-password links", async () => {
    await deliverOtp("member@example.test", "user-id", "password_reset", "654321", "en");

    expect(mailState.messages).toHaveLength(1);
    expect(mailState.messages[0]?.subject).toContain("Reset your password");
    expect(mailState.messages[0]?.html).toContain(
      "https://club.example.test/#reset-password?identity=member%40example.test&code=654321",
    );
    expect(mailState.messages[0]?.text).toContain("Set a new password");
  });

  it("sends verification OTPs in the verification template", async () => {
    await deliverOtp("member@example.test", "user-id", "email_verify", "654321", "en");

    expect(mailState.messages[0]?.subject).toContain("Verify your email");
    expect(mailState.messages[0]?.text).toContain("654321");
  });
});
