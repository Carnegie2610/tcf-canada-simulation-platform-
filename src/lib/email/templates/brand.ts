// Shared Objectif 4C2 email branding: colours, logo header and page frame.
// Used by the emails the app sends itself (welcome) and by the Supabase Auth
// templates generated from code (login code), so they all look the same.
//
// Email clients ignore stylesheets and Tailwind, so this uses table layout and
// inline styles only (the CLAUDE.md Tailwind rule applies to the app UI, not
// to email HTML).

export const WHATSAPP_CONTACT_URL = "https://wa.me/237650241086";
export const LOGO_URL = "https://objectif4c2.com/icon-rounded.png";

export const COLORS = {
  brandRed: "#E63329",
  ink: "#0B1120",
  body: "#334155",
  muted: "#64748B",
  border: "#E2E8F0",
  panel: "#F8FAFC",
  page: "#F1F5F9",
  white: "#FFFFFF",
} as const;

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface EmailDocumentInput {
  /** Document title (usually the subject). Escaped here. */
  title: string;
  /** Hidden preview line shown by inboxes after the subject. Escaped here. */
  preheader: string;
  /** Already-escaped `<tr>` rows placed in the card, below the logo header. */
  rows: string;
}

/** Full HTML document: grey page, white card, dark header with the logo. */
export function renderEmailDocument({ title, preheader, rows }: EmailDocumentInput): string {
  const e = escapeHtml;
  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="color-scheme" content="light" />
  <title>${e(title)}</title>
</head>
<body style="margin:0;padding:0;background:${COLORS.page};font-family:Inter,'Segoe UI',Helvetica,Arial,sans-serif;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${e(preheader)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLORS.page};">
    <tr>
      <td align="center" style="padding:32px 12px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:${COLORS.white};border-radius:12px;overflow:hidden;border:1px solid ${COLORS.border};">
          <tr>
            <td style="background:${COLORS.ink};padding:24px 32px;border-bottom:4px solid ${COLORS.brandRed};">
              <table role="presentation" cellpadding="0" cellspacing="0">
                <tr>
                  <td valign="middle"><img src="${LOGO_URL}" width="40" height="40" alt="Objectif 4C2" style="display:block;border:0;border-radius:8px;" /></td>
                  <td valign="middle" style="padding-left:12px;font-size:18px;font-weight:800;color:${COLORS.white};">Objectif 4C2 <span style="font-weight:500;color:#CBD5E1;">pour tous</span></td>
                </tr>
              </table>
            </td>
          </tr>${rows}
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
