import { z } from "zod";
import { PLAN_CHOICES } from "@/schemas/kyc";

export const LOCAL_PAYMENT_PROVIDERS = [
  "airtel_money",
  "moov_money",
  "bank_transfer",
  "cash_agency",
] as const;

export const PAYMENT_PROOF_ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
] as const;

export const MAX_PAYMENT_PROOF_BYTES = 10 * 1024 * 1024; // 10 Mo

export const planSelectionSchema = z.object({
  planCode: z.enum(PLAN_CHOICES, {
    message: "Veuillez sélectionner une formule d'abonnement valide.",
  }),
});

export const localPaymentSubmissionSchema = z.object({
  subscriptionId: z.string().uuid("Abonnement invalide."),
  planCode: z.enum(PLAN_CHOICES),
  provider: z.enum(LOCAL_PAYMENT_PROVIDERS, {
    message: "Veuillez choisir un mode de paiement local valide.",
  }),
  externalReference: z
    .string()
    .trim()
    .min(3, "Veuillez saisir la référence de la transaction ou du reçu."),
});

export const verifyLocalPaymentSchema = z
  .object({
    paymentId: z.string().uuid("Identifiant de paiement invalide."),
    decision: z.enum(["confirmed", "rejected"]),
    verificationNotes: z.string().trim().optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.decision === "rejected" &&
      (!data.verificationNotes || data.verificationNotes.length < 5)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["verificationNotes"],
        message:
          "Veuillez saisir un motif de rejet d'au moins 5 caractères.",
      });
    }
  });
