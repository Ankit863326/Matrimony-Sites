import { type ClipboardEvent, type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from "react";
import { ApiError } from "../api/client";

type EmailVerificationProps = {
  language: "en" | "hi";
  email: string;
  expiresInSeconds: number;
  resendAvailableInSeconds: number;
  onVerify: (code: string) => Promise<void>;
  onResend: () => Promise<number>;
  onChangeEmail: () => void;
};

const copy = {
  en: {
    title: "Check your email",
    intro: "Enter the six-digit code sent to",
    digit: (index: number) => `Digit ${index} of 6`,
    expiry: "Code expires in",
    expired: "This code has expired. Request a new one.",
    resend: "Resend code",
    resendIn: (seconds: number) => `Resend available in ${seconds} seconds`,
    change: "Change email",
    verify: "Verify email",
    verifying: "Verifying…",
  },
  hi: {
    title: "अपना ईमेल देखें",
    intro: "इस पते पर भेजा गया छह अंकों का कोड दर्ज करें",
    digit: (index: number) => `6 में से अंक ${index}`,
    expiry: "कोड समाप्त होने में",
    expired: "यह कोड समाप्त हो गया है। नया कोड माँगें।",
    resend: "कोड फिर भेजें",
    resendIn: (seconds: number) => `${seconds} सेकंड बाद कोड फिर भेज सकते हैं`,
    change: "ईमेल बदलें",
    verify: "ईमेल सत्यापित करें",
    verifying: "सत्यापित हो रहा है…",
  },
} as const;

function formatCountdown(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
    .toString()
    .padStart(2, "0");
  const remainder = (seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${remainder}`;
}

function digitsOnly(value: string): string {
  return value.replace(/\D/g, "").slice(0, 6);
}

export function EmailVerification({
  language,
  email,
  expiresInSeconds,
  resendAvailableInSeconds,
  onVerify,
  onResend,
  onChangeEmail,
}: EmailVerificationProps) {
  const t = copy[language];
  const [digits, setDigits] = useState<string[]>(Array(6).fill(""));
  const [secondsLeft, setSecondsLeft] = useState(expiresInSeconds);
  const [resendSeconds, setResendSeconds] = useState(resendAvailableInSeconds);
  const [message, setMessage] = useState("");
  const [hasError, setHasError] = useState(false);
  const [shaking, setShaking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [lockedUntil, setLockedUntil] = useState<number | null>(null);
  const inputs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    inputs.current[0]?.focus();
    const timer = window.setInterval(() => {
      setSecondsLeft((value) => Math.max(0, value - 1));
      setResendSeconds((value) => Math.max(0, value - 1));
      setLockedUntil((value) => (value && value <= Date.now() ? null : value));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const verify = async (value: string) => {
    if (value.length !== 6 || submitting || secondsLeft === 0 || lockedUntil) return;
    setSubmitting(true);
    setMessage("");
    setHasError(false);
    try {
      await onVerify(value);
    } catch (error) {
      const response = error instanceof ApiError ? error : null;
      setHasError(true);
      setShaking(true);
      setMessage(
        response?.message || (language === "hi" ? "कोड सत्यापित नहीं हो सका।" : "We could not verify that code."),
      );
      const lockValue = response?.details?.lockedUntil;
      const lockTime = typeof lockValue === "string" ? Date.parse(lockValue) : null;
      if (response?.code === "OTP_LOCKED")
        setLockedUntil(lockTime && lockTime > Date.now() ? lockTime : Date.now() + 15 * 60 * 1000);
      if (response?.code === "OTP_EXPIRED") setSecondsLeft(0);
      window.setTimeout(() => setShaking(false), 500);
    } finally {
      setSubmitting(false);
    }
  };

  const updateDigits = (index: number, input: string) => {
    const incoming = digitsOnly(input);
    const next = [...digits];
    if (incoming.length > 1) {
      incoming.split("").forEach((digit, offset) => {
        if (index + offset < next.length) next[index + offset] = digit;
      });
      const focusIndex = Math.min(index + incoming.length, next.length - 1);
      setDigits(next);
      inputs.current[focusIndex]?.focus();
      if (next.every(Boolean)) void verify(next.join(""));
      return;
    }
    next[index] = incoming;
    setDigits(next);
    setMessage("");
    setHasError(false);
    if (incoming && index < next.length - 1) inputs.current[index + 1]?.focus();
    if (next.every(Boolean)) void verify(next.join(""));
  };

  const handlePaste = (event: ClipboardEvent<HTMLInputElement>, index: number) => {
    const pasted = digitsOnly(event.clipboardData.getData("text"));
    if (!pasted) return;
    event.preventDefault();
    updateDigits(index, pasted);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>, index: number) => {
    if (event.key === "Backspace" && !digits[index] && index > 0) {
      inputs.current[index - 1]?.focus();
    } else if (event.key === "ArrowLeft" && index > 0) {
      event.preventDefault();
      inputs.current[index - 1]?.focus();
    } else if (event.key === "ArrowRight" && index < 5) {
      event.preventDefault();
      inputs.current[index + 1]?.focus();
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void verify(digits.join(""));
  };

  const resend = async () => {
    if (resendSeconds > 0 || resending) return;
    setResending(true);
    setMessage("");
    try {
      const delay = await onResend();
      setResendSeconds(Math.max(1, delay));
      setSecondsLeft(expiresInSeconds);
      setDigits(Array(6).fill(""));
      inputs.current[0]?.focus();
      setMessage(language === "hi" ? "नया कोड भेज दिया गया है।" : "A new code has been sent.");
      setHasError(false);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : language === "hi"
            ? "कोड फिर नहीं भेजा जा सका।"
            : "The code could not be resent.",
      );
      setHasError(true);
    } finally {
      setResending(false);
    }
  };

  return (
    <section className="otp-screen" aria-labelledby="otp-title">
      <p className="eyebrow">{language === "hi" ? "ईमेल सत्यापन" : "EMAIL VERIFICATION"}</p>
      <h1 id="otp-title">{t.title}</h1>
      <p className="otp-intro">
        {t.intro} <strong>{email}</strong>.
      </p>
      <form onSubmit={handleSubmit}>
        <div
          className={`otp-inputs${hasError ? " invalid" : ""}${shaking ? " shake" : ""}`}
          role="group"
          aria-label={language === "hi" ? "छह अंकों का सत्यापन कोड" : "Six-digit verification code"}
        >
          {digits.map((digit, index) => (
            <input
              key={index}
              ref={(element) => {
                inputs.current[index] = element;
              }}
              aria-label={t.digit(index + 1)}
              aria-invalid={hasError}
              autoComplete="one-time-code"
              inputMode="numeric"
              maxLength={6}
              pattern="[0-9]*"
              type="text"
              value={digit}
              onChange={(event) => updateDigits(index, event.target.value)}
              onPaste={(event) => handlePaste(event, index)}
              onKeyDown={(event) => handleKeyDown(event, index)}
              disabled={secondsLeft === 0 || Boolean(lockedUntil) || submitting}
            />
          ))}
        </div>
        <div className="otp-clock" role="timer" aria-live="polite">
          {secondsLeft > 0 ? (
            <span>
              {t.expiry} <strong>{formatCountdown(secondsLeft)}</strong>
            </span>
          ) : (
            <span className="otp-expired">{t.expired}</span>
          )}
        </div>
        <p className="otp-status" role={hasError ? "alert" : "status"} aria-live="polite">
          {message}
        </p>
        <button
          className="otp-submit"
          type="submit"
          disabled={submitting || secondsLeft === 0 || Boolean(lockedUntil) || digits.some((digit) => !digit)}
        >
          {submitting ? t.verifying : t.verify}
        </button>
      </form>
      <div className="otp-resend">
        <button type="button" onClick={() => void resend()} disabled={resendSeconds > 0 || resending}>
          {resending ? t.verifying : t.resend}
        </button>
        {resendSeconds > 0 && <span aria-live="polite">{t.resendIn(resendSeconds)}</span>}
      </div>
      <button className="otp-change-email" type="button" onClick={onChangeEmail}>
        {t.change}
      </button>
    </section>
  );
}
