import { describe, expect, it } from "vitest";
import { getPagination } from "../src/utils/http.js";

describe("pagination", () => { it("bounds page and limit", () => { expect(getPagination({ page: "-3", limit: "999" })).toEqual({ page: 1, limit: 50, skip: 0 }); }); });
