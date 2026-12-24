"use client";

import { use, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AuthPageTemplate } from "@/components/templates/AuthPageTemplate";
import { AuthForm } from "@/components/molecules/AuthForm";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { capture, identify } from "@/lib/posthog";
import { parseLoginEmailParam } from "@/lib/auth/loginEmailParam";

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // Welcome-email links arrive as /login?email=… — prefill the field.
  const params = use(searchParams);
  const initialEmail = parseLoginEmailParam(params.email);
  // /auth/confirm sends an invalid or expired confirmation link here.
  const linkExpired = params.error === "lien_expire";
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(
    linkExpired
      ? "Ce lien de confirmation est invalide ou a expiré. Connectez-vous pour en recevoir un nouveau."
      : null
  );
  // Set when the account exists but its email isn't confirmed yet.
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);
  const [resendState, setResendState] = useState<"idle" | "sending" | "sent">("idle");

  async function handleResend() {
    if (!unconfirmedEmail) return;
    setResendState("sending");
    try {
      await fetch("/api/auth/resend-confirmation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: unconfirmedEmail }),
      });
      setResendState("sent");
    } catch {
      setResendState("idle");
      setError("Connexion interrompue. Vérifiez votre connexion internet, puis réessayez.");
    }
  }

  async function handleForgotPassword(email: string): Promise<string | null> {
    const supabase = createSupabaseBrowserClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/login`,
    });
    return error ? "Aucun compte trouvé pour cette adresse ou erreur réseau." : null;
  }

  async function handleSignIn(email: string, password: string, rememberMe: boolean) {
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, rememberMe }),
      });
      const json = (await res.json()) as {
        requiresOtp?: boolean;
        email?: string;
        role?: string;
        id?: string;
        error?: string;
        code?: string;
      };

      setUnconfirmedEmail(json.code === "email_not_confirmed" ? email : null);
      setResendState("idle");

      if (!res.ok) {
        setError(json.error ?? "Identifiants incorrects ou compte suspendu.");
        return;
      }

      if (json.requiresOtp) {
        router.push(
          `/login/verify-otp?email=${encodeURIComponent(json.email ?? email)}&remember=${rememberMe ? "1" : "0"}`
        );
        return;
      }

      if (json.id) {
        identify(json.id, { email });
        capture("logged_in", { role: json.role ?? "student" });
      }

      if (json.role === "admin" || json.role === "super_admin") {
        router.push("/admin");
      } else {
        router.push("/dashboard");
      }
    } catch {
      setError("Connexion interrompue. Vérifiez votre connexion internet, puis réessayez.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthPageTemplate>
      <AuthForm
        onSubmit={handleSignIn}
        loading={loading}
        error={error}
        onForgotPassword={handleForgotPassword}
        initialEmail={initialEmail}
      />
      {unconfirmedEmail && (
        <div className="mt-4 text-center text-sm text-[var(--slate-400)]">
          {resendState === "sent" ? (
            <p>Si un compte en attente de confirmation existe, un nouveau lien vient d&apos;être envoyé à {unconfirmedEmail}.</p>
          ) : (
            <button
              type="button"
              onClick={handleResend}
              disabled={resendState === "sending"}
              className="font-semibold text-[var(--blue-400)] underline-offset-2 hover:underline disabled:opacity-60"
            >
              {resendState === "sending" ? "Envoi…" : "Renvoyer l'e-mail de confirmation"}
            </button>
          )}
        </div>
      )}
      <p className="mt-6 text-center text-sm text-[var(--slate-400)]">
        Pas encore de compte ?{" "}
        <Link href="/inscription" className="font-semibold text-[var(--blue-400)] hover:text-[var(--blue-300)]">
          Créer un compte
        </Link>
      </p>
    </AuthPageTemplate>
  );
}
