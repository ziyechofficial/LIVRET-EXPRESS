import { z } from "zod";
import { normalizeChadPhone } from "@/lib/formatters";

export const PUBLIC_PROFILE_CHOICES = [
  "merchant",
  "closer",
  "courier",
  "courier_closer",
] as const;
export type PublicProfileChoice = (typeof PUBLIC_PROFILE_CHOICES)[number];

export const PLAN_CHOICES = ["standard", "pro", "pro_max"] as const;
export type PlanChoice = (typeof PLAN_CHOICES)[number];

export const ID_DOCUMENT_TYPES = ["nni", "passport"] as const;
export type IdDocumentType = (typeof ID_DOCUMENT_TYPES)[number];

export const ONBOARDING_PAYMENT_PROVIDERS = [
  "airtel_money",
  "moov_money",
  "cash_agency",
  "stripe",
] as const;
export type OnboardingPaymentProvider =
  (typeof ONBOARDING_PAYMENT_PROVIDERS)[number];

export const KYC_ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
] as const;

export const SELFIE_ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const MAX_KYC_FILE_BYTES = 10 * 1024 * 1024; // 10 Mo

export const chadPhoneSchema = z
  .string()
  .trim()
  .transform((val) => normalizeChadPhone(val))
  .refine((val) => /^\+235[0-9]{8}$/.test(val), {
    message: "Saisissez un numéro tchadien valide au format +235XXXXXXXX.",
  });

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .email("Veuillez saisir une adresse e-mail valide."),
  password: z.string().min(1, "Veuillez saisir votre mot de passe."),
});

export const strongPasswordSchema = z
  .string()
  .min(8, "Le mot de passe doit contenir au moins 8 caractères.")
  .refine((val) => /[A-Za-zÀ-ÿ]/.test(val), {
    message: "Le mot de passe doit contenir au moins une lettre.",
  })
  .refine((val) => /[0-9]/.test(val), {
    message: "Le mot de passe doit contenir au moins un chiffre.",
  });

/**
 * Étape 1 : informations personnelles, sécurité (mot de passe + confirmation) et profil.
 */
export const accountCreationStepSchema = z
  .object({
    profileChoice: z.enum(PUBLIC_PROFILE_CHOICES, {
      message:
        "Veuillez choisir votre profil (Commerçant, Livreur, Closer ou Livreur & Closer).",
    }),
    lastName: z
      .string()
      .trim()
      .min(2, "Le nom doit contenir au moins 2 caractères."),
    firstName: z
      .string()
      .trim()
      .min(2, "Le prénom doit contenir au moins 2 caractères."),
    phone: chadPhoneSchema,
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email("Veuillez saisir une adresse e-mail valide."),
    district: z
      .string()
      .trim()
      .min(2, "Veuillez saisir votre quartier (obligatoire)."),
    password: strongPasswordSchema,
    confirmPassword: z.string(),
    businessName: z.string().trim().optional(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Les mots de passe ne correspondent pas.",
  })
  .superRefine((data, ctx) => {
    if (data.profileChoice === "merchant") {
      if (!data.businessName || data.businessName.length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["businessName"],
          message: "Le nom de votre boutique est obligatoire.",
        });
      }
    }
  });

/**
 * Validation complète des coordonnées & champs propres au profil avant soumission KYC.
 * L'adresse et le quartier de la boutique sont facultatifs.
 */
export const profileDetailsStepSchema = z
  .object({
    profileChoice: z.enum(PUBLIC_PROFILE_CHOICES),
    fullName: z
      .string()
      .trim()
      .min(2, "Le nom complet doit contenir au moins 2 caractères."),
    phone: chadPhoneSchema,
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email("Veuillez saisir une adresse e-mail valide."),
    city: z.string().trim().optional(),
    district: z
      .string()
      .trim()
      .min(2, "Veuillez saisir votre quartier (obligatoire)."),

    // Champs Commerçant (seul le nom de la boutique est obligatoire)
    businessName: z.string().trim().optional(),
    businessCategory: z.string().trim().optional(),
    businessCity: z.string().trim().optional(),
    businessDistrict: z.string().trim().optional(),
    businessLandmark: z.string().trim().optional(),
    intendedPlanCode: z.enum(PLAN_CHOICES).optional(),

    // Suggestions optionnelles Closer
    closerAvailability: z.string().trim().optional(),
    closerExperience: z.string().trim().optional(),

    // Suggestions optionnelles Livreur
    vehicleType: z.string().trim().optional(),
    vehiclePlate: z.string().trim().optional(),
    preferredZonesText: z.string().trim().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.profileChoice === "merchant") {
      if (!data.businessName || data.businessName.length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["businessName"],
          message: "Le nom de votre boutique est requis.",
        });
      }
    }
  });

export const legalConsentsSchema = z.object({
  acceptCgu: z.literal(true, {
    message: "Vous devez accepter les Conditions Générales d'Utilisation.",
  }),
  acceptPrivacy: z.literal(true, {
    message: "Vous devez accepter la Politique de Confidentialité.",
  }),
});

export const kycResubmissionSchema = z
  .object({
    profileChoice: z.enum(PUBLIC_PROFILE_CHOICES),
    fullName: z
      .string()
      .trim()
      .min(2, "Le nom complet doit contenir au moins 2 caractères."),
    phone: chadPhoneSchema,
    city: z.string().trim().optional(),
    district: z
      .string()
      .trim()
      .min(2, "Veuillez saisir votre quartier (obligatoire)."),
    businessName: z.string().trim().optional(),
    businessCategory: z.string().trim().optional(),
    businessCity: z.string().trim().optional(),
    businessDistrict: z.string().trim().optional(),
    businessLandmark: z.string().trim().optional(),
    intendedPlanCode: z.enum(PLAN_CHOICES).optional(),
    closerAvailability: z.string().trim().optional(),
    closerExperience: z.string().trim().optional(),
    vehicleType: z.string().trim().optional(),
    vehiclePlate: z.string().trim().optional(),
    preferredZonesText: z.string().trim().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.profileChoice === "merchant") {
      if (!data.businessName || data.businessName.length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["businessName"],
          message: "Le nom de la boutique est requis.",
        });
      }
    }
  });

export const planSelectionSchema = z.object({
  planCode: z.enum(PLAN_CHOICES, {
    message: "Veuillez choisir une formule d'abonnement valide.",
  }),
});

export const kycDecisionSchema = z
  .object({
    applicationId: z.string().uuid("Identifiant de dossier invalide."),
    decision: z.enum(["approved", "rejected"]),
    rejectionReason: z.string().trim().optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.decision === "rejected" &&
      (!data.rejectionReason || data.rejectionReason.length < 5)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["rejectionReason"],
        message:
          "Veuillez saisir un motif de refus d'au moins 5 caractères.",
      });
    }
  });
