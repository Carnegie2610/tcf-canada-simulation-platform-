import {
  ADMIN_ONLY_PLAN_CONFIG,
  EO_PLAN_CONFIG,
  MIX_PLAN_CONFIG,
  PLAN_CONFIG,
  type PlanMeta,
} from "@/lib/plans";
import {
  EE_TIERS,
  FORMATION_SECTION_SUBTITLE,
  FORMATION_TIERS,
  MIX_SECTION_SUBTITLE,
  MIX_TIERS,
  type PricingTier,
} from "@/lib/constants/pricingTiers";
import { bulletList, cleanFeature, formatAmount, formatDays } from "./format";
import type { SeedDocument } from "./types";

// Plan facts (price, quotas, duration) come from src/lib/plans.ts — the same
// config used to create accounts — so the chatbot can never quote a stale price.
// The public pricing cards only add description/feature wording.

const HOW_TO_SUBSCRIBE =
  "Pour souscrire : créez votre compte gratuitement sur la page « Inscription », puis dans votre espace étudiant " +
  "choisissez ce forfait (rubrique « Forfaits » ou en cliquant sur une simulation verrouillée) et cliquez sur « Commander ». " +
  "Payez via WhatsApp (Orange Money / MTN Mobile Money) avec la référence de commande : l'équipe confirme le paiement et débloque vos simulations.";

const HOW_TO_SUBSCRIBE_UNLISTED =
  "Ce forfait n'est pas affiché dans la section « Tarifs », mais il se commande de la même façon : créez votre compte " +
  "sur la page « Inscription », puis choisissez-le dans la rubrique « Forfaits » de votre espace étudiant. " +
  "Payez via WhatsApp avec la référence de commande : l'équipe confirme le paiement et débloque vos simulations.";

type PlanFamily = "ee" | "eo" | "mix";

const FAMILY_LABEL: Record<PlanFamily, string> = {
  ee: "Expression Écrite uniquement",
  eo: "Expression Orale uniquement",
  mix: "Écrit + Oral (« Pack Révision »)",
};

interface PlanEntry {
  key: string;
  meta: PlanMeta;
  family: PlanFamily;
}

export function listPlans(): PlanEntry[] {
  const entries: PlanEntry[] = [];
  for (const [key, meta] of Object.entries({ ...ADMIN_ONLY_PLAN_CONFIG, ...PLAN_CONFIG })) {
    entries.push({ key, meta, family: "ee" });
  }
  for (const [key, meta] of Object.entries(EO_PLAN_CONFIG)) entries.push({ key, meta, family: "eo" });
  for (const [key, meta] of Object.entries(MIX_PLAN_CONFIG)) entries.push({ key, meta, family: "mix" });
  return entries.sort((a, b) =>
    a.family === b.family ? a.meta.price - b.meta.price : a.family.localeCompare(b.family)
  );
}

function quotaSentence(meta: PlanMeta): string {
  const parts: string[] = [];
  if (meta.eeQuota > 0) parts.push(`${meta.eeQuota} simulations d'expression écrite`);
  if (meta.eoQuota > 0) parts.push(`${meta.eoQuota} simulations d'expression orale`);
  return parts.length > 0 ? parts.join(" et ") : "aucune simulation incluse";
}

function publicTierFor(label: string): PricingTier | undefined {
  return [...EE_TIERS, ...MIX_TIERS].find((t) => t.name === label);
}

function planDocument({ key, meta, family }: PlanEntry): SeedDocument {
  const tier = publicTierFor(meta.label);
  const lines = [
    `${meta.label} — formule ${FAMILY_LABEL[family]}.`,
    `Prix : ${formatAmount(meta.price)} FCFA. Durée d'accès : ${formatDays(meta.days)}.`,
    `Inclus : ${quotaSentence(meta)}, chacune corrigée par l'IA selon les critères du CECRL.`,
  ];
  if (tier) {
    lines.push(`Présentation : ${tier.description}`);
    lines.push(`Contenu annoncé :\n${bulletList(tier.features.map(cleanFeature))}`);
    if (tier.badge) lines.push(`Mise en avant : ${cleanFeature(tier.badge.replace(/^🔥\s*/, ""))}.`);
    lines.push(HOW_TO_SUBSCRIBE);
  } else {
    lines.push(HOW_TO_SUBSCRIBE_UNLISTED);
  }
  return {
    seedKey: `plan:${key}`,
    title: `${meta.label} — ${formatAmount(meta.price)} FCFA`,
    content: lines.join("\n"),
    source: "pricing",
  };
}

function familyOverview(family: PlanFamily, plans: PlanEntry[], intro: string): SeedDocument {
  const familyPlans = plans.filter((p) => p.family === family);
  const rows = familyPlans.map(
    (p) =>
      `- ${p.meta.label} : ${formatAmount(p.meta.price)} FCFA, ${formatDays(p.meta.days)}, ${quotaSentence(p.meta)}`
  );
  const listed = familyPlans.every((p) => publicTierFor(p.meta.label) !== undefined);
  return {
    seedKey: `pricing-overview:${family}`,
    title: `Comparatif des forfaits ${FAMILY_LABEL[family]}`,
    content: `${intro}\n${rows.join("\n")}\n${listed ? HOW_TO_SUBSCRIBE : HOW_TO_SUBSCRIBE_UNLISTED}`,
    source: "pricing",
  };
}

function choosingGuide(plans: PlanEntry[]): SeedDocument {
  const cheapest = (family: PlanFamily) =>
    plans.filter((p) => p.family === family).sort((a, b) => a.meta.price - b.meta.price)[0];
  const lines = [
    "Comment choisir son forfait sur Objectif 4C2 :",
    "- Vous préparez seulement l'expression écrite : forfaits Expression Écrite.",
    "- Vous préparez seulement l'expression orale : forfaits Expression Orale.",
    "- Vous préparez l'écrit et l'oral : forfaits Mix (« Pack Révision »), qui combinent les deux.",
    "- Comparez le nombre de simulations corrigées, la durée d'accès et le contenu annoncé de chaque forfait (le prix ne suit pas toujours le nombre de simulations : certains forfaits incluent aussi un accompagnement).",
    "- Pour un accompagnement humain : coaching individuel (1 à 1) avec un formateur, ou formation en présentiel (« Formation chez nous »).",
  ];
  for (const family of ["ee", "eo", "mix"] as const) {
    const p = cheapest(family);
    if (p) {
      lines.push(
        `Le plus petit forfait ${FAMILY_LABEL[family]} est le ${p.meta.label} à ${formatAmount(p.meta.price)} FCFA (${quotaSentence(p.meta)}, ${formatDays(p.meta.days)}).`
      );
    }
  }
  lines.push("En cas d'hésitation, un conseiller peut recommander la formule adaptée à votre niveau et à la date de votre examen.");
  return { seedKey: "pricing-guide", title: "Quel forfait choisir ?", content: lines.join("\n"), source: "pricing" };
}

function formationDocument(tier: PricingTier, index: number): SeedDocument {
  return {
    seedKey: `formation:${index}`,
    title: `Formation chez nous (présentiel) — ${tier.name} — ${tier.price} FCFA`,
    content: [
      `Formation en présentiel « ${tier.name} » : ${tier.price} ${tier.currency}, durée ${tier.duration}.`,
      `${FORMATION_SECTION_SUBTITLE} ${tier.description}`,
      `Contenu :\n${bulletList(tier.features.map(cleanFeature))}`,
      "Pour s'inscrire : bouton « Contacter un conseiller » dans la section Tarifs (WhatsApp).",
    ].join("\n"),
    source: "pricing",
  };
}

export function buildPricingDocuments(): SeedDocument[] {
  const plans = listPlans();
  return [
    ...plans.map(planDocument),
    familyOverview("mix", plans, `Forfaits Écrit + Oral (Pack Révision). ${MIX_SECTION_SUBTITLE}.`),
    familyOverview("ee", plans, "Forfaits Expression Écrite (simulations d'écrit corrigées par IA) :"),
    familyOverview("eo", plans, "Forfaits Expression Orale (simulations d'oral enregistrées et corrigées par IA) :"),
    choosingGuide(plans),
    ...FORMATION_TIERS.map(formationDocument),
  ];
}
