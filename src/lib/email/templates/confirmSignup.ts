// Sign-up confirmation email (self-service sign-up).
//
// Sent by the app through Resend, not by Supabase: the link carries the
// hashed token from auth.admin.generateLink() and lands on /auth/confirm,
// which verifies it and opens the session.

import { COLORS, escapeHtml, renderEmailDocument, WHATSAPP_CONTACT_URL, type RenderedEmail } from "./brand";

export const CONFIRM_SIGNUP_SUBJECT = "Confirmez votre adresse e-mail — Objectif 4C2";

export interface ConfirmSignupEmailInput {
  firstName: string;
  email: string;
  confirmUrl: string;
}

/** /auth/confirm link for a token from auth.admin.generateLink(). */
export function buildConfirmUrl(
  appUrl: string,
  tokenHash: string,
  type: "signup" | "magiclink" = "signup"
): string {
  const params = new URLSearchParams({ token_hash: tokenHash, type });
  return `${appUrl}/auth/confirm?${params.toString()}`;
}

export function renderConfirmSignupEmail(input: ConfirmSignupEmailInput): RenderedEmail {
  const e = escapeHtml;
  const subject = CONFIRM_SIGNUP_SUBJECT;
  const preheader = "Un dernier clic pour activer votre espace étudiant Objectif 4C2.";
  const href = e(input.confirmUrl);
  const greeting = input.firstName ? `Bonjour ${e(input.firstName)},` : "Bonjour,";

  const rows = `
          <tr>
            <td style="padding:32px 32px 8px;">
              <h1 style="margin:0 0 16px;font-size:24px;line-height:1.3;color:${COLORS.ink};">Confirmez votre adresse e-mail</h1>
              <p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:${COLORS.body};">${greeting}</p>
              <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:${COLORS.body};">Merci de votre inscription sur <strong>Objectif 4C2</strong>. Cliquez sur le bouton ci-dessous pour confirmer votre adresse et accéder à votre espace étudiant. Vous pourrez ensuite choisir votre forfait pour débloquer les simulations.</p>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:0 32px 8px;">
              <table role="presentation" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="center" style="border-radius:8px;background:${COLORS.brandRed};">
                    <a href="${href}" target="_blank" style="display:inline-block;padding:14px 32px;font-size:16px;font-weight:700;color:${COLORS.white};text-decoration:none;border-radius:8px;">Confirmer mon adresse</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:12px 32px 24px;">
              <p style="margin:0;font-size:13px;line-height:1.6;color:${COLORS.muted};text-align:center;">Ce lien expire après 24&nbsp;heures et ne peut être utilisé qu'une seule fois.</p>
            </td>
          </tr>
          <tr>
            <td style="padding:0 32px 28px;">
              <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:${COLORS.body};">Une question&nbsp;? Répondez à cet e-mail ou écrivez-nous sur <a href="${WHATSAPP_CONTACT_URL}" target="_blank" style="color:${COLORS.brandRed};font-weight:700;text-decoration:none;">WhatsApp</a>.</p>
              <p style="margin:0;font-size:14px;line-height:1.6;color:${COLORS.body};">À bientôt,<br /><strong style="color:${COLORS.ink};">L'équipe Objectif 4C2</strong></p>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 32px;background:${COLORS.panel};border-top:1px solid ${COLORS.border};">
              <p style="margin:0 0 6px;font-size:12px;line-height:1.5;color:${COLORS.muted};">Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur&nbsp;:<br /><a href="${href}" style="color:${COLORS.muted};word-break:break-all;">${href}</a></p>
              <p style="margin:0;font-size:12px;line-height:1.5;color:${COLORS.muted};">Cet e-mail a été envoyé à ${e(input.email)}. Si vous n'êtes pas à l'origine de cette inscription, ignorez-le.</p>
            </td>
          </tr>`;

  const text = [
    "Confirmez votre adresse e-mail",
    "",
    input.firstName ? `Bonjour ${input.firstName},` : "Bonjour,",
    "",
    "Merci de votre inscription sur Objectif 4C2. Ouvrez ce lien pour confirmer votre adresse et accéder à votre espace étudiant :",
    input.confirmUrl,
    "",
    "Ce lien expire après 24 heures et ne peut être utilisé qu'une seule fois.",
    "",
    `Une question ? Répondez à cet e-mail ou écrivez-nous sur WhatsApp : ${WHATSAPP_CONTACT_URL}`,
    "",
    "L'équipe Objectif 4C2",
    "",
    `Cet e-mail a été envoyé à ${input.email}. Si vous n'êtes pas à l'origine de cette inscription, ignorez-le.`,
  ].join("\n");

  return { subject, html: renderEmailDocument({ title: subject, preheader, rows }), text };
}
