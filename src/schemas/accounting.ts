import { z } from "zod";
import { LOCAL_PAYMENT_PROVIDERS } from "@/schemas/subscription";

export const publishAccountingRuleSchema = z
  .object({
    ruleName: z
      .string()
      .trim()
      .min(3, "Le nom de la règle doit contenir au moins 3 caractères."),
    confirmationFeeTotalXaf: z
      .number()
      .int("Montant entier en FCFA requis.")
      .min(0, "Le total ne peut pas être négatif."),
    closerShareXaf: z
      .number()
      .int("Montant entier en FCFA requis.")
      .min(0, "La part Closer ne peut pas être négative."),
    warehouseShareXaf: z
      .number()
      .int("Montant entier en FCFA requis.")
      .min(0, "La part Entrepôt ne peut pas être négative."),
    platformConfirmationShareXaf: z
      .number()
      .int("Montant entier en FCFA requis.")
      .min(0, "La part Plateforme ne peut pas être négative."),
    failedDeliveryCourierPct: z
      .number()
      .min(0, "Le pourcentage doit être compris entre 0 et 100.")
      .max(100, "Le pourcentage doit être compris entre 0 et 100.")
      .nullable()
      .optional(),
    maxCourierCashHoldingXaf: z
      .number()
      .int("Montant entier en FCFA requis.")
      .min(0, "Le plafond d'espèces doit être positif ou nul.")
      .nullable()
      .optional(),
    effectiveFrom: z.string().trim().nullable().optional(),
    effectiveUntil: z.string().trim().nullable().optional(),
  })
  .superRefine((data, ctx) => {
    const sum =
      data.closerShareXaf +
      data.warehouseShareXaf +
      data.platformConfirmationShareXaf;

    if (sum !== data.confirmationFeeTotalXaf) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["confirmationFeeTotalXaf"],
        message: `La somme Closer (${data.closerShareXaf}) + Entrepôt (${data.warehouseShareXaf}) + Plateforme (${data.platformConfirmationShareXaf}) = ${sum} doit être égale au Total (${data.confirmationFeeTotalXaf}).`,
      });
    }
  });

export const reconcileCourierCashSchema = z.object({
  courierId: z.string().uuid("Livreur invalide."),
  declaredCashXaf: z
    .number()
    .int("Montant entier en FCFA requis.")
    .min(0, "Le montant déclaré ne peut pas être négatif."),
  receivedCashXaf: z
    .number()
    .int("Montant entier en FCFA requis.")
    .min(0, "Le montant reçu ne peut pas être négatif."),
  notes: z.string().trim().max(400).optional(),
});

export const courierPayoutRequestSchema = z.object({
  amountXaf: z
    .number()
    .int("Montant entier en FCFA requis.")
    .positive("Le montant demandé doit être supérieur à 0 FCFA."),
  paymentMethod: z.enum(LOCAL_PAYMENT_PROVIDERS, {
    message: "Sélectionnez un mode de reversement prévu.",
  }),
});

export const directionCreatePayoutSchema = z.object({
  courierId: z.string().uuid("Livreur invalide."),
  amountXaf: z
    .number()
    .int("Montant entier en FCFA requis.")
    .positive("Le montant du reversement doit être supérieur à 0 FCFA."),
  paymentMethod: z.enum(LOCAL_PAYMENT_PROVIDERS, {
    message: "Sélectionnez un mode de reversement prévu.",
  }),
});

export const decidePayoutSchema = z
  .object({
    payoutId: z.string().uuid("Reversement invalide."),
    decision: z.enum(["approve", "mark_paid", "reject"]),
    externalReference: z.string().trim().max(200).optional(),
    proofStoragePath: z.string().trim().nullable().optional(),
    rejectionReason: z.string().trim().max(400).optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.decision === "mark_paid" &&
      (!data.externalReference || data.externalReference.length < 3)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["externalReference"],
        message:
          "Une référence réelle de transaction ou de reçu (3 caractères minimum) est obligatoire pour confirmer le paiement.",
      });
    }

    if (
      data.decision === "reject" &&
      (!data.rejectionReason || data.rejectionReason.length < 5)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["rejectionReason"],
        message:
          "Un motif d'au moins 5 caractères est obligatoire pour rejeter un reversement.",
      });
    }
  });

export const resolveDisputeSchema = z.object({
  disputeId: z.string().uuid("Litige invalide."),
  resolutionNote: z
    .string()
    .trim()
    .min(5, "Saisissez une note de résolution (5 caractères minimum)."),
});

export const reverseLedgerTransactionSchema = z.object({
  transactionId: z.string().uuid("Transaction comptable invalide."),
  reason: z
    .string()
    .trim()
    .min(5, "Un motif détaillé (5 caractères minimum) est requis pour toute contre-écriture."),
});
