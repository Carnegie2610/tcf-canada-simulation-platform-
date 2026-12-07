// Public pricing cards (home page, PricingSection) — also fed to the chatbot
// knowledge base. Prices/quotas of the plans themselves are authoritative in
// src/lib/plans.ts; these cards add the marketing description and features.
// Edit here only.

export interface PricingTier {
  name: string;
  price: string;
  currency: string;
  duration: string;
  description: string;
  features: string[];
  buttonLabel: string;
  isHighlighted?: boolean;
  isSecondary?: boolean;
  badge?: string;
  accent?: "purple" | "amber";
}

export const MIX_SECTION_SUBTITLE = "Préparez-vous en autonomie avec nos packs complets";
export const FORMATION_SECTION_SUBTITLE =
  "Un accompagnement encadré, en présentiel, avec un suivi quotidien.";

export const EE_TIERS: readonly PricingTier[] = [
  {
    name: "Forfait Essentiel",
    price: "2 000",
    currency: "FCFA",
    duration: "30 Jours",
    description: "Le premier pas pour découvrir la méthode en douceur.",
    features: [
      "★ 10 simulations d'expression écrite",
      "Corrections IA avec scores CECRL",
      "Réponses modèles niveau C2",
      "Matériaux de préparation (PDFs)",
    ],
    buttonLabel: "Choisir Essentiel",
    isHighlighted: false,
    isSecondary: false,
    accent: "purple",
  },
  {
    name: "Forfait Intermédiaire",
    price: "3 000",
    currency: "FCFA",
    duration: "30 Jours",
    description: "Plus de pratique pour progresser à votre rythme.",
    features: [
      "★ 20 simulations d'expression écrite",
      "Corrections IA avec scores CECRL",
      "Réponses modèles niveau C2",
      "Matériaux de préparation (PDFs)",
      "Compréhension écrite",
    ],
    buttonLabel: "Choisir Intermédiaire",
    isHighlighted: false,
    isSecondary: false,
    accent: "amber",
  },
  {
    name: "Forfait Découverte",
    price: "5 000",
    currency: "FCFA",
    duration: "1 Mois",
    description: "L'entrée idéale pour commencer avec l'IA.",
    features: [
      "★ 40 simulations d'expression écrite",
      "Corrections IA avec scores CECRL",
      "Réponses modèles niveau C2",
      "Matériaux de préparation (PDFs)",
      "Compréhension écrite",
    ],
    buttonLabel: "Choisir Découverte",
    isHighlighted: false,
    isSecondary: false,
  },
  {
    name: "Forfait Excellence",
    price: "30 000",
    currency: "FCFA",
    duration: "1 Mois",
    description: "L'écosystème complet pour viser les meilleurs scores NCLC.",
    features: [
      "40 simulations d'expression écrite complètes",
      "Simulations d'expression orale",
      "Mentorat personnalisé & cohorte live",
      "Archives d'anciens sujets réels",
      "Compréhension orale & écrite (modules complets)",
    ],
    buttonLabel: "Rejoindre la Cohorte",
    isHighlighted: true,
    isSecondary: false,
  },
  {
    name: "Forfait Standard",
    price: "10 000",
    currency: "FCFA",
    duration: "2 Mois",
    description: "80 simulations avec feedback IA complet sur 2 mois.",
    features: [
      "★ 80 simulations d'expression écrite",
      "Corrections IA détaillées (niveaux CECRL)",
      "Rapports diagnostiques complets",
      "Préparation complète lecture & écoute (PDFs)",
      "Tableau de bord de progression",
    ],
    buttonLabel: "Saisir l'Offre",
    isHighlighted: false,
    isSecondary: true,
    badge: "🔥 MEILLEURE OPTION EN AUTONOMIE",
  },
];

export const MIX_TIERS: readonly PricingTier[] = [
  {
    name: "Forfait Mix Essentiel",
    price: "4 000",
    currency: "FCFA",
    duration: "1 Mois",
    description: "Combinez écrit et oral pour une préparation équilibrée.",
    features: [
      "★ 10 simulations d'expression écrite",
      "★ 10 simulations d'expression orale",
      "Corrections IA avec scores CECRL",
      "Réponses modèles niveau C2",
    ],
    buttonLabel: "Choisir Mix Essentiel",
    isHighlighted: false,
    isSecondary: false,
    accent: "purple",
  },
  {
    name: "Forfait Mix Intermédiaire",
    price: "5 000",
    currency: "FCFA",
    duration: "1 Mois",
    description: "Plus de volume sur les deux épreuves pour progresser vite.",
    features: [
      "★ 20 simulations d'expression écrite",
      "★ 15 simulations d'expression orale",
      "Corrections IA avec scores CECRL",
      "Réponses modèles niveau C2",
    ],
    buttonLabel: "Choisir Mix Intermédiaire",
    isHighlighted: false,
    isSecondary: false,
    accent: "amber",
  },
  {
    name: "Forfait Mix Standard",
    price: "10 000",
    currency: "FCFA",
    duration: "1 Mois",
    description: "Une préparation intensive complète écrit + oral.",
    features: [
      "★ 40 simulations d'expression écrite",
      "★ 25 simulations d'expression orale",
      "Corrections IA détaillées (niveaux CECRL)",
      "Rapports diagnostiques complets",
    ],
    buttonLabel: "Choisir Mix Standard",
    isHighlighted: true,
    isSecondary: false,
  },
  {
    name: "Forfait Mix Excellence",
    price: "20 000",
    currency: "FCFA",
    duration: "2 Mois",
    description: "Le maximum de pratique sur les deux épreuves, sur 2 mois.",
    features: [
      "★ 80 simulations d'expression écrite",
      "★ 50 simulations d'expression orale",
      "Corrections IA détaillées (niveaux CECRL)",
      "Tableau de bord de progression",
    ],
    buttonLabel: "Choisir Mix Excellence",
    isHighlighted: false,
    isSecondary: true,
    badge: "🔥 MEILLEUR VOLUME COMBINÉ",
  },
];

export const FORMATION_TIERS: readonly PricingTier[] = [
  {
    name: "15 Jours",
    price: "20 000",
    currency: "FCFA",
    duration: "15 Jours",
    description: "Formation personnalisée chaque jour.",
    features: [
      "★ 20 simulations d'expression écrite",
      "★ 15 simulations d'expression orale",
      "40 simulations de compréhension écrite",
      "40 simulations de compréhension orale",
    ],
    buttonLabel: "Contacter un conseiller",
    isHighlighted: false,
    isSecondary: false,
    accent: "purple",
  },
  {
    name: "30 Jours",
    price: "35 000",
    currency: "FCFA",
    duration: "30 Jours",
    description: "Formation personnalisée chaque jour.",
    features: [
      "★ 40 simulations d'expression écrite",
      "★ 30 simulations d'expression orale",
      "40 simulations de compréhension écrite",
      "40 simulations de compréhension orale",
    ],
    buttonLabel: "Contacter un conseiller",
    isHighlighted: true,
    isSecondary: false,
  },
  {
    name: "60 Jours",
    price: "60 000",
    currency: "FCFA",
    duration: "60 Jours",
    description: "Formation personnalisée chaque jour.",
    features: [
      "★ 80 simulations d'expression écrite",
      "★ 60 simulations d'expression orale",
      "40 simulations de compréhension écrite",
      "40 simulations de compréhension orale",
    ],
    buttonLabel: "Contacter un conseiller",
    isHighlighted: false,
    isSecondary: true,
    badge: "🔥 FORMATION LA PLUS COMPLÈTE",
  },
];
