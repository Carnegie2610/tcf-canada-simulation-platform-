import { z } from "zod";
import { getPlanMeta } from "@/lib/plans";
import { describeThrown, reportError } from "@/lib/logging/reportError";
import { getEmailConfig, getResendClient } from "./client";
import { buildLoginUrl, firstNameFrom, renderWelcomeEmail } from "./templates/welcome";

// SERVER ONLY.

export const WelcomeEmailRequestSchema = z.object({
  userId: z.string().uuid(),
  email: z.string().trim().toLowerCase().email().max(255),
  fullName: z.string().trim().max(255),
  assignedPlanEe: z.string().max(50).nullable(),
  assignedPlanEo: z.string().max(50).nullable(),
  eeQuota: z.number().int().min(0).nullable(),
  eoQuota: z.number().int().min(0).nullable(),
  expiresAt: z.string().datetime({ offset: true }).nullable(),
});

export type WelcomeEmailRequest = z.input<typeof WelcomeEmailRequestSchema>;

export type WelcomeEmailResult =
  | { sent: true; id: string }
  | { sent: false; reason: "not_configured" | "invalid_input" | "send_failed" };

/** Resend keeps idempotency keys for 24 h: a double submit can't send two welcomes. */
export function welcomeIdempotencyKey(userId: string): string {
  return `welcome-email/${userId}`;
}

function planLabels(ee: string | null, eo: string | null): string[] {
  const labels = [ee, eo]
    .filter((p): p is string => typeof p === "string" && p.length > 0)
    .map((p) => getPlanMeta(p).label);
  return Array.from(new Set(labels));
}

/**
 * Sends the welcome email to a newly created student. Never throws: any
 * failure is filed as an error ticket and reported as `{ sent: false }`, so
 * account creation is never affected by email problems.
 */
export async function sendWelcomeEmail(
  request: WelcomeEmailRequest,
  callerRoute: string
): Promise<WelcomeEmailResult> {
  try {
    const parsed = WelcomeEmailRequestSchema.safeParse(request);
    if (!parsed.success) {
      await reportError({
        source: "api",
        route: callerRoute,
        message: "Welcome email not sent: invalid input",
        context: { stage: "welcome_email", issues: parsed.error.issues.map((i) => i.path.join(".")) },
      });
      return { sent: false, reason: "invalid_input" };
    }

    const resend = getResendClient();
    if (!resend) return { sent: false, reason: "not_configured" };

    const input = parsed.data;
    const config = getEmailConfig();
    const rendered = renderWelcomeEmail({
      firstName: firstNameFrom(input.fullName),
      email: input.email,
      planLabels: planLabels(input.assignedPlanEe, input.assignedPlanEo),
      eeQuota: input.eeQuota,
      eoQuota: input.eoQuota,
      expiresAt: input.expiresAt,
      loginUrl: buildLoginUrl(config.appUrl, input.email),
    });

    const { data, error } = await resend.emails.send(
      {
        from: config.from,
        to: [input.email],
        replyTo: config.replyTo,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        tags: [{ name: "category", value: "welcome" }],
      },
      { idempotencyKey: welcomeIdempotencyKey(input.userId) }
    );

    if (error || !data) {
      await reportError({
        source: "api",
        route: callerRoute,
        message: `Welcome email failed: ${error?.name ?? "unknown"} — ${error?.message ?? "no data returned"}`,
        userId: input.userId,
        context: { stage: "welcome_email", statusCode: error?.statusCode ?? null },
      });
      return { sent: false, reason: "send_failed" };
    }

    return { sent: true, id: data.id };
  } catch (err) {
    const { message, stack } = describeThrown(err);
    await reportError({
      source: "api",
      route: callerRoute,
      message: `Welcome email failed: ${message}`,
      stack,
      context: { stage: "welcome_email" },
    });
    return { sent: false, reason: "send_failed" };
  }
}
