import type { Metadata } from "next";
import { SkillPageTemplate } from "@/components/templates/SkillPageTemplate";
import { SKILL_GUIDES } from "@/lib/constants/skillGuides";

export const metadata: Metadata = {
  title: "Compréhension Écrite — Objectif 4C2 pour tous",
  description:
    "Format, structure et conseils pour réussir l'épreuve de compréhension écrite du TEF/TCF Canada et viser le NCLC 9 ou 10.",
  alternates: {
    canonical: "/comprehension-ecrite",
  },
};

export default function ComprehensionEcritePage() {
  return <SkillPageTemplate {...SKILL_GUIDES["comprehension-ecrite"]} />;
}
