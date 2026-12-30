import { resolveMx } from "node:dns/promises";
import type { MxRecord } from "node:dns";
import { createRequire } from "node:module";
import { AppError } from "../utils/http.js";

const require = createRequire(import.meta.url);
const disposableDomains: readonly string[] = require("disposable-email-domains");
const disposableDomainSet = new Set(disposableDomains.map((domain) => domain.toLowerCase()));
type MxResolver = (domain: string) => Promise<MxRecord[]>;

export async function validateRegistrationEmail(email: string, lookupMx: MxResolver = resolveMx): Promise<void> {
  const domain = email.split("@").at(-1)?.toLowerCase();
  if (!domain) throw new AppError(422, "Enter a valid email address.", "EMAIL_INVALID");
  if (disposableDomainSet.has(domain)) {
    throw new AppError(422, "Please use a non-disposable email address.", "EMAIL_DISPOSABLE");
  }

  try {
    const records = await lookupMx(domain);
    if (!records.some((record) => record.exchange !== ".")) {
      throw new AppError(422, "This email domain cannot receive email.", "EMAIL_MX_MISSING");
    }
  } catch (error) {
    if (error instanceof AppError) throw error;
    const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
    if (code === "ENODATA" || code === "ENOTFOUND" || code === "EAI_NONAME") {
      throw new AppError(422, "This email domain cannot receive email.", "EMAIL_MX_MISSING");
    }
    throw new AppError(
      503,
      "Email domain validation is temporarily unavailable. Please try again.",
      "EMAIL_MX_UNAVAILABLE",
    );
  }
}
