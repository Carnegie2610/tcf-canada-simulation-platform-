import type { Metadata } from "next";
import { SkillPageTemplate } from "@/components/templates/SkillPageTemplate";
import { SKILL_GUIDES } from "@/lib/constants/skillGuides";

export const metadata: Metadata = {
  title: "Compréhension Orale — Objectif 4C2 pour tous",
  description:
    "Format, structure et conseils pour réussir l'épreuve de compréhension orale du TEF/TCF Canada et viser le NCLC 9 ou 10.",
  alternates: {
    canonical: "/comprehension-orale",
  },
};

export default function ComprehensionOralePage() {
  return <SkillPageTemplate {...SKILL_GUIDES["comprehension-orale"]} />;
}
