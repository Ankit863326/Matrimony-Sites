import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./api/client", () => ({
  ApiError: class extends Error {
    code?: string;
    constructor(message: string, code?: string) {
      super(message);
      this.code = code;
    }
  },
  api: vi.fn(),
}));

import { api } from "./api/client";
import { HomeProfiles } from "./App";

const apiMock = vi.mocked(api);

describe("homepage member profiles", () => {
  afterEach(() => vi.clearAllMocks());

  it("shows loading then empty states for an empty live directory", async () => {
    apiMock.mockResolvedValueOnce({ data: [] });
    render(<HomeProfiles token="" onRoute={vi.fn()} />);

    expect(screen.getByRole("status").textContent).toContain("Loading member profiles");
    expect(await screen.findByText("There are no visible member profiles yet.")).toBeTruthy();
    expect(apiMock).toHaveBeenCalledWith("/profiles?limit=3", {}, "");
  });

  it("shows a live profile and offers retry after a load error", async () => {
    apiMock
      .mockRejectedValueOnce(new Error("Directory unavailable."))
      .mockResolvedValueOnce({
        data: [{
          id: "profile-1",
          userId: "member-1",
          displayName: "Meera",
          gender: "WOMAN",
          city: "Delhi",
          country: "India",
          bio: "Enjoys art walks.",
          interests: ["Art", "Culture"],
        }],
      });
    render(<HomeProfiles token="member-token" onRoute={vi.fn()} />);

    expect((await screen.findByRole("alert")).textContent).toContain("Directory unavailable.");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect((await screen.findByRole("heading", { name: "Meera" })).textContent).toBe("Meera");
    expect(apiMock).toHaveBeenCalledTimes(2);
  });
});
