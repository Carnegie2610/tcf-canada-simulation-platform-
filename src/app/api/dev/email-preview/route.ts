import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getEmailConfig } from "@/lib/email/client";
import { buildLoginUrl, renderWelcomeEmail } from "@/lib/email/templates/welcome";
import { withErrorReporting } from "@/lib/logging/withErrorReporting";

// DEV ONLY — renders the welcome email in the browser so its design can be
// checked without sending anything. Returns 404 in production.
//   http://localhost:3000/api/dev/email-preview
//   http://localhost:3000/api/dev/email-preview?format=text
//   …?name=Awa&ee=40&eo=0

const PreviewQuerySchema = z.object({
  name: z.string().max(60).default("Awa"),
  email: z.string().email().max(255).default("awa.etudiante@example.com"),
  ee: z.coerce.number().int().min(0).max(500).default(40),
  eo: z.coerce.number().int().min(0).max(500).default(25),
  format: z.enum(["html", "text"]).default("html"),
});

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

  const q = parsed.data;
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const rendered = renderWelcomeEmail({
    firstName: q.name,
    email: q.email,
    planLabels: ["Forfait Découverte", "Forfait Oral Découverte"],
    eeQuota: q.ee,
    eoQuota: q.eo,
    expiresAt,
    loginUrl: buildLoginUrl(getEmailConfig().appUrl, q.email),
  });

  if (q.format === "text") {
    return new NextResponse(`Objet : ${rendered.subject}\n\n${rendered.text}`, {
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }
  return new NextResponse(rendered.html, {
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

export const GET = withErrorReporting(GETHandler);
