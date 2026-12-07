import type { Metadata } from "next";
import { SkillPageTemplate } from "@/components/templates/SkillPageTemplate";
import { SKILL_GUIDES } from "@/lib/constants/skillGuides";

export const metadata: Metadata = {
  title: "Expression Orale — Objectif 4C2 pour tous",
  description:
    "Format, structure et conseils pour réussir l'épreuve d'expression orale du TEF/TCF Canada et viser le NCLC 9 ou 10.",
  alternates: {
    canonical: "/expression-orale",
  },
};

export default function ExpressionOralePage() {
  return <SkillPageTemplate {...SKILL_GUIDES["expression-orale"]} />;
}
