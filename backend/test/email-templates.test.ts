import { describe, expect, it } from "vitest";
import { passwordResetEmail, verificationEmail, welcomeEmail } from "../src/services/email-templates.js";

describe("transactional email templates", () => {
  it.each(["en", "hi"] as const)("renders %s templates as branded HTML and plain text", (language) => {
    const verify = verificationEmail("123456", language);
    const welcome = welcomeEmail(language);
    const reset = passwordResetEmail("https://example.test/#reset-password", language);
    for (const template of [verify, welcome, reset]) {
      expect(template.html).toContain("Lovely Friendship Club");
      expect(template.html).toContain("<html lang=");
      expect(template.text).toContain("Lovely Friendship Club");
    }
    expect(verify.text).toContain("123456");
    expect(reset.html).toContain("https://example.test/#reset-password");
    expect(reset.text).toContain("https://example.test/#reset-password");
  });
});
