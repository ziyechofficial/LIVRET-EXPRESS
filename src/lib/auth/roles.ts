/**
 * Définition officielle des 7 profils utilisateurs de LIVRET EXPRESS au lancement.
 * Aucun profil Magasinier séparé n'existe : l'entrepôt est géré par les Administrateurs habilités.
 */
export const USER_ROLES = [
  "direction",
  "admin",
  "merchant_standard",
  "merchant_pro",
  "merchant_pro_max",
  "closer",
  "courier",
] as const;

export type UserRole = (typeof USER_ROLES)[number];

/**
 * Permissions granulaires attribuables à un Administrateur par la Direction,
 * séparant les opérations terrain/entrepôt des pouvoirs financiers réservés à la Direction.
 */
export const ADMIN_PERMISSIONS = [
  "can_review_kyc",
  "can_manage_warehouse",
  "can_dispatch",
  "can_approve_courier_fees",
  "can_verify_local_payments",
  "can_reconcile_cash",
  "can_view_delivery_proofs",
] as const;

export type AdminPermissionKey = (typeof ADMIN_PERMISSIONS)[number];

export const ROLE_LABELS_FR: Record<UserRole, string> = {
  direction: "Direction",
  admin: "Administrateur",
  merchant_standard: "Commerçant Standard",
  merchant_pro: "Commerçant PRO",
  merchant_pro_max: "Commerçant PRO MAX",
  closer: "Closer",
  courier: "Livreur",
};
