import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getEmailConfig } from "@/lib/email/client";
import { buildLoginUrl, renderWelcomeEmail } from "@/lib/email/templates/welcome";
import {
  renderLoginCodeEmail,
  renderSupabaseLoginCodeTemplate,
} from "@/lib/email/templates/loginCode";
import { buildConfirmUrl, renderConfirmSignupEmail } from "@/lib/email/templates/confirmSignup";
import { withErrorReporting } from "@/lib/logging/withErrorReporting";

// DEV ONLY — renders the emails in the browser so their design can be
// checked without sending anything. Returns 404 in production.
//
// Welcome email (sent by the app through Resend):
//   http://localhost:3000/api/dev/email-preview
//   http://localhost:3000/api/dev/email-preview?format=text
//   …?name=Awa&ee=40&eo=0
//
// Admin login code (sent by Supabase Auth, "Magic Link" template):
//   http://localhost:3000/api/dev/email-preview?template=login-code
//   …?template=login-code&format=supabase   → the HTML to paste into Supabase
//
// Sign-up confirmation (sent by the app through Resend):
//   http://localhost:3000/api/dev/email-preview?template=confirm-signup

const PreviewQuerySchema = z.object({
  template: z.enum(["welcome", "login-code", "confirm-signup"]).default("welcome"),
  name: z.string().max(60).default("Awa"),
  email: z.string().email().max(255).optional(),
  ee: z.coerce.number().int().min(0).max(500).default(40),
  eo: z.coerce.number().int().min(0).max(500).default(25),
  code: z.string().regex(/^\d{4,10}$/).default("48201937"),
  format: z.enum(["html", "text", "supabase"]).default("html"),
});

type PreviewQuery = z.infer<typeof PreviewQuerySchema>;

const HTML = { "content-type": "text/html; charset=utf-8" };
const TEXT = { "content-type": "text/plain; charset=utf-8" };

function previewWelcome(q: PreviewQuery): NextResponse {
  const email = q.email ?? "awa.etudiante@example.com";
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const rendered = renderWelcomeEmail({
    firstName: q.name,
    email,
    planLabels: ["Forfait Découverte", "Forfait Oral Découverte"],
    eeQuota: q.ee,
    eoQuota: q.eo,
    expiresAt,
    loginUrl: buildLoginUrl(getEmailConfig().appUrl, email),
  });

  if (q.format === "text") {
    return new NextResponse(`Objet : ${rendered.subject}\n\n${rendered.text}`, { headers: TEXT });
  }
  return new NextResponse(rendered.html, { headers: HTML });
}

function previewLoginCode(q: PreviewQuery): NextResponse {
  if (q.format === "supabase") {
    const template = renderSupabaseLoginCodeTemplate();
    return new NextResponse(template.html, { headers: TEXT });
  }
  const email = q.email ?? "admin@objectif4c2.com";
  return new NextResponse(renderLoginCodeEmail({ code: q.code, email }).html, { headers: HTML });
}

function previewConfirmSignup(q: PreviewQuery): NextResponse {
  const email = q.email ?? "awa.etudiante@example.com";
  const rendered = renderConfirmSignupEmail({
    firstName: q.name,
    email,
    confirmUrl: buildConfirmUrl(getEmailConfig().appUrl, "exemple-de-jeton-hash"),
  });
  if (q.format === "text") {
    return new NextResponse(`Objet : ${rendered.subject}\n\n${rendered.text}`, { headers: TEXT });
  }
  return new NextResponse(rendered.html, { headers: HTML });
}

async function GETHandler(request: NextRequest) {
  if (process.env.NODE_ENV === "production") {
    return new NextResponse(null, { status: 404 });
  }

  const parsed = PreviewQuerySchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams.entries())
  );
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_query" }, { status: 400 });
  }

  if (parsed.data.template === "login-code") return previewLoginCode(parsed.data);
  if (parsed.data.template === "confirm-signup") return previewConfirmSignup(parsed.data);
  return previewWelcome(parsed.data);
}

export const GET = withErrorReporting(GETHandler);
