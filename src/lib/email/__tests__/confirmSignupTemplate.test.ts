import { describe, it, expect } from "vitest";
import { buildConfirmUrl, renderConfirmSignupEmail } from "../templates/confirmSignup";

describe("confirm sign-up email", () => {
  it("builds the /auth/confirm link with the token and type", () => {
    expect(buildConfirmUrl("https://objectif4c2.com", "abc", "magiclink")).toBe(
      "https://objectif4c2.com/auth/confirm?token_hash=abc&type=magiclink"
    );
  });

  it("escapes user values and includes the link in both parts", () => {
    const url = buildConfirmUrl("https://objectif4c2.com", "tok");
    const r = renderConfirmSignupEmail({ firstName: "<Awa>", email: "awa@example.com", confirmUrl: url });
    expect(r.html).toContain("&lt;Awa&gt;");
    expect(r.html).not.toContain("<Awa>");
    expect(r.html).toContain("token_hash=tok&amp;type=signup");
    expect(r.text).toContain(url);
  });
});
