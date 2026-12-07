import type { Metadata } from "next";
import { SkillPageTemplate } from "@/components/templates/SkillPageTemplate";
import { SKILL_GUIDES } from "@/lib/constants/skillGuides";

export const metadata: Metadata = {
  title: "Expression Écrite — Objectif 4C2 pour tous",
  description:
    "Format, structure et conseils pour réussir l'épreuve d'expression écrite du TEF/TCF Canada avec nos simulations et corrections IA.",
  alternates: {
    canonical: "/expression-ecrite",
  },
};

export default function ExpressionEcritePage() {
  return <SkillPageTemplate {...SKILL_GUIDES["expression-ecrite"]} />;
}
