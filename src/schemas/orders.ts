import { z } from "zod";
import { chadPhoneSchema } from "@/schemas/kyc";

export const createStoreSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Le nom de la boutique doit contenir au moins 2 caractères."),
  category: z.string().trim().optional(),
  city: z.string().trim().min(2, "La ville est requise."),
  district: z.string().trim().min(2, "Le quartier est requis."),
  landmark: z.string().trim().min(3, "Le point de repère est requis."),
  phone: chadPhoneSchema,
});

export const manualOrderItemSchema = z.object({
  product_id: z.string().uuid().nullable().optional(),
  product_label: z
    .string()
    .trim()
    .min(1, "Le nom de l'article est requis."),
  quantity: z
    .number()
    .int()
    .positive("La quantité doit être supérieure à 0."),
  unit_price_xaf: z
    .number()
    .int()
    .min(0, "Le prix unitaire ne peut pas être négatif."),
});

export const createManualOrderSchema = z.object({
  storeId: z.string().uuid("Veuillez sélectionner une boutique."),
  confirmationMode: z.enum(["merchant", "closer"], {
    message: "Choisissez le mode de confirmation.",
  }),
  customerName: z
    .string()
    .trim()
    .min(2, "Le nom du client destinataire est requis."),
  customerPhone: chadPhoneSchema,
  zoneId: z.string().uuid("Veuillez sélectionner la zone de livraison."),
  deliveryLandmark: z
    .string()
    .trim()
    .min(3, "Un point de repère précis est requis."),
  codAmountXaf: z
    .number()
    .int()
    .min(0, "Le montant à encaisser (FCFA) doit être positif ou nul."),
  items: z
    .array(manualOrderItemSchema)
    .min(1, "Ajoutez au moins un article à la commande."),
});

export const merchantOrderDecisionSchema = z.object({
  orderId: z.string().uuid("Commande invalide."),
  action: z.enum(["confirm", "cancel"]),
  note: z.string().trim().optional(),
});

export const closerOrderActionSchema = z.object({
  orderId: z.string().uuid("Commande invalide."),
  action: z.enum(["confirm", "postpone", "unreachable", "cancel"]),
  note: z.string().trim().optional(),
});

export const warehouseStockReceiptSchema = z.object({
  productId: z.string().uuid("Veuillez sélectionner un produit."),
  warehouseId: z.string().uuid("Veuillez sélectionner un entrepôt."),
  quantity: z
    .number()
    .int()
    .positive("La quantité reçue doit être supérieure à 0."),
  notes: z.string().trim().optional(),
});

export const warehouseOrderTransitionSchema = z.object({
  orderId: z.string().uuid("Commande invalide."),
  action: z.enum([
    "start_preparing",
    "mark_ready",
    "handover_to_courier",
    "receive_return",
    "return_to_merchant",
  ]),
  warehouseId: z.string().uuid().nullable().optional(),
  packagingTypeId: z.string().uuid().nullable().optional(),
  restockOnReturn: z.boolean().optional(),
  note: z.string().trim().optional(),
});

export const warehouseIncidentSchema = z.object({
  warehouseId: z.string().uuid("Veuillez sélectionner un entrepôt."),
  incidentType: z.enum([
    "damaged_product",
    "missing_item",
    "packaging_issue",
    "return_anomaly",
  ]),
  quantity: z
    .number()
    .int()
    .positive("La quantité doit être supérieure à 0."),
  description: z
    .string()
    .trim()
    .min(5, "Décrivez l'anomalie ou le dommage (5 caractères minimum)."),
  orderId: z.string().uuid().nullable().optional(),
  productId: z.string().uuid().nullable().optional(),
  deductDamagedStock: z.boolean().optional(),
});

export const assignCloserOrderSchema = z.object({
  orderId: z.string().uuid("Commande invalide."),
  closerId: z.string().uuid("Veuillez sélectionner un Closer approuvé."),
});
