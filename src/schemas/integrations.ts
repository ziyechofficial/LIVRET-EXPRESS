import { z } from "zod";

export const SHOPIFY_SHOP_DOMAIN_REGEX =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.myshopify\.com$/;

export const YOUCAN_STORE_DOMAIN_REGEX =
  /^[a-z0-9](?:[a-z0-9.-]{0,120}[a-z0-9])$/;

export function normalizeExternalDomainInput(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/+.*$/, "");
}

export const startShopifyOAuthSchema = z.object({
  storeId: z.string().uuid("Veuillez sélectionner une boutique."),
  confirmationMode: z.enum(["merchant", "closer"], {
    message: "Veuillez choisir le mode de confirmation des commandes.",
  }),
  shopDomain: z
    .string()
    .trim()
    .transform(normalizeExternalDomainInput)
    .refine(
      (val) => SHOPIFY_SHOP_DOMAIN_REGEX.test(val),
      "Le domaine Shopify doit respecter le format exact boutique.myshopify.com."
    ),
});

export const startYouCanOAuthSchema = z.object({
  storeId: z.string().uuid("Veuillez sélectionner une boutique."),
  confirmationMode: z.enum(["merchant", "closer"], {
    message: "Veuillez choisir le mode de confirmation des commandes.",
  }),
  shopDomain: z
    .string()
    .trim()
    .transform(normalizeExternalDomainInput)
    .refine(
      (val) => YOUCAN_STORE_DOMAIN_REGEX.test(val),
      "Veuillez saisir le domaine ou identifiant exact de votre boutique YouCan."
    ),
});

export const updateIntegrationConfirmationModeSchema = z.object({
  storeId: z.string().uuid("Boutique invalide."),
  provider: z.enum(["shopify", "youcan"], {
    message: "Fournisseur non pris en charge.",
  }),
  confirmationMode: z.enum(["merchant", "closer"], {
    message: "Mode de confirmation invalide.",
  }),
});

export const disconnectIntegrationSchema = z.object({
  integrationId: z.string().uuid("Intégration invalide."),
});

export const verifyImportedOrderSchema = z.object({
  orderId: z.string().uuid("Commande invalide."),
  customerName: z
    .string()
    .trim()
    .min(2, "Le nom du client doit contenir au moins 2 caractères.")
    .max(160, "Nom du client trop long."),
  customerPhone: z
    .string()
    .trim()
    .regex(
      /^\+235[0-9]{8}$/,
      "Le numéro client vérifié doit respecter le format +235XXXXXXXX."
    ),
  zoneId: z.string().uuid("Sélectionnez une zone géographique active valide."),
  deliveryLandmark: z
    .string()
    .trim()
    .min(3, "Le repère / adresse doit contenir au moins 3 caractères.")
    .max(300, "Adresse trop longue."),
  codAmountXaf: z
    .number()
    .int("Le montant COD en XAF doit être un entier.")
    .min(0, "Le montant COD en XAF ne peut pas être négatif."),
  verificationNote: z
    .string()
    .trim()
    .max(400, "Note trop longue.")
    .optional(),
  fallbackItemLabel: z.string().trim().max(180).optional(),
  fallbackItemQuantity: z.number().int().min(1).optional().nullable(),
  fallbackItemUnitPriceXaf: z
    .number()
    .int("Le prix unitaire en XAF de l'article doit être un entier.")
    .min(0, "Le prix unitaire en XAF ne peut pas être négatif.")
    .optional()
    .nullable(),
  itemPrices: z
    .array(
      z.object({
        id: z.string().uuid("Article invalide."),
        unit_price_xaf: z
          .number()
          .int("Chaque prix d'article en XAF doit être un entier.")
          .min(0, "Le prix unitaire en XAF ne peut pas être négatif."),
      })
    )
    .default([]),
});
