"use client";

import { useState } from "react";
import Link from "next/link";
import { AuthPageTemplate } from "@/components/templates/AuthPageTemplate";
import { Button } from "@/components/atoms/Button";

// Self-service sign-up: the account is created right away (unconfirmed). Once
// the email is confirmed the student enters their space; simulations stay
// locked until they pick a plan and an admin confirms the payment.

type Status = "idle" | "loading" | "sent" | "duplicate" | "error";

export default function InscriptionPage() {
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    phone: "",
    password: "",
    password_confirm: "",
  });
  const [status, setStatus] = useState<Status>("idle");
  const [formError, setFormError] = useState<string | null>(null);

  function set<K extends keyof typeof form>(k: K, v: string) {
    setForm((prev) => ({ ...prev, [k]: v }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (form.password.length < 8) {
      setFormError("Le mot de passe doit contenir au moins 8 caractères.");
      return;
    }
    if (form.password !== form.password_confirm) {
      setFormError("Les deux mots de passe ne correspondent pas.");
      return;
    }

    setStatus("loading");
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          full_name: form.full_name,
          email: form.email,
          phone: form.phone || undefined,
          password: form.password,
        }),
      });
      if (res.status === 409) return setStatus("duplicate");
      if (!res.ok) return setStatus("error");
      setStatus("sent");
    } catch {
      setStatus("error");
    }
  }

  if (status === "sent") {
    return (
      <AuthPageTemplate showHeading={false}>
        <div className="space-y-4 text-center">
          <p className="text-3xl" aria-hidden="true">📩</p>
          <h2 className="text-base font-semibold text-[var(--slate-100)]">Vérifiez votre e-mail</h2>
          <p className="text-sm leading-relaxed text-[var(--slate-400)]">
            Merci {form.full_name.split(" ")[0]} ! Nous avons envoyé un lien de confirmation à{" "}
            <span className="font-semibold text-[var(--slate-200)]">{form.email}</span>. Cliquez
            dessus pour accéder à votre espace étudiant et choisir votre forfait.
          </p>
          <p className="text-xs text-[var(--slate-500)]">
            Rien reçu ? Vérifiez vos spams, ou connectez-vous pour demander un nouveau lien.
          </p>
          <Button href="/login" className="w-full justify-center">
            Aller à la connexion
          </Button>
        </div>
      </AuthPageTemplate>
    );
  }

  return (
    <AuthPageTemplate showHeading={false}>
      <div className="space-y-5">
        <div>
          <h2 className="text-base font-semibold text-[var(--slate-100)]">Créer mon compte</h2>
          <p className="mt-1 text-sm text-[var(--slate-400)]">
            Créez votre compte gratuitement, découvrez toutes les simulations, puis choisissez
            le forfait qui vous convient pour commencer à vous entraîner.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Field label="Nom complet">
            <input
              required
              minLength={2}
              autoComplete="name"
              value={form.full_name}
              onChange={(e) => set("full_name", e.target.value)}
              placeholder="Jean Dupont"
              className={inputCls}
            />
          </Field>

          <Field label="Adresse e-mail">
            <input
              type="email"
              required
              autoComplete="email"
              value={form.email}
              onChange={(e) => set("email", e.target.value)}
              placeholder="jean.dupont@email.com"
              className={inputCls}
            />
          </Field>

          <Field label="Téléphone / WhatsApp (optionnel)">
            <input
              type="tel"
              autoComplete="tel"
              value={form.phone}
              onChange={(e) => set("phone", e.target.value)}
              placeholder="+237 6XX XXX XXX"
              className={inputCls}
            />
          </Field>

          <Field label="Mot de passe">
            <input
              type="password"
              required
              minLength={8}
              maxLength={72}
              autoComplete="new-password"
              value={form.password}
              onChange={(e) => set("password", e.target.value)}
              placeholder="8 caractères minimum"
              className={inputCls}
            />
          </Field>

          <Field label="Confirmer le mot de passe">
            <input
              type="password"
              required
              autoComplete="new-password"
              value={form.password_confirm}
              onChange={(e) => set("password_confirm", e.target.value)}
              className={inputCls}
            />
          </Field>

          {formError && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">
              {formError}
            </div>
          )}
          {status === "duplicate" && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-400">
              Un compte existe déjà pour cette adresse e-mail.{" "}
              <Link href="/login" className="font-semibold underline">
                Connectez-vous
              </Link>
              .
            </div>
          )}
          {status === "error" && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">
              Une erreur est survenue. Veuillez réessayer.
            </div>
          )}

          <Button
            type="submit"
            loading={status === "loading"}
            disabled={status === "loading"}
            className="w-full justify-center"
          >
            Créer mon compte
          </Button>

          <p className="text-center text-sm text-[var(--slate-400)]">
            Vous avez déjà un compte ?{" "}
            <Link href="/login" className="font-semibold text-[var(--blue-400)] hover:text-[var(--blue-300)]">
              Se connecter
            </Link>
          </p>
        </form>
      </div>
    </AuthPageTemplate>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label className="block text-sm font-medium text-[var(--slate-200)]">{label}</label>
      {children}
    </div>
  );
}

// Matches the login form's inputs exactly.
const inputCls =
  "w-full rounded-lg bg-[var(--slate-950)] px-4 py-2.5 text-sm text-[var(--slate-200)] placeholder-[var(--slate-500)] shadow-md shadow-black/50 focus:outline-none focus:ring-2 focus:ring-[var(--blue-500)]";
