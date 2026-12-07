import { describe, it, expect } from "vitest";
import { parseLoginEmailParam } from "../loginEmailParam";

describe("parseLoginEmailParam", () => {
  it("returns a normalized valid email", () => {
    expect(parseLoginEmailParam("  Awa@Example.COM ")).toBe("awa@example.com");
  });

  it("uses the first value when repeated", () => {
    expect(parseLoginEmailParam(["a@example.com", "b@example.com"])).toBe("a@example.com");
  });

  it("rejects missing or invalid values", () => {
    expect(parseLoginEmailParam(undefined)).toBeUndefined();
    expect(parseLoginEmailParam("")).toBeUndefined();
    expect(parseLoginEmailParam("not-an-email")).toBeUndefined();
    expect(parseLoginEmailParam("<script>@x")).toBeUndefined();
  });
});
