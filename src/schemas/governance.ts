import { z } from "zod";

export const updateAdminPermissionsSchema = z.object({
  adminId: z.string().uuid("Compte Administrateur invalide."),
  can_review_kyc: z.boolean(),
  can_manage_warehouse: z.boolean(),
  can_manage_zones: z.boolean(),
  can_dispatch: z.boolean(),
  can_approve_courier_fees: z.boolean(),
  can_verify_local_payments: z.boolean(),
  can_reconcile_cash: z.boolean(),
  can_view_delivery_proofs: z.boolean(),
});

export const legalDocumentFormSchema = z.object({
  docType: z.enum(["cgu", "privacy_policy"], {
    message: "Type de document légal invalide.",
  }),
  version: z
    .string()
    .trim()
    .min(1, "La version est obligatoire (ex. 1.0).")
    .max(40, "Version trop longue."),
  title: z
    .string()
    .trim()
    .min(3, "Le titre doit contenir au moins 3 caractères.")
    .max(180),
  contentMarkdown: z
    .string()
    .trim()
    .min(20, "Le texte officiel doit contenir au moins 20 caractères."),
  draftId: z.string().uuid().nullable().optional(),
});

export const createGeoZoneSchema = z.object({
  region: z
    .string()
    .trim()
    .min(2, "La région doit contenir au moins 2 caractères.")
    .max(80),
  city: z
    .string()
    .trim()
    .min(2, "La ville doit contenir au moins 2 caractères.")
    .max(80),
  district: z
    .string()
    .trim()
    .min(2, "Le quartier ou district doit contenir au moins 2 caractères.")
    .max(120),
});

export const toggleGeoZoneSchema = z.object({
  zoneId: z.string().uuid("Zone géographique invalide."),
  isActive: z.boolean(),
});
