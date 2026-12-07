import { describe, it, expect } from "vitest";
import {
  buildLoginUrl,
  escapeHtml,
  firstNameFrom,
  formatExpiryFr,
  renderWelcomeEmail,
  type WelcomeEmailInput,
} from "../templates/welcome";

const base: WelcomeEmailInput = {
  firstName: "Awa",
  email: "awa@example.com",
  planLabels: ["Forfait Standard"],
  eeQuota: 80,
  eoQuota: 0,
  expiresAt: "2027-01-15T12:00:00.000Z",
  loginUrl: "https://objectif4c2.com/login?email=awa%40example.com",
};

describe("escapeHtml", () => {
  it("escapes all HTML-significant characters", () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;"
    );
  });
});

describe("buildLoginUrl", () => {
  it("URL-encodes the email and strips trailing slashes", () => {
    expect(buildLoginUrl("https://objectif4c2.com/", "jean+test@example.com")).toBe(
      "https://objectif4c2.com/login?email=jean%2Btest%40example.com"
    );
  });

  it("encodes characters that could break out of the query string", () => {
    const url = buildLoginUrl("https://objectif4c2.com", "a&b=c@example.com");
    expect(url).toBe("https://objectif4c2.com/login?email=a%26b%3Dc%40example.com");
    expect(new URL(url).searchParams.get("email")).toBe("a&b=c@example.com");
  });
});

describe("firstNameFrom", () => {
  it("takes the first word and capitalises it", () => {
    expect(firstNameFrom("  awa  Ngono ")).toBe("Awa");
    expect(firstNameFrom("élodie Mballa")).toBe("Élodie");
  });

  it("returns an empty string when there is no name", () => {
    expect(firstNameFrom("")).toBe("");
    expect(firstNameFrom(null)).toBe("");
  });
});

describe("formatExpiryFr", () => {
  it("formats in French, Douala time", () => {
    expect(formatExpiryFr("2027-01-15T12:00:00.000Z")).toBe("15 janvier 2027");
  });

  it("returns null for missing or invalid dates", () => {
    expect(formatExpiryFr(null)).toBeNull();
    expect(formatExpiryFr("not-a-date")).toBeNull();
  });
});

describe("renderWelcomeEmail", () => {
  it("personalises the subject and greeting", () => {
    const r = renderWelcomeEmail(base);
    expect(r.subject).toBe("Bienvenue sur Objectif 4C2, Awa 🎉");
    expect(r.html).toContain("Bonjour Awa,");
    expect(r.text).toContain("Bonjour Awa,");
  });

  it("falls back to a neutral subject and greeting without a name", () => {
    const r = renderWelcomeEmail({ ...base, firstName: "" });
    expect(r.subject).toBe("Bienvenue sur Objectif 4C2 🎉");
    expect(r.html).toContain("Bonjour,");
  });

  it("escapes a malicious name in the HTML", () => {
    const r = renderWelcomeEmail({ ...base, firstName: "<script>alert(1)</script>" });
    expect(r.html).not.toContain("<script>");
    expect(r.html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  });

  it("escapes plan labels and the email address", () => {
    const r = renderWelcomeEmail({
      ...base,
      email: `x"onmouseover="y@example.com`,
      planLabels: ["<b>Pack</b>"],
    });
    expect(r.html).not.toContain("<b>Pack</b>");
    expect(r.html).not.toContain(`x"onmouseover`);
  });

  it("links the sign-in button to the login URL (escaped)", () => {
    const r = renderWelcomeEmail({
      ...base,
      loginUrl: "https://objectif4c2.com/login?email=a%40b.com&x=1",
    });
    expect(r.html).toContain("Se connecter à mon compte");
    expect(r.html).toContain('href="https://objectif4c2.com/login?email=a%40b.com&amp;x=1"');
    expect(r.text).toContain("https://objectif4c2.com/login?email=a%40b.com&x=1");
  });

  it("shows only quotas greater than zero", () => {
    const eeOnly = renderWelcomeEmail(base);
    expect(eeOnly.html).toContain("80 simulations d&#39;expression écrite");
    expect(eeOnly.html).not.toContain("expression orale");

    const eoOnly = renderWelcomeEmail({ ...base, eeQuota: 0, eoQuota: 1 });
    expect(eoOnly.html).toContain("1 simulation d&#39;expression orale");
    expect(eoOnly.html).not.toContain("expression écrite</td>");
    expect(eoOnly.text).toContain("- 1 simulation d'expression orale");
    expect(eoOnly.text).not.toContain("expression écrite");
  });

  it("omits the plan box entirely when there is nothing to show", () => {
    const r = renderWelcomeEmail({
      ...base,
      planLabels: [],
      eeQuota: null,
      eoQuota: 0,
      expiresAt: null,
    });
    expect(r.html).not.toContain("Votre formule");
    expect(r.text).not.toContain("VOTRE FORMULE");
  });

  it("includes the expiry date and every plan label", () => {
    const r = renderWelcomeEmail({ ...base, planLabels: ["Forfait Standard", "Forfait Oral Essentiel"] });
    expect(r.html).toContain("Accès valable jusqu'au 15 janvier 2027");
    expect(r.html).toContain("Forfait Oral Essentiel");
  });

  it("never contains a password or code, and points to password reset", () => {
    const r = renderWelcomeEmail(base);
    expect(r.html).toContain("Mot de passe oublié");
    expect(r.text.toLowerCase()).not.toContain("code");
  });

  it("produces a plain-text version with the essentials", () => {
    const r = renderWelcomeEmail(base);
    expect(r.text).not.toContain("<");
    expect(r.text).toContain("Identifiant : awa@example.com");
    expect(r.text).toContain("POUR BIEN DÉMARRER");
    expect(r.text).toContain("https://wa.me/237650241086");
  });
});
