import type { Database } from "@/types/database.types";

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
  "can_manage_zones",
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

type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];
type AdminPermissionsRow =
  Database["public"]["Tables"]["admin_permissions"]["Row"];
type SubscriptionRow = Database["public"]["Tables"]["subscriptions"]["Row"];

export function isMerchantRole(role: UserRole): boolean {
  return (
    role === "merchant_standard" ||
    role === "merchant_pro" ||
    role === "merchant_pro_max"
  );
}

export function hasCourierCapability(
  profile: Pick<ProfileRow, "role"> & { can_deliver?: boolean | null }
): boolean {
  return profile.role === "courier" || Boolean(profile.can_deliver);
}

export function hasCloserCapability(
  profile: Pick<ProfileRow, "role"> & { can_close?: boolean | null }
): boolean {
  return profile.role === "closer" || Boolean(profile.can_close);
}

export function isMergedCourierCloser(
  profile: Pick<ProfileRow, "role"> & {
    can_deliver?: boolean | null;
    can_close?: boolean | null;
  }
): boolean {
  return hasCourierCapability(profile) && hasCloserCapability(profile);
}

export function getProfileRoleDisplayLabel(
  profile: Pick<ProfileRow, "role"> & {
    can_deliver?: boolean | null;
    can_close?: boolean | null;
  },
  lang: "fr" | "en" | "ar" = "fr"
): string {
  const labels = {
    fr: {
      ...ROLE_LABELS_FR,
      courier_closer: "Livreur & Closer",
    },
    en: {
      direction: "Management",
      admin: "Administrator",
      merchant_standard: "Standard Merchant",
      merchant_pro: "PRO Merchant",
      merchant_pro_max: "PRO MAX Merchant",
      closer: "Closer",
      courier: "Courier",
      courier_closer: "Courier & Closer",
    },
    ar: {
      direction: "الإدارة العامة",
      admin: "المسؤول",
      merchant_standard: "تاجر Standard",
      merchant_pro: "تاجر PRO",
      merchant_pro_max: "تاجر PRO MAX",
      closer: "مؤكِّد الطلبات",
      courier: "مندوب التوصيل",
      courier_closer: "مندوب توصيل ومؤكِّد",
    },
  }[lang];

  if (isMergedCourierCloser(profile)) {
    return labels.courier_closer;
  }
  return labels[profile.role];
}

export function hasAdminPermission(
  ctx: {
    profile: Pick<ProfileRow, "account_status" | "role">;
    adminPermissions: AdminPermissionsRow | null;
  },
  permission: AdminPermissionKey
): boolean {
  if (ctx.profile.account_status !== "approved") {
    return false;
  }
  if (ctx.profile.role === "direction") {
    return true;
  }
  if (ctx.profile.role !== "admin" || !ctx.adminPermissions) {
    return false;
  }
  return Boolean(ctx.adminPermissions[permission]);
}

export function getDefaultWorkspacePath(ctx: {
  profile: Pick<
    ProfileRow,
    "role" | "account_status" | "can_close" | "can_deliver"
  >;
  subscription: Pick<SubscriptionRow, "status"> | null;
}): string {
  const { role, account_status } = ctx.profile;

  if (account_status !== "approved") {
    return "/statut-compte";
  }

  if (role === "direction") return "/direction";
  if (role === "admin") return "/admin";
  if (isMergedCourierCloser(ctx.profile)) return "/closer";
  if (hasCloserCapability(ctx.profile)) return "/closer";
  if (hasCourierCapability(ctx.profile)) return "/livreur";

  if (isMerchantRole(role)) {
    if (!ctx.subscription) {
      return "/abonnement/selection";
    }
    if (ctx.subscription.status === "pending_initial_payment") {
      return "/abonnement/paiement";
    }
    return "/commercant";
  }

  return "/statut-compte";
}
