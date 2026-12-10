import { z } from "zod";

export const DELIVERY_PROOF_ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const MAX_DELIVERY_PROOF_BYTES = 10 * 1024 * 1024; // 10 Mo

export const PROOF_TYPES = [
  "pickup",
  "delivered",
  "delivery_failed",
  "returned",
] as const;

export const COLLECTION_METHODS = [
  "cash",
  "airtel_money",
  "moov_money",
  "prepaid",
] as const;

export const assignCourierOrderSchema = z.object({
  orderId: z.string().uuid("Commande invalide."),
  courierId: z.string().uuid("Veuillez sélectionner un Livreur approuvé."),
});

export const proposeCourierFeeSchema = z.object({
  deliveryId: z.string().uuid("Mission invalide."),
  proposedFeeXaf: z
    .number()
    .int("Le tarif doit être un entier en FCFA.")
    .positive("Le tarif proposé doit être strictement supérieur à 0 FCFA."),
  note: z.string().trim().max(300).optional(),
});

export const decideCourierFeeSchema = z
  .object({
    deliveryId: z.string().uuid("Mission invalide."),
    decision: z.enum(["approve", "reject"]),
    approvedFeeXaf: z
      .number()
      .int("Le montant doit être un entier en FCFA.")
      .positive("Le montant doit être strictement supérieur à 0 FCFA.")
      .nullable()
      .optional(),
    note: z.string().trim().max(300).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.decision === "reject" && (!data.note || data.note.length < 3)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["note"],
        message:
          "Un motif d'au moins 3 caractères est requis pour refuser un tarif.",
      });
    }
  });

export const recordDeliveryProofSchema = z.object({
  deliveryId: z.string().uuid("Mission invalide."),
  proofType: z.enum(PROOF_TYPES),
  storagePath: z.string().trim().min(5, "Chemin de preuve invalide."),
});

export const courierUpdateStepSchema = z
  .object({
    deliveryId: z.string().uuid("Mission invalide."),
    targetStatus: z.enum([
      "picked_up",
      "in_transit",
      "delivered",
      "delivery_failed",
      "returned_to_warehouse",
    ]),
    note: z.string().trim().max(400).optional(),
    failedReason: z.string().trim().max(400).optional(),
    collectionMethod: z.enum(COLLECTION_METHODS).nullable().optional(),
    cashCollectedXaf: z
      .number()
      .int("Le montant encaissé doit être un entier en FCFA.")
      .min(0, "Le montant encaissé ne peut pas être négatif.")
      .nullable()
      .optional(),
    proofStoragePath: z.string().trim().nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.targetStatus === "delivered") {
      if (!data.collectionMethod) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["collectionMethod"],
          message: "Choisissez le mode d'encaissement client.",
        });
      }
      if (
        data.collectionMethod === "cash" &&
        (data.cashCollectedXaf === null ||
          data.cashCollectedXaf === undefined ||
          data.cashCollectedXaf < 0)
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["cashCollectedXaf"],
          message:
            "Renseignez le montant en espèces encaissées (positif ou nul).",
        });
      }
    }

    if (
      data.targetStatus === "delivery_failed" &&
      (!data.failedReason || data.failedReason.length < 3)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["failedReason"],
        message:
          "Précisez le motif de l'échec de livraison (3 caractères minimum).",
      });
    }
  });
