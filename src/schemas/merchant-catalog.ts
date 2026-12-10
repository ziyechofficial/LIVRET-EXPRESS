import { z } from "zod";
import { createStoreSchema } from "@/schemas/orders";

export const updateMerchantStoreSchema = createStoreSchema.extend({
  storeId: z.string().uuid("Boutique invalide."),
  isActive: z.boolean(),
});

export const upsertMerchantProductSchema = z.object({
  productId: z.string().uuid("Produit invalide.").nullable().optional(),
  storeId: z.string().uuid("Veuillez sélectionner une boutique."),
  name: z
    .string()
    .trim()
    .min(1, "Le nom du produit est requis.")
    .max(160, "Nom de produit trop long."),
  sku: z.string().trim().max(80, "SKU trop long.").optional(),
  unitPriceXaf: z
    .number()
    .int("Le prix unitaire doit être un entier en FCFA.")
    .min(0, "Le prix unitaire ne peut pas être négatif."),
  storeStockQuantity: z
    .number()
    .int("La quantité en stock boutique doit être un entier.")
    .min(0, "La quantité en stock ne peut pas être négative."),
  isActive: z.boolean().default(true),
});
