import type { PublicProfileChoice } from "@/schemas/kyc";

export interface ProfileConditionsConfig {
  title: string;
  mandatoryInfo: string[];
  requiredDocuments: string[];
  eligibility: string[];
  verificationNote: string;
}

/**
 * Conditions et pièces requises affichées dans le panneau dépliable de l'inscription
 * pour chaque profil public (Commerçant, Livreur, Closer).
 * Ce contenu est prêt à être remplacé par les textes définitifs fournis par la Direction.
 */
export const PROFILE_CONDITIONS: Record<
  PublicProfileChoice,
  ProfileConditionsConfig
> = {
  merchant: {
    title: "Conditions et pièces requises pour l'inscription d'un Commerçant",
    mandatoryInfo: [
      "Nom et prénom (identiques à la pièce d'identité)",
      "Numéro de téléphone valide (+235)",
      "Adresse e-mail valide pour l'accès au compte",
      "Nom de la boutique",
      "Adresse / Quartier de la boutique (facultative à l'inscription)",
    ],
    requiredDocuments: [
      "Pièce d'identité valide filmée directement via la caméra (Recto et Verso NNI ou Passeport — aucune importation de fichier)",
      "Selfie clair et récent pris en direct devant la caméra pour confirmer votre identité",
    ],
    eligibility: [
      "Être majeur (18 ans et plus)",
      "Disposer d'une activité commerciale (boutique en ligne ou physique)",
      "Fournir des informations exactes et vérifiables",
      "Accepter les Conditions Générales d'Utilisation et la Politique de confidentialité",
    ],
    verificationNote:
      "Toute demande est vérifiée par notre équipe avant l'activation définitive du compte et le paiement de votre formule d'abonnement.",
  },
  courier: {
    title: "Conditions et pièces requises pour l'inscription d'un Livreur",
    mandatoryInfo: [
      "Nom et prénom (identiques à la pièce d'identité)",
      "Numéro de téléphone valide (+235) joignable sur le terrain",
      "Adresse e-mail valide pour la connexion",
      "Type d'engin, immatriculation et zones préférées (facultatifs)",
    ],
    requiredDocuments: [
      "Pièce d'identité valide filmée directement via la caméra (Recto et Verso — aucune importation de fichier)",
      "Selfie clair et récent pris en direct devant la caméra",
    ],
    eligibility: [
      "Être majeur (18 ans et plus) et apte à effectuer des livraisons",
      "Disposer d'un moyen de déplacement fiable (moto, tricycle ou voiture)",
      "Respecter la prise de preuve photo lors des livraisons et la remise des espèces collectées",
      "Accepter les Conditions Générales d'Utilisation et la Politique de confidentialité",
    ],
    verificationNote:
      "Votre dossier est vérifié manuellement par notre équipe avant toute affectation de mission de livraison.",
  },
  closer: {
    title: "Conditions et pièces requises pour l'inscription d'un Closer",
    mandatoryInfo: [
      "Nom et prénom (identiques à la pièce d'identité)",
      "Numéro de téléphone valide (+235)",
      "Adresse e-mail valide pour accéder à votre file de confirmation",
      "Disponibilités horaires et expérience (facultatives)",
    ],
    requiredDocuments: [
      "Pièce d'identité valide filmée directement via la caméra (Recto et Verso — aucune importation de fichier)",
      "Selfie clair et récent pris en direct devant la caméra",
    ],
    eligibility: [
      "Être majeur (18 ans et plus) et joignable pour appeler les clients",
      "Traiter avec rigueur et honnêteté les commandes attribuées",
      "Respecter la confidentialité des numéros et informations clients",
      "Accepter les Conditions Générales d'Utilisation et la Politique de confidentialité",
    ],
    verificationNote:
      "Toute demande Closer est examinée par notre équipe avant l'ouverture des attributions de commandes.",
  },
  courier_closer: {
    title:
      "Conditions et pièces requises pour le profil combiné Livreur & Closer",
    mandatoryInfo: [
      "Nom et prénom (identiques à la pièce d'identité)",
      "Numéro de téléphone valide (+235)",
      "Adresse e-mail unique utilisée pour accéder à votre interface fusionnée",
      "Informations Livreur (engin, immatriculation, zones) et Closer (disponibilités, expérience) facultatives",
    ],
    requiredDocuments: [
      "Pièce d'identité valide filmée directement via la caméra (Recto et Verso NNI ou Passeport — aucune importation de fichier)",
      "Selfie clair et récent pris en direct devant la caméra",
    ],
    eligibility: [
      "Être majeur (18 ans et plus) et respecter les règles applicables aux Livreurs et aux Closers",
      "Disposer d'un moyen de transport fiable et être joignable pour confirmer les commandes",
      "Accepter les Conditions Générales d'Utilisation (Livreur + Closer) et la Politique de confidentialité",
    ],
    verificationNote:
      "Votre dossier combiné est vérifié manuellement par notre équipe avant l'activation des deux activités dans votre interface fusionnée.",
  },
};
