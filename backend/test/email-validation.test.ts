import { describe, expect, it, vi } from "vitest";
import { validateRegistrationEmail } from "../src/services/email-validation.service.js";

describe("registration email validation", () => {
  it("checks MX records for a non-disposable domain", async () => {
    const lookupMx = vi.fn(async () => [{ exchange: "mx.example.test", priority: 10 }]);
    await expect(validateRegistrationEmail("member@example.test", lookupMx)).resolves.toBeUndefined();
    expect(lookupMx).toHaveBeenCalledWith("example.test");
  });

  it("rejects disposable domains before attempting DNS resolution", async () => {
    const lookupMx = vi.fn();
    await expect(validateRegistrationEmail("member@mailinator.com", lookupMx)).rejects.toMatchObject({
      code: "EMAIL_DISPOSABLE",
    });
    expect(lookupMx).not.toHaveBeenCalled();
  });

  it("rejects domains without MX records and distinguishes transient DNS errors", async () => {
    await expect(validateRegistrationEmail("member@example.test", async () => [])).rejects.toMatchObject({
      code: "EMAIL_MX_MISSING",
    });
    await expect(
      validateRegistrationEmail("member@example.test", async () => [{ exchange: ".", priority: 0 }]),
    ).rejects.toMatchObject({ code: "EMAIL_MX_MISSING" });
    const unavailable = Object.assign(new Error("Temporary resolver error"), { code: "EAI_AGAIN" });
    await expect(
      validateRegistrationEmail("member@example.test", async () => {
        throw unavailable;
      }),
    ).rejects.toMatchObject({ code: "EMAIL_MX_UNAVAILABLE" });
  });
});
