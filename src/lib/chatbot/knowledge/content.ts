import { FAQ_ITEMS } from "@/lib/constants/faq";
import { SKILL_GUIDES } from "@/lib/constants/skillGuides";
import { COACHING_INCLUDES, COACHING_OFFERS } from "@/lib/constants/coaching";
import { WHATSAPP_NUMBER, buildWhatsAppUrl } from "@/lib/constants/contact";
import { bulletList, formatAmount, formatPhone } from "./format";
import type { SeedDocument } from "./types";

// FAQ, exam guides, coaching, contact and platform how-tos — each built from the
// constants the website itself renders, so the chatbot stays in sync with it.

export function buildFaqDocuments(): SeedDocument[] {
  return FAQ_ITEMS.map((item, index) => ({
    seedKey: `faq:${index}`,
    title: item.question,
    content: `Question : ${item.question}\nRéponse : ${item.answer}`,
    source: "faq",
  }));
}

/** "d'expression écrite" / "de compréhension orale" — French elision before a vowel. */
function deSkill(title: string): string {
  const lower = title.toLowerCase();
  return /^[aeiouyéèêh]/.test(lower) ? `d'${lower}` : `de ${lower}`;
}

export function buildExamDocuments(): SeedDocument[] {
  return Object.values(SKILL_GUIDES).flatMap((guide) => [
    {
      seedKey: `exam:${guide.slug}:format`,
      title: `Épreuve ${deSkill(guide.title)} (TEF/TCF Canada) — format`,
      content: [
        `${guide.title} : ${guide.intro}`,
        `Durée indicative : ${guide.durationLabel}. Format : ${guide.taskCountLabel}.`,
        bulletList(guide.format.map((f) => `${f.title} : ${f.description}`)),
        `Guide complet sur la page /${guide.slug}.`,
      ].join("\n"),
      source: "exam" as const,
    },
    {
      seedKey: `exam:${guide.slug}:conseils`,
      title: `Conseils pour réussir l'épreuve ${deSkill(guide.title)}`,
      content: `Conseils pour l'épreuve ${deSkill(guide.title)} :\n${bulletList(guide.tips)}`,
      source: "exam" as const,
    },
  ]);
}

export function buildCoachingDocuments(): SeedDocument[] {
  const offers = COACHING_OFFERS.map(
    (o) =>
      `- ${o.title} : ${formatAmount(o.price)} FCFA (${o.detail})${o.badge ? ` — ${o.badge}` : ""}`
  );
  return [
    {
      seedKey: "coaching:offers",
      title: "Coaching individuel (1 à 1) avec un formateur",
      content: [
        "Coaching individuel : mentorat personnalisé en tête-à-tête avec un formateur pour préparer le TEF/TCF Canada.",
        `Tarifs :\n${offers.join("\n")}`,
        `Ce qui est inclus :\n${bulletList(COACHING_INCLUDES)}`,
        "Réservation : bouton « Réserver » dans la section Tarifs, qui ouvre WhatsApp avec un message pré-rempli. " +
          "Le conseiller propose ensuite les créneaux disponibles. Il n'y a pas de paiement en ligne pour le coaching.",
      ].join("\n"),
      source: "coaching",
    },
  ];
}

export function buildPlatformDocuments(): SeedDocument[] {
  const phone = formatPhone(WHATSAPP_NUMBER);
  return [
    {
      seedKey: "platform:contact",
      title: "Contacter Objectif 4C2 (WhatsApp, support)",
      content: [
        `Le moyen le plus rapide de joindre l'équipe est WhatsApp : ${phone} (${buildWhatsAppUrl()}).`,
        "Un bouton WhatsApp est aussi présent en bas à droite des pages du site.",
        "Les étudiants inscrits peuvent également ouvrir un ticket depuis leur espace (rubrique Support) pour un problème technique ou une question sur leur compte.",
      ].join("\n"),
      source: "platform",
    },
    {
      seedKey: "platform:inscription",
      title: "Créer un compte et accéder à la plateforme",
      content: [
        "Inscription gratuite et immédiate : sur la page « Inscription », saisissez votre nom complet, votre e-mail, votre téléphone/WhatsApp (facultatif) et choisissez un mot de passe.",
        "Vous recevez un e-mail « Confirmez votre adresse e-mail » : cliquez sur le bouton pour ouvrir votre espace étudiant. Rien reçu ? Vérifiez les spams, ou tentez de vous connecter : un bouton permet de renvoyer l'e-mail.",
        "Dans l'espace étudiant, toutes les simulations sont visibles mais verrouillées tant qu'aucun forfait n'est actif.",
        "Pour les débloquer : cliquez sur une simulation verrouillée ou sur « Forfaits », choisissez un forfait Expression Écrite et/ou Expression Orale, puis « Commander ». Une référence de commande (ex. 4C2-AB7K) s'affiche.",
        "Payez par Orange Money / MTN Mobile Money via le bouton « Payer via WhatsApp » (message pré-rempli avec la référence). Dès que l'équipe confirme le paiement, les simulations sont débloquées et vous recevez un e-mail de bienvenue.",
        "Il n'y a pas de paiement par carte sur le site. En cas d'oubli du mot de passe, utilisez « Mot de passe oublié ? » sur la page de connexion.",
      ].join("\n"),
      source: "platform",
    },
    {
      seedKey: "platform:espace-etudiant",
      title: "L'espace étudiant : ce qu'on y trouve",
      content: [
        "Après connexion, l'espace étudiant (tableau de bord) donne accès à :",
        bulletList([
          "EE : les simulations d'expression écrite (sujets en 3 tâches, rédaction chronométrée, correction IA)",
          "EO : les simulations d'expression orale (3 tâches enregistrées au micro, correction IA)",
          "Historique & Progrès : vos résultats, niveaux CECRL et rapports de correction (téléchargeables en PDF)",
          "Ressources : documents de préparation",
          "Mon compte : votre formule, vos crédits restants et la date de fin d'accès",
          "Support : tickets pour signaler un problème",
          "Vos suggestions : proposer une amélioration à l'équipe",
        ]),
        "Le nombre de simulations restantes (écrit et oral) et la date d'expiration sont affichés en haut de l'espace. Chaque simulation lancée consomme un crédit de la compétence concernée.",
      ].join("\n"),
      source: "platform",
    },
    {
      seedKey: "platform:correction-ia",
      title: "Comment se passe une simulation corrigée par IA",
      content: [
        "Expression écrite : vous rédigez les 3 tâches dans le temps imparti, puis l'IA évalue votre production selon les critères du CECRL (grammaire, richesse lexicale, cohérence, adéquation à la consigne).",
        "Vous obtenez un score par critère, une estimation de votre niveau CECRL et une réponse modèle de niveau C2 ; la correction prend généralement entre 15 et 45 secondes.",
        "Expression orale : pour chaque tâche, un temps de préparation est affiché, puis l'enregistrement démarre automatiquement pour le temps de parole. Pour la tâche 2, une fenêtre rappelle le temps de préparation avant de commencer. Vos enregistrements sont transcrits puis évalués par l'IA.",
        "L'oral nécessite l'accès au microphone et un navigateur récent (Chrome, Edge, Firefox ou Safari).",
      ].join("\n"),
      source: "platform",
    },
    {
      seedKey: "platform:cookies-donnees",
      title: "Cookies, données personnelles et chatbot",
      content: [
        "Le site utilise des cookies essentiels (connexion à votre compte, mémorisation de votre choix de cookies) et, uniquement si vous l'acceptez, des cookies de mesure d'audience (PostHog).",
        "Vous pouvez changer d'avis à tout moment via « Gérer les cookies » en bas de page. Détails sur les pages « Politique de cookies » (/cookies) et « Confidentialité » (/confidentialite).",
        "La conversation avec l'assistant est gardée uniquement dans votre navigateur le temps de la session. Les questions posées sont enregistrées (associées à votre compte si vous êtes connecté) et traitées par OpenAI pour générer la réponse, afin d'améliorer l'assistant.",
      ].join("\n"),
      source: "platform",
    },
  ];
}
