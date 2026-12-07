import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { LOGO_URL, COLORS } from "../templates/brand";
import {
  LOGIN_CODE_SUBJECT,
  renderLoginCodeEmail,
  renderSupabaseLoginCodeTemplate,
  SUPABASE_TEMPLATE_VARS,
} from "../templates/loginCode";

const ROOT = path.resolve(__dirname, "../../../..");

function preheaderOf(html: string): string {
  return /<div style="display:none;[^"]*">([^<]*)<\/div>/.exec(html)?.[1] ?? "";
}

describe("renderLoginCodeEmail", () => {
  const { subject, html } = renderLoginCodeEmail({ code: "48201937", email: "admin@example.com" });

  it("shows the code and the recipient address", () => {
    expect(html).toContain(">48201937</td>");
    expect(html).toContain("envoyé à admin@example.com");
  });

  it("uses the same branding as the welcome email", () => {
    expect(html).toContain(LOGO_URL);
    expect(html).toContain(COLORS.brandRed);
    expect(html).toContain('<html lang="fr">');
    expect(html).toContain("Votre code de connexion");
  });

  it("keeps the code out of the subject and the inbox preview line", () => {
    expect(subject).toBe(LOGIN_CODE_SUBJECT);
    expect(subject).not.toContain("48201937");
    expect(preheaderOf(html)).not.toBe("");
    expect(preheaderOf(html)).not.toContain("48201937");
  });

  it("escapes interpolated values", () => {
    const out = renderLoginCodeEmail({ code: "<b>1</b>", email: `"x"@example.com<script>` }).html;
    expect(out).toContain("&lt;b&gt;1&lt;/b&gt;");
    expect(out).toContain("&quot;x&quot;@example.com&lt;script&gt;");
    expect(out).not.toContain("<script>");
  });
});

describe("renderSupabaseLoginCodeTemplate", () => {
  const { html } = renderSupabaseLoginCodeTemplate();

  it("contains exactly the Supabase code and email placeholders, once each", () => {
    expect(html.split(SUPABASE_TEMPLATE_VARS.code)).toHaveLength(2);
    expect(html.split(SUPABASE_TEMPLATE_VARS.email)).toHaveLength(2);
    // Any other "{{" would be parsed by Supabase's Go template engine and break the email.
    expect(html.match(/\{\{[^}]*\}\}/g)).toEqual(["{{ .Token }}", "{{ .Email }}"]);
  });

  it("has no magic sign-in link: the code is the only way in", () => {
    expect(html).not.toContain("ConfirmationURL");
    expect(html).not.toContain("TokenHash");
  });

  // Regenerate after changing the template: pnpm test -u
  it("matches the committed supabase/templates/magic_link.html", async () => {
    await expect(html).toMatchFileSnapshot(path.join(ROOT, "supabase/templates/magic_link.html"));
  });

  it("is wired into supabase/config.toml with the same subject", () => {
    const config = readFileSync(path.join(ROOT, "supabase/config.toml"), "utf-8");
    const section = /\[auth\.email\.template\.magic_link\]\n([\s\S]*?)(?:\n\[|\n#\s*\[|$)/.exec(config)?.[1] ?? "";
    expect(section).toContain(`subject = "${LOGIN_CODE_SUBJECT}"`);
    expect(section).toContain('content_path = "./supabase/templates/magic_link.html"');
  });
});
