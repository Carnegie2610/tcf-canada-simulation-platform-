// Welcome email sent when a student account is created.
//
// Email clients ignore stylesheets and Tailwind, so this uses table layout and
// inline styles only (the CLAUDE.md Tailwind rule applies to the app UI, not
// to email HTML). Every interpolated value goes through escapeHtml().

export const WHATSAPP_CONTACT_URL = "https://wa.me/237650241086";
const LOGO_URL = "https://objectif4c2.com/icon-rounded.png";

const COLORS = {
  brandRed: "#E63329",
  ink: "#0B1120",
  body: "#334155",
  muted: "#64748B",
  border: "#E2E8F0",
  panel: "#F8FAFC",
  page: "#F1F5F9",
  white: "#FFFFFF",
} as const;

export interface WelcomeEmailInput {
  firstName: string;
  email: string;
  /** Human labels of the packs assigned (EE and/or EO), e.g. "Forfait Standard". */
  planLabels: string[];
  eeQuota: number | null;
  eoQuota: number | null;
  /** ISO date-time the access expires, or null when there is no expiry. */
  expiresAt: string | null;
  loginUrl: string;
}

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

/** Login link with the student's email prefilled on the login form. */
export function buildLoginUrl(appUrl: string, email: string): string {
  return `${appUrl.replace(/\/+$/, "")}/login?email=${encodeURIComponent(email)}`;
}

/** First word of the full name, capitalised; falls back to a neutral greeting word. */
export function firstNameFrom(fullName: string | null | undefined): string {
  const first = (fullName ?? "").trim().split(/\s+/)[0] ?? "";
  if (!first) return "";
  return first.charAt(0).toLocaleUpperCase("fr-FR") + first.slice(1);
}

export function formatExpiryFr(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Africa/Douala",
  }).format(date);
}

function quotaLines(input: WelcomeEmailInput): string[] {
  const lines: string[] = [];
  if (input.eeQuota && input.eeQuota > 0) {
    lines.push(`${input.eeQuota} simulation${input.eeQuota > 1 ? "s" : ""} d'expression écrite`);
  }
  if (input.eoQuota && input.eoQuota > 0) {
    lines.push(`${input.eoQuota} simulation${input.eoQuota > 1 ? "s" : ""} d'expression orale`);
  }
  return lines;
}

const NEXT_STEPS: { title: string; detail: string }[] = [
  {
    title: "Choisissez une épreuve",
    detail: "Expression écrite ou orale, directement depuis votre tableau de bord.",
  },
  {
    title: "Faites une simulation chronométrée",
    detail: "Dans les mêmes conditions que le jour de l'examen TEF / TCF Canada.",
  },
  {
    title: "Recevez votre correction par IA",
    detail: "Votre niveau CECRL estimé et des conseils précis pour progresser.",
  },
];

export function renderWelcomeEmail(input: WelcomeEmailInput): RenderedEmail {
  const name = input.firstName.trim();
  const subject = name
    ? `Bienvenue sur Objectif 4C2, ${name} 🎉`
    : "Bienvenue sur Objectif 4C2 🎉";

  const quotas = quotaLines(input);
  const expiry = formatExpiryFr(input.expiresAt);
  const plans = input.planLabels.filter((p) => p.trim().length > 0);
  const hasPlanBox = plans.length > 0 || quotas.length > 0 || expiry !== null;

  const e = escapeHtml;
  const greeting = name ? `Bonjour ${e(name)},` : "Bonjour,";
  const preheader =
    "Votre compte Objectif 4C2 est prêt — connectez-vous pour commencer votre préparation.";

  const planRows = [
    ...plans.map(
      (p) =>
        `<tr><td style="padding:2px 0;font-size:15px;font-weight:700;color:${COLORS.ink};">${e(p)}</td></tr>`
    ),
    ...quotas.map(
      (q) =>
        `<tr><td style="padding:2px 0;font-size:14px;color:${COLORS.body};">&#10003;&nbsp; ${e(q)}</td></tr>`
    ),
    ...(expiry
      ? [
          `<tr><td style="padding:6px 0 0;font-size:13px;color:${COLORS.muted};">Accès valable jusqu'au ${e(expiry)}</td></tr>`,
        ]
      : []),
  ].join("");

  const planBox = hasPlanBox
    ? `
          <tr>
            <td style="padding:0 32px 24px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLORS.panel};border:1px solid ${COLORS.border};border-left:4px solid ${COLORS.brandRed};border-radius:8px;">
                <tr>
                  <td style="padding:16px 20px;">
                    <p style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:${COLORS.muted};">Votre formule</p>
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${planRows}</table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>`
    : "";

  const steps = NEXT_STEPS.map(
    (s, i) => `
                <tr>
                  <td width="32" valign="top" style="padding:0 0 14px;">
                    <div style="width:24px;height:24px;line-height:24px;border-radius:12px;background:${COLORS.brandRed};color:${COLORS.white};font-size:12px;font-weight:700;text-align:center;">${i + 1}</div>
                  </td>
                  <td valign="top" style="padding:2px 0 14px;font-size:14px;line-height:1.5;color:${COLORS.body};">
                    <strong style="color:${COLORS.ink};">${e(s.title)}</strong><br />${e(s.detail)}
                  </td>
                </tr>`
  ).join("");

  const loginHref = e(input.loginUrl);

  const html = `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="color-scheme" content="light" />
  <title>${e(subject)}</title>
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
          </tr>
          <tr>
            <td style="padding:32px 32px 8px;">
              <h1 style="margin:0 0 16px;font-size:24px;line-height:1.3;color:${COLORS.ink};">Bienvenue à bord ! 🎉</h1>
              <p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:${COLORS.body};">${greeting}</p>
              <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:${COLORS.body};">Votre compte <strong>Objectif 4C2</strong> est activé. Vous pouvez dès maintenant vous entraîner aux épreuves du <strong>TEF et du TCF Canada</strong> dans des conditions réelles d'examen.</p>
            </td>
          </tr>${planBox}
          <tr>
            <td align="center" style="padding:0 32px 8px;">
              <table role="presentation" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="center" style="border-radius:8px;background:${COLORS.brandRed};">
                    <a href="${loginHref}" target="_blank" style="display:inline-block;padding:14px 32px;font-size:16px;font-weight:700;color:${COLORS.white};text-decoration:none;border-radius:8px;">Se connecter à mon compte</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:12px 32px 24px;">
              <p style="margin:0 0 6px;font-size:13px;line-height:1.6;color:${COLORS.body};text-align:center;">Identifiant&nbsp;: <strong style="color:${COLORS.ink};">${e(input.email)}</strong></p>
              <p style="margin:0;font-size:13px;line-height:1.6;color:${COLORS.muted};text-align:center;">Utilisez le mot de passe communiqué par notre équipe. Vous pouvez le changer à tout moment via «&nbsp;Mot de passe oublié&nbsp;?&nbsp;» sur la page de connexion.</p>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 32px 8px;border-top:1px solid ${COLORS.border};">
              <h2 style="margin:20px 0 14px;font-size:16px;color:${COLORS.ink};">Pour bien démarrer</h2>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${steps}
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:4px 32px 28px;">
              <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:${COLORS.body};">Une question&nbsp;? Répondez simplement à cet e-mail ou écrivez-nous sur <a href="${WHATSAPP_CONTACT_URL}" target="_blank" style="color:${COLORS.brandRed};font-weight:700;text-decoration:none;">WhatsApp</a>.</p>
              <p style="margin:0;font-size:14px;line-height:1.6;color:${COLORS.body};">Bonne préparation,<br /><strong style="color:${COLORS.ink};">L'équipe Objectif 4C2</strong></p>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 32px;background:${COLORS.panel};border-top:1px solid ${COLORS.border};">
              <p style="margin:0 0 6px;font-size:12px;line-height:1.5;color:${COLORS.muted};">Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur&nbsp;:<br /><a href="${loginHref}" style="color:${COLORS.muted};word-break:break-all;">${loginHref}</a></p>
              <p style="margin:0;font-size:12px;line-height:1.5;color:${COLORS.muted};">Vous recevez cet e-mail car un compte a été créé pour vous sur Objectif 4C2 pour tous — préparation TEF / TCF Canada.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const textParts: string[] = [
    name ? `Bonjour ${name},` : "Bonjour,",
    "",
    "Bienvenue sur Objectif 4C2 ! Votre compte est activé. Vous pouvez dès maintenant vous entraîner aux épreuves du TEF et du TCF Canada dans des conditions réelles d'examen.",
  ];
  if (hasPlanBox) {
    textParts.push("", "VOTRE FORMULE");
    plans.forEach((p) => textParts.push(`- ${p}`));
    quotas.forEach((q) => textParts.push(`- ${q}`));
    if (expiry) textParts.push(`Accès valable jusqu'au ${expiry}`);
  }
  textParts.push(
    "",
    `Se connecter à mon compte : ${input.loginUrl}`,
    `Identifiant : ${input.email}`,
    "Utilisez le mot de passe communiqué par notre équipe. Vous pouvez le changer à tout moment via « Mot de passe oublié ? » sur la page de connexion.",
    "",
    "POUR BIEN DÉMARRER",
    ...NEXT_STEPS.map((s, i) => `${i + 1}. ${s.title} — ${s.detail}`),
    "",
    `Une question ? Répondez à cet e-mail ou écrivez-nous sur WhatsApp : ${WHATSAPP_CONTACT_URL}`,
    "",
    "Bonne préparation,",
    "L'équipe Objectif 4C2"
  );

  return { subject, html, text: textParts.join("\n") };
}
