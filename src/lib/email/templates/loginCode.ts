// Login code email (super admin two-step login).
//
// Supabase Auth sends this email, not the app: signInWithOtp() uses the
// project's "Magic Link" email template. This module is the single source of
// that template. supabase/templates/magic_link.html is generated from it by the
// test suite (`pnpm test -u` rewrites it) and is what gets installed on the
// hosted Supabase project.
//
// The code is never put in the subject or preheader, so it doesn't show up in
// lock-screen notifications.

import { COLORS, escapeHtml, renderEmailDocument } from "./brand";

/** Supabase Auth template variables (Go templates), filled in by Supabase when it sends. */
export const SUPABASE_TEMPLATE_VARS = {
  code: "{{ .Token }}",
  email: "{{ .Email }}",
} as const;

export const LOGIN_CODE_SUBJECT = "Votre code de connexion Objectif 4C2";

export interface LoginCodeEmailInput {
  /** The one-time code, or the Supabase placeholder for it. */
  code: string;
  /** The recipient address, or the Supabase placeholder for it. */
  email: string;
}

/** Supabase templates are HTML only: there is no plain-text part. */
export interface AuthEmailTemplate {
  subject: string;
  html: string;
}

const MONO_FONT = "'SFMono-Regular',Menlo,Consolas,'Liberation Mono',monospace";

export function renderLoginCodeEmail(input: LoginCodeEmailInput): AuthEmailTemplate {
  const e = escapeHtml;
  const subject = LOGIN_CODE_SUBJECT;
  const preheader = "Votre code de vérification pour vous connecter à Objectif 4C2.";

  const rows = `
          <tr>
            <td style="padding:32px 32px 8px;">
              <h1 style="margin:0 0 16px;font-size:24px;line-height:1.3;color:${COLORS.ink};">Votre code de connexion</h1>
              <p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:${COLORS.body};">Bonjour,</p>
              <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:${COLORS.body};">Pour terminer votre connexion à <strong>Objectif 4C2</strong>, saisissez ce code de vérification&nbsp;:</p>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:0 32px 8px;">
              <table role="presentation" cellpadding="0" cellspacing="0" style="background:${COLORS.panel};border:1px solid ${COLORS.border};border-bottom:4px solid ${COLORS.brandRed};border-radius:8px;">
                <tr>
                  <td align="center" style="padding:18px 20px 18px 30px;font-family:${MONO_FONT};font-size:32px;line-height:1.2;font-weight:700;letter-spacing:10px;color:${COLORS.ink};">${e(input.code)}</td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:12px 32px 24px;">
              <p style="margin:0;font-size:13px;line-height:1.6;color:${COLORS.muted};text-align:center;">Ce code expire rapidement et ne peut être utilisé qu'une seule fois.</p>
            </td>
          </tr>
          <tr>
            <td style="padding:0 32px 24px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLORS.panel};border:1px solid ${COLORS.border};border-left:4px solid ${COLORS.brandRed};border-radius:8px;">
                <tr>
                  <td style="padding:16px 20px;">
                    <p style="margin:0 0 6px;font-size:14px;font-weight:700;color:${COLORS.ink};">Vous n'avez pas demandé ce code&nbsp;?</p>
                    <p style="margin:0;font-size:14px;line-height:1.6;color:${COLORS.body};">Ignorez cet e-mail et ne communiquez ce code à personne. Par précaution, changez votre mot de passe dès que possible.</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:0 32px 28px;">
              <p style="margin:0;font-size:14px;line-height:1.6;color:${COLORS.body};">À bientôt,<br /><strong style="color:${COLORS.ink};">L'équipe Objectif 4C2</strong></p>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 32px;background:${COLORS.panel};border-top:1px solid ${COLORS.border};">
              <p style="margin:0;font-size:12px;line-height:1.5;color:${COLORS.muted};">Cet e-mail a été envoyé à ${e(input.email)} suite à une demande de connexion à votre compte Objectif 4C2. Notre équipe ne vous demandera jamais ce code.</p>
            </td>
          </tr>`;

  return { subject, html: renderEmailDocument({ title: subject, preheader, rows }) };
}

/** The template to install as the Supabase "Magic Link" email, with Supabase placeholders. */
export function renderSupabaseLoginCodeTemplate(): AuthEmailTemplate {
  return renderLoginCodeEmail(SUPABASE_TEMPLATE_VARS);
}
