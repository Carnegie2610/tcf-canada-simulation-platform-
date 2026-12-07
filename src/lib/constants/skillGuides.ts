// Exam-skill guides shown on the public pages /expression-ecrite,
// /expression-orale, /comprehension-ecrite, /comprehension-orale — also fed to
// the chatbot knowledge base. Edit here only.

export type SkillSlug =
  | "expression-ecrite"
  | "expression-orale"
  | "comprehension-ecrite"
  | "comprehension-orale";

export interface SkillGuide {
  slug: SkillSlug;
  emoji: string;
  title: string;
  intro: string;
  durationLabel: string;
  taskCountLabel: string;
  format: { title: string; description: string }[];
  tips: string[];
}

export const SKILL_GUIDES: Record<SkillSlug, SkillGuide> = {
  "expression-ecrite": {
    slug: "expression-ecrite",
    emoji: "✍️",
    title: "Expression Écrite",
    intro:
      "L'expression écrite évalue votre capacité à rédiger des textes clairs, structurés et argumentés en français — la compétence la plus travaillée sur Objectif 4C2 grâce à nos simulations et corrections IA détaillées.",
    durationLabel: "~60 minutes",
    taskCountLabel: "3 tâches progressives",
    format: [
      {
        title: "Tâche 1 — Message ou description",
        description:
          "Rédiger un texte court relatant une expérience personnelle ou une situation du quotidien (message, courriel, description d'un événement).",
      },
      {
        title: "Tâche 2 — Texte argumentatif",
        description:
          "Exprimer et justifier une opinion sur un sujet donné, en structurant clairement vos arguments et exemples.",
      },
      {
        title: "Tâche 3 — Analyse et commentaire",
        description:
          "Interpréter un document (statistiques, graphique, situation présentée) puis développer un point de vue argumenté et nuancé.",
      },
    ],
    tips: [
      "Respectez systématiquement le nombre de mots minimum demandé : une production trop courte est pénalisée quelle que soit sa qualité.",
      "Structurez chaque texte avec une introduction, un développement en paragraphes distincts, et une conclusion.",
      "Maîtrisez les connecteurs logiques (d'abord, cependant, par conséquent, en revanche...) pour rendre votre argumentation fluide et cohérente.",
      "Entraînez-vous à écrire dans le temps imparti — la gestion du temps est aussi déterminante que la qualité linguistique.",
      "Relisez systématiquement pour corriger les accords, les temps verbaux et l'orthographe avant la fin de l'épreuve.",
      "Utilisez un vocabulaire varié et précis plutôt que de répéter les mêmes termes : c'est un critère d'évaluation du niveau CECRL.",
    ],
  },
  "expression-orale": {
    slug: "expression-orale",
    emoji: "🎤",
    title: "Expression Orale",
    intro:
      "L'expression orale évalue votre capacité à communiquer spontanément et avec aisance en français, à travers un échange interactif avec un examinateur.",
    durationLabel: "~12 minutes",
    taskCountLabel: "3 tâches progressives",
    format: [
      {
        title: "Tâche 1 — Prise de contact",
        description:
          "Se présenter et poser des questions à l'examinateur sur un sujet donné, afin d'obtenir des informations précises.",
      },
      {
        title: "Tâche 2 — Discussion argumentée",
        description:
          "Défendre un point de vue sur un sujet, répondre aux objections et convaincre l'examinateur au fil de l'échange.",
      },
      {
        title: "Tâche 3 — Expression d'un point de vue",
        description:
          "Développer et argumenter une opinion personnelle sur un thème plus abstrait, avec un discours structuré et nuancé.",
      },
    ],
    tips: [
      "Enregistrez-vous à l'oral et réécoutez-vous : c'est le meilleur moyen de repérer les hésitations, répétitions et erreurs de prononciation.",
      "Entraînez-vous à penser directement en français plutôt qu'à traduire mentalement depuis votre langue maternelle.",
      "Préparez des formules types pour ouvrir et conclure une prise de parole (introduire un sujet, nuancer une opinion, conclure un échange).",
      "Privilégiez la fluidité et la clarté du discours plutôt que la perfection grammaticale absolue — l'examinateur évalue la communication globale.",
      "Simulez les conditions réelles de l'épreuve avec un chronomètre pour vous habituer à structurer vos idées rapidement.",
      "Travaillez votre intonation et votre débit : une élocution naturelle et posée est perçue plus favorablement qu'un discours précipité.",
    ],
  },
  "comprehension-ecrite": {
    slug: "comprehension-ecrite",
    emoji: "📖",
    title: "Compréhension Écrite",
    intro:
      "La compréhension écrite évalue votre capacité à comprendre des documents écrits authentiques — articles, courriels, formulaires — représentatifs de la vie quotidienne et administrative au Canada.",
    durationLabel: "~1 heure",
    taskCountLabel: "Questions à choix multiple",
    format: [
      {
        title: "Textes de nature variée",
        description:
          "Petites annonces, courriels, articles de presse, documents administratifs et textes d'opinion, classés par ordre de difficulté croissante.",
      },
      {
        title: "Questions à choix multiple",
        description:
          "Chaque texte est associé à des questions évaluant la compréhension globale, le repérage d'informations précises et l'inférence du sens implicite.",
      },
      {
        title: "Gestion du temps",
        description:
          "Le nombre de textes à traiter dans un temps limité impose une lecture efficace : il faut savoir alterner entre lecture rapide et lecture ciblée.",
      },
    ],
    tips: [
      "Lisez d'abord le texte en diagonale pour en saisir le sujet général, puis relisez en ciblant l'information demandée par chaque question.",
      "Élargissez votre vocabulaire autour des thèmes administratifs et de l'immigration canadienne : ce sont des contextes fréquents dans les textes proposés.",
      "Chronométrez-vous par exercice pour éviter de passer trop de temps sur une seule question.",
      "Entraînez-vous sur des types de documents variés (presse, courriels professionnels, formulaires officiels) plutôt que sur un seul style de texte.",
      "Méfiez-vous des réponses qui reprennent des mots du texte mais en déforment le sens : la bonne réponse est celle qui correspond à l'idée, pas seulement au vocabulaire.",
    ],
  },
  "comprehension-orale": {
    slug: "comprehension-orale",
    emoji: "🎧",
    title: "Compréhension Orale",
    intro:
      "La compréhension orale évalue votre capacité à comprendre des messages en français parlé dans des situations de la vie courante et professionnelle — une compétence clé pour votre intégration au Canada.",
    durationLabel: "~35 minutes",
    taskCountLabel: "Questions à choix multiple",
    format: [
      {
        title: "Documents sonores variés",
        description:
          "Dialogues du quotidien, annonces publiques, bulletins d'information et extraits radiophoniques, présentés dans un ordre de difficulté croissante.",
      },
      {
        title: "Questions à choix multiple",
        description:
          "Chaque document est suivi d'une ou plusieurs questions à choix multiple portant sur l'information explicite ou implicite du message entendu.",
      },
      {
        title: "Écoute unique",
        description:
          "Les enregistrements ne sont généralement diffusés qu'une seule fois : la capacité à capter l'essentiel dès la première écoute est déterminante.",
      },
    ],
    tips: [
      "Lisez la question et les propositions de réponse avant le début de l'enregistrement pour savoir quoi écouter.",
      "Écoutez quotidiennement des podcasts, journaux radio ou émissions en français (idéalement avec des accents variés, y compris québécois).",
      "Entraînez-vous à repérer les mots-clés plutôt qu'à comprendre chaque mot — l'objectif est le sens global et les informations précises demandées.",
      "Ne laissez jamais une question sans réponse : une réponse au hasard ne vous pénalise pas plus qu'une absence de réponse.",
      "Travaillez votre rapidité de lecture des questions, car le temps entre deux documents sonores est limité.",
    ],
  },
};
