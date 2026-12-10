import type { PlanChoice, PublicProfileChoice } from "@/schemas/kyc";

export const OFFICIAL_CGU_VERSION = "1.0-provisoire";
export const OFFICIAL_PRIVACY_VERSION = "1.0-provisoire";

export interface LegalTextSection {
  id: string;
  heading: string;
  paragraphs?: string[];
  numberedItems?: string[];
  bullets?: string[];
  highlight?: string;
}

const PREAMBLE_SECTION: LegalTextSection = {
  id: "preamble",
  heading:
    "CONDITIONS GÉNÉRALES D'UTILISATION ET D'ENGAGEMENT — Version provisoire",
  paragraphs: [
    "Version provisoire – Document destiné à l'inscription des utilisateurs.",
    "Les présentes conditions définissent les règles d'utilisation de la plateforme LIVRET EXPRESS. Toute personne qui crée un compte doit fournir des informations exactes, respecter les règles de son profil et protéger les intérêts des clients, des commerçants et de la plateforme.",
  ],
};

const MERCHANT_GENERAL_SECTION: LegalTextSection = {
  id: "merchant-general",
  heading: "1.1. Conditions générales communes à tous les commerçants",
  paragraphs: [
    "En créant un compte commerçant sur LIVRET EXPRESS, je m'engage à :",
  ],
  numberedItems: [
    "Fournir des informations personnelles et commerciales exactes.",
    "Fournir une pièce d'identité valide et lisible : passeport ou carte NNI (recto et verso pour la NNI).",
    "Fournir un selfie récent permettant de vérifier mon identité.",
    "Utiliser un numéro de téléphone personnel ou professionnel valide.",
    "Indiquer le nom exact de ma boutique.",
    "Fournir des informations exactes sur mes produits, leurs prix et leur disponibilité.",
    "Ne pas enregistrer de fausses commandes.",
    "Ne pas vendre de produits interdits par la législation applicable.",
    "Respecter les clients, les livreurs, les closers, les administrateurs et les autres utilisateurs.",
    "Régler les frais et commissions applicables aux services utilisés.",
    "Ne pas utiliser la plateforme pour des activités frauduleuses ou illégales.",
    "Informer LIVRET EXPRESS de tout changement important concernant ma boutique ou mes coordonnées.",
    "Respecter les procédures de préparation, de remise et de retour des colis.",
    "Protéger mes identifiants et mon mot de passe.",
    "Respecter les règles de confidentialité concernant les informations des clients.",
  ],
  highlight:
    "Je comprends que mon inscription ne signifie pas que mon compte est immédiatement activé. L'activation intervient après vérification et approbation de mon dossier par l'administration de LIVRET EXPRESS.",
};

const MERCHANT_PLAN_SECTIONS: Record<PlanChoice, LegalTextSection> = {
  standard: {
    id: "merchant-standard",
    heading: "1.2. Conditions de la formule STANDARD",
    paragraphs: [
      "En choisissant la formule STANDARD, je reconnais et accepte les règles suivantes :",
    ],
    bullets: [
      "Mon abonnement permet de gérer une seule boutique.",
      "Je suis responsable de la saisie manuelle de mes commandes.",
      "Je peux choisir, selon les options disponibles, de confirmer moi-même mes commandes ou de faire appel au service de confirmation téléphonique.",
      "Je reçois les notifications concernant la réception, la confirmation et le résultat final de mes commandes, notamment leur livraison ou leur retour.",
      "Je ne bénéficie pas du suivi détaillé des différentes étapes de déplacement et de préparation des colis.",
      "Je peux consulter mes rapports quotidiens et l'historique de mes commandes.",
      "Je dois vérifier l'exactitude des informations enregistrées avant de soumettre une commande.",
      "Les services et fonctionnalités réservés aux formules supérieures ne sont pas inclus.",
    ],
    highlight: "Tarif de l'abonnement : 7 500 FCFA par mois.",
  },
  pro: {
    id: "merchant-pro",
    heading: "1.3. Conditions de la formule PRO",
    paragraphs: [
      "En choisissant la formule PRO, je reconnais et accepte les règles suivantes :",
    ],
    bullets: [
      "Mon abonnement permet de gérer jusqu'à trois boutiques.",
      "Je peux enregistrer des commandes manuellement.",
      "Je peux bénéficier de l'importation automatique des commandes lorsque les intégrations compatibles, notamment Shopify et YouCan, sont effectivement disponibles et connectées.",
      "Je peux consulter les différentes étapes de traitement de mes commandes.",
      "Je reçois des notifications aux étapes importantes : confirmation, préparation, disponibilité du colis, récupération par le livreur et livraison.",
      "Je bénéficie des fonctionnalités de gestion des stocks prévues dans cette formule.",
      "Je peux consulter les rapports et statistiques de mes boutiques.",
      "Je suis responsable des informations et des accès que je donne aux personnes autorisées à gérer mes boutiques.",
    ],
    highlight: "Tarif de l'abonnement : 12 500 FCFA par mois.",
  },
  pro_max: {
    id: "merchant-pro-max",
    heading: "1.4. Conditions de la formule PRO MAX",
    paragraphs: [
      "En choisissant la formule PRO MAX, je reconnais et accepte les règles suivantes :",
    ],
    bullets: [
      "Mon abonnement permet de gérer un nombre illimité de boutiques, dans les limites raisonnables d'utilisation et des capacités techniques de la plateforme.",
      "Je bénéficie des fonctionnalités de la formule PRO.",
      "Je peux gérer séparément les stocks de mes différentes boutiques.",
      "Je peux consulter les entrées et sorties de marchandises.",
      "Je peux utiliser les outils avancés de gestion des stocks et des entrepôts disponibles.",
      "Je peux consulter les alertes de stock faible et de rupture.",
      "Je peux suivre les retours et les produits endommagés.",
      "Je peux utiliser les fonctionnalités de gestion des emballages et des cartons disponibles.",
      "Je bénéficie de rapports consolidés et de statistiques avancées.",
      "Je suis responsable des accès accordés aux membres de mon équipe.",
    ],
    highlight: "Tarif de l'abonnement : 17 500 FCFA par mois.",
  },
};

const MERCHANT_PAYMENT_RENEWAL_SECTION: LegalTextSection = {
  id: "merchant-payment-renewal",
  heading: "1.5. Paiement et renouvellement des abonnements",
  paragraphs: ["Je reconnais que :"],
  bullets: [
    "L'abonnement est facturé mensuellement selon la formule choisie.",
    "Le renouvellement est effectué selon les moyens de paiement effectivement disponibles.",
    "Je dois veiller au paiement de mon abonnement à son échéance.",
    "En cas de non-paiement, certaines fonctionnalités peuvent être suspendues après notification.",
    "Un changement de formule est soumis aux modalités de facturation et de prise d'effet communiquées par LIVRET EXPRESS.",
  ],
};

const CLOSER_SECTIONS: LegalTextSection[] = [
  {
    id: "closer-main",
    heading: "2. CONDITIONS POUR LES CLOSERS",
    paragraphs: [
      "En créant un compte CLOSER sur LIVRET EXPRESS, je m'engage à respecter les règles suivantes :",
    ],
    numberedItems: [
      "Fournir des informations personnelles exactes.",
      "Fournir une pièce d'identité valide et un selfie récent.",
      "Utiliser un numéro de téléphone personnel et fonctionnel.",
      "Respecter les horaires et les missions qui me sont attribués.",
      "Contacter les clients de manière professionnelle et respectueuse.",
      "Vérifier les informations importantes de la commande avec le client.",
      "Confirmer uniquement les commandes pour lesquelles le client a réellement donné son accord.",
      "Enregistrer fidèlement le résultat de chaque appel.",
      "Ne jamais déclarer une commande confirmée sans l'accord du client.",
      "Ne jamais inventer un appel ou falsifier le résultat d'une confirmation.",
      "Respecter la confidentialité des clients et des commerçants.",
      "Ne pas utiliser les numéros des clients à des fins personnelles ou commerciales.",
      "Ne pas communiquer les informations des clients à des personnes non autorisées.",
      "Signaler les difficultés, erreurs et comportements suspects à l'administration.",
      "Respecter les consignes de LIVRET EXPRESS et les procédures de confirmation.",
    ],
  },
  {
    id: "closer-call-outcomes",
    heading: "2.1. Résultats des appels",
    paragraphs: ["Après chaque appel, je dois enregistrer le résultat réel :"],
    bullets: [
      "Commande confirmée.",
      "Client injoignable.",
      "Client absent.",
      "Client ayant refusé la commande.",
      "Commande reportée.",
      "Autre situation, avec une explication.",
    ],
    highlight:
      "Une commande reportée ne doit pas être enregistrée comme une commande refusée.",
  },
  {
    id: "closer-remuneration",
    heading: "2.2. Rémunération du closer",
    paragraphs: ["Je reconnais que :"],
    bullets: [
      "La rémunération prévue est de 500 FCFA par commande effectivement confirmée et enregistrée conformément aux règles de la plateforme.",
      "Les confirmations doivent être vérifiables dans le système.",
      "Les gains et paiements sont consultables dans mon espace personnel.",
      "Toute fraude ou fausse confirmation peut entraîner la suspension de mon compte et une vérification administrative.",
    ],
  },
];

const COURIER_SECTIONS: LegalTextSection[] = [
  {
    id: "courier-main",
    heading: "3. CONDITIONS POUR LES LIVREURS",
    paragraphs: [
      "En créant un compte LIVREUR sur LIVRET EXPRESS, je m'engage à respecter les règles suivantes :",
    ],
    numberedItems: [
      "Fournir des informations personnelles exactes.",
      "Fournir une pièce d'identité valide et un selfie récent.",
      "Fournir les informations relatives à mon moyen de transport.",
      "Présenter les documents administratifs du véhicule exigés par la réglementation applicable.",
      "Disposer d'un téléphone compatible et d'une connexion Internet suffisante pour utiliser l'application.",
      "Disposer d'un moyen de transport adapté aux missions acceptées.",
      "Respecter le Code de la route et les règles de sécurité.",
      "Traiter les colis avec soin et responsabilité.",
      "Vérifier les informations du colis avant sa récupération.",
      "Respecter les coordonnées et les instructions de livraison.",
      "Ne pas ouvrir, modifier, remplacer ou utiliser personnellement les colis confiés.",
      "Ne pas remettre un colis à une personne autre que le destinataire ou une personne autorisée.",
      "Enregistrer honnêtement chaque étape de la mission.",
      "Confirmer la récupération du colis dans l'application.",
      "Confirmer la livraison après remise effective au destinataire.",
      "Fournir une preuve de livraison lorsque la procédure l'exige.",
      "Signaler immédiatement tout incident, retard, accident, perte ou détérioration.",
      "En cas de livraison impossible, respecter la procédure de retour du colis.",
      "Remettre les sommes encaissées selon les procédures financières de LIVRET EXPRESS.",
      "Ne pas conserver ou utiliser personnellement l'argent appartenant aux commerçants.",
      "Respecter la confidentialité des clients et des commerçants.",
      "Ne pas utiliser les coordonnées des clients à des fins personnelles.",
      "Ne pas falsifier une livraison, un encaissement ou une preuve de remise.",
    ],
  },
  {
    id: "courier-fees",
    heading: "3.1. Attribution des missions et frais de livraison",
    paragraphs: ["Je reconnais que :"],
    bullets: [
      "Les missions sont attribuées selon les procédures de LIVRET EXPRESS.",
      "Lorsque le système le permet, je peux proposer un montant pour effectuer une livraison.",
      "Le montant proposé doit être examiné et approuvé par un administrateur ou le Directeur avant validation de la mission.",
      "Je ne dois pas modifier un montant déjà approuvé sans autorisation.",
      "Les commissions et frais applicables sont présentés séparément dans l'application.",
      "Je dois consulter les détails financiers de chaque mission avant de l'accepter.",
    ],
  },
  {
    id: "courier-cash",
    heading: "3.2. Encaissement et remise des fonds",
    paragraphs: [
      "Lorsque je suis chargé d'encaisser de l'argent auprès d'un client, je m'engage à :",
    ],
    bullets: [
      "Vérifier le montant à encaisser.",
      "Enregistrer correctement l'encaissement.",
      "Ne pas déclarer un paiement non reçu.",
      "Remettre les fonds selon les procédures définies.",
      "Demander une confirmation de remise lorsque le système le prévoit.",
      "Signaler immédiatement toute différence de caisse.",
    ],
  },
];

const COMMON_SECTIONS: LegalTextSection[] = [
  {
    id: "common-all",
    heading: "4. CONDITIONS COMMUNES À TOUS LES UTILISATEURS",
    paragraphs: ["Tous les utilisateurs de LIVRET EXPRESS s'engagent à :"],
    numberedItems: [
      "Ne pas partager leurs identifiants de connexion.",
      "Ne pas tenter d'accéder aux comptes d'autres utilisateurs.",
      "Ne pas manipuler, modifier ou falsifier les données de la plateforme.",
      "Respecter les règles de sécurité informatique.",
      "Respecter les autres utilisateurs.",
      "Ne pas utiliser la plateforme pour des activités illégales.",
      "Signaler les failles de sécurité, erreurs et activités suspectes.",
      "Accepter les vérifications nécessaires à la sécurité et au bon fonctionnement du service.",
    ],
    highlight:
      "LIVRET EXPRESS peut prendre des mesures proportionnées en cas de violation des présentes conditions : avertissement, restriction temporaire, suspension ou fermeture du compte, sous réserve des règles applicables et des procédures de contestation.",
  },
  {
    id: "privacy-summary",
    heading: "5. PROTECTION DES DONNÉES PERSONNELLES",
    paragraphs: [
      "Les utilisateurs comprennent que certaines informations sont nécessaires au fonctionnement de LIVRET EXPRESS, notamment :",
    ],
    bullets: [
      "Identité et coordonnées.",
      "Informations relatives aux boutiques.",
      "Documents d'identité.",
      "Selfies de vérification.",
      "Informations relatives aux commandes et aux livraisons.",
      "Informations nécessaires au suivi des paiements et des commissions.",
    ],
    highlight:
      "Ces informations doivent être utilisées uniquement pour les finalités annoncées, protégées contre les accès non autorisés et conservées pendant une durée justifiée par les obligations légales et opérationnelles. Les documents d'identité et les selfies ne doivent pas être accessibles publiquement ni visibles par les autres commerçants ou les livreurs.",
  },
  {
    id: "acceptance-clause",
    heading: "6. ACCEPTATION DES CONDITIONS",
    paragraphs: [
      "En cochant la case d'acceptation et en soumettant mon inscription, je reconnais :",
    ],
    bullets: [
      "Avoir lu les conditions correspondant à mon profil.",
      "Avoir compris mes obligations.",
      "M'engager à respecter les règles de LIVRET EXPRESS.",
      "Autoriser le traitement de mes informations conformément à la politique de confidentialité.",
      "Comprendre que mon compte reste soumis à la vérification et à l'approbation de l'administration.",
    ],
    highlight:
      "Je reconnais que la soumission de mon inscription ne constitue pas une activation automatique de mon compte.",
  },
];

export const OFFICIAL_PRIVACY_SECTIONS: LegalTextSection[] = [
  {
    id: "priv-1",
    heading: "Politique de confidentialité — LIVRET EXPRESS",
    paragraphs: [
      "Pays de lancement : Tchad • Devise de référence : FCFA (XAF) — Document provisoire à faire examiner et valider juridiquement avant publication.",
      "Les utilisateurs comprennent que certaines informations sont nécessaires au fonctionnement de LIVRET EXPRESS, notamment :",
    ],
    bullets: [
      "Identité et coordonnées.",
      "Informations relatives aux boutiques.",
      "Documents d'identité.",
      "Selfies de vérification.",
      "Informations relatives aux commandes et aux livraisons.",
      "Informations nécessaires au suivi des paiements et des commissions.",
    ],
    highlight:
      "Ces informations doivent être utilisées uniquement pour les finalités annoncées, protégées contre les accès non autorisés et conservées pendant une durée justifiée par les obligations légales et opérationnelles. Les documents d'identité et les selfies ne doivent pas être accessibles publiquement ni visibles par les autres commerçants ou les livreurs.",
  },
];

export const CHECKBOX_CGU_LABEL =
  "J'ai lu et j'accepte les conditions générales d'utilisation et d'engagement applicables à mon profil.";

export const CHECKBOX_PRIVACY_LABEL =
  "J'ai lu et j'accepte la politique de confidentialité de LIVRET EXPRESS.";

/**
 * Retourne exclusivement les sections des CGU applicables au profil choisi
 * (et à la formule choisie pour un Commerçant), sans jamais afficher les
 * conditions d'un autre profil ni d'une autre formule.
 */
export function getConditionsForProfile(
  profileChoice: PublicProfileChoice,
  planChoice: PlanChoice | "all_merchant_plans" = "standard"
): {
  scopeTitle: string;
  scopeBadge: string;
  sections: LegalTextSection[];
} {
  if (profileChoice === "merchant") {
    if (planChoice === "all_merchant_plans") {
      return {
        scopeTitle: "Conditions Commerçant — Standard, PRO & PRO MAX",
        scopeBadge: "Commerçant • Choix de formule à l'étape 4",
        sections: [
          PREAMBLE_SECTION,
          MERCHANT_GENERAL_SECTION,
          MERCHANT_PLAN_SECTIONS.standard,
          MERCHANT_PLAN_SECTIONS.pro,
          MERCHANT_PLAN_SECTIONS.pro_max,
          MERCHANT_PAYMENT_RENEWAL_SECTION,
          ...COMMON_SECTIONS,
        ],
      };
    }

    const planLabel =
      planChoice === "pro_max"
        ? "PRO MAX (17 500 FCFA / mois)"
        : planChoice === "pro"
          ? "PRO (12 500 FCFA / mois)"
          : "STANDARD (7 500 FCFA / mois)";
    return {
      scopeTitle: `Conditions Commerçant — Formule ${planChoice === "pro_max" ? "PRO MAX" : planChoice === "pro" ? "PRO" : "STANDARD"}`,
      scopeBadge: `Commerçant • ${planLabel}`,
      sections: [
        PREAMBLE_SECTION,
        MERCHANT_GENERAL_SECTION,
        MERCHANT_PLAN_SECTIONS[planChoice],
        MERCHANT_PAYMENT_RENEWAL_SECTION,
        ...COMMON_SECTIONS,
      ],
    };
  }

  if (profileChoice === "courier_closer") {
    return {
      scopeTitle: "Conditions Livreur & Closer (Profil combiné)",
      scopeBadge: "Profil combiné Livreur & Closer",
      sections: [
        PREAMBLE_SECTION,
        ...COURIER_SECTIONS,
        ...CLOSER_SECTIONS,
        ...COMMON_SECTIONS,
      ],
    };
  }

  if (profileChoice === "closer") {
    return {
      scopeTitle: "Conditions Closer (Téléopérateur)",
      scopeBadge: "Profil Closer",
      sections: [PREAMBLE_SECTION, ...CLOSER_SECTIONS, ...COMMON_SECTIONS],
    };
  }

  return {
    scopeTitle: "Conditions Livreur",
    scopeBadge: "Profil Livreur",
    sections: [PREAMBLE_SECTION, ...COURIER_SECTIONS, ...COMMON_SECTIONS],
  };
}
