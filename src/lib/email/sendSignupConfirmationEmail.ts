import { describeThrown, reportError } from "@/lib/logging/reportError";
import { getEmailConfig, getResendClient } from "./client";
import { firstNameFrom } from "./templates/welcome";
import { buildConfirmUrl, renderConfirmSignupEmail } from "./templates/confirmSignup";

// SERVER ONLY.

export interface SignupConfirmationRequest {
  userId: string;
  email: string;
  fullName: string;
  /** hashed_token returned by auth.admin.generateLink(). */
  tokenHash: string;
  /** Token type the link must be verified with on /auth/confirm. */
  type: "signup" | "magiclink";
}

export type SignupConfirmationResult =
  | { sent: true; id: string }
  | { sent: false; reason: "not_configured" | "send_failed" };

/**
 * Sends the "confirm your email" message. Never throws: a failure is filed as
 * an error ticket and returned as `{ sent: false }` — the student can ask for
 * a new link from the login page.
 */
export async function sendSignupConfirmationEmail(
  request: SignupConfirmationRequest,
  callerRoute: string
): Promise<SignupConfirmationResult> {
  try {
    const config = getEmailConfig();
    const confirmUrl = buildConfirmUrl(config.appUrl, request.tokenHash, request.type);

    const resend = getResendClient();
    if (!resend) {
      // Local development without Resend: print the link so the flow can be tested.
      if (process.env.NODE_ENV !== "production") {
        console.info(`[email] Lien de confirmation pour ${request.email} : ${confirmUrl}`);
      }
      return { sent: false, reason: "not_configured" };
    }

    const rendered = renderConfirmSignupEmail({
      firstName: firstNameFrom(request.fullName),
      email: request.email,
      confirmUrl,
    });

    const { data, error } = await resend.emails.send({
      from: config.from,
      to: [request.email],
      replyTo: config.replyTo,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      tags: [{ name: "category", value: "signup_confirmation" }],
    });

    if (error || !data) {
      await reportError({
        source: "api",
        route: callerRoute,
        message: `Signup confirmation email failed: ${error?.name ?? "unknown"} — ${error?.message ?? "no data returned"}`,
        userId: request.userId,
        context: { stage: "signup_confirmation_email", statusCode: error?.statusCode ?? null },
      });
      return { sent: false, reason: "send_failed" };
    }

    return { sent: true, id: data.id };
  } catch (err) {
    const { message, stack } = describeThrown(err);
    await reportError({
      source: "api",
      route: callerRoute,
      message: `Signup confirmation email failed: ${message}`,
      stack,
      userId: request.userId,
      context: { stage: "signup_confirmation_email" },
    });
    return { sent: false, reason: "send_failed" };
  }
}
