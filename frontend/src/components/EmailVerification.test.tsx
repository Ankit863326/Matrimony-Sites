import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { EmailVerification } from "./EmailVerification";

describe("EmailVerification", () => {
  it("renders accessible numeric one-time-code inputs and auto-submits a pasted code", async () => {
    const onVerify = vi.fn(async () => {});
    render(
      <EmailVerification
        language="en"
        email="member@example.test"
        expiresInSeconds={600}
        resendAvailableInSeconds={60}
        onVerify={onVerify}
        onResend={async () => 60}
        onChangeEmail={vi.fn()}
      />,
    );

    const firstDigit = screen.getByRole("textbox", { name: "Digit 1 of 6" });
    const inputs = screen.getAllByRole("textbox");
    expect(inputs).toHaveLength(6);
    expect(firstDigit.getAttribute("inputmode")).toBe("numeric");
    expect(firstDigit.getAttribute("autocomplete")).toBe("one-time-code");
    expect(firstDigit.getAttribute("maxlength")).toBe("6");

    fireEvent.change(firstDigit, { target: { value: "482951" } });
    await waitFor(() => expect(onVerify).toHaveBeenCalledWith("482951"));
    expect(inputs.map((input) => (input as HTMLInputElement).value)).toEqual(["4", "8", "2", "9", "5", "1"]);
  });

  it("shows Hindi labels and returns focus on backspace", () => {
    render(
      <EmailVerification
        language="hi"
        email="member@example.test"
        expiresInSeconds={600}
        resendAvailableInSeconds={60}
        onVerify={vi.fn(async () => {})}
        onResend={async () => 60}
        onChangeEmail={vi.fn()}
      />,
    );
    const firstDigit = screen.getByRole("textbox", { name: "6 में से अंक 1" });
    const secondDigit = screen.getByRole("textbox", { name: "6 में से अंक 2" });
    fireEvent.change(firstDigit, { target: { value: "4" } });
    expect(document.activeElement).toBe(secondDigit);
    fireEvent.keyDown(secondDigit, { key: "Backspace" });
    expect(document.activeElement).toBe(firstDigit);
  });
});
