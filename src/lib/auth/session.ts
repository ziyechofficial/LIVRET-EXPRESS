import { redirect } from "next/navigation";
import {
  hasAdminPermission,
  hasCloserCapability,
  hasCourierCapability,
  isMerchantRole,
  isMergedCourierCloser,
  type AdminPermissionKey,
  type UserRole,
} from "@/lib/auth/roles";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";

type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];
type AdminPermissionsRow =
  Database["public"]["Tables"]["admin_permissions"]["Row"];
type SubscriptionRow = Database["public"]["Tables"]["subscriptions"]["Row"];
type PlanRow = Database["public"]["Tables"]["subscription_plans"]["Row"];

export interface PendingLegalReacceptance {
  cguId: string;
  cguVersion: string;
  privacyId: string;
  privacyVersion: string;
}

export interface WorkspaceContext {
  supabaseConfigured: boolean;
  userId: string;
  profile: ProfileRow;
  adminPermissions: AdminPermissionsRow | null;
  subscription: SubscriptionRow | null;
  plan: PlanRow | null;
  pendingLegalReacceptance?: PendingLegalReacceptance | null;
}

export { hasAdminPermission, isMerchantRole };

export function getDefaultWorkspacePath(
  ctx: Pick<WorkspaceContext, "profile" | "subscription">
): string {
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

/**
 * Charge l'utilisateur authentifié et son contexte complet côté serveur.
 * Retourne `{ configured: false }` si Supabase n'est pas configuré, ou `null` si non connecté.
 */
export async function getWorkspaceContext(): Promise<
  | { configured: false }
  | { configured: true; context: WorkspaceContext | null }
> {
  if (!isSupabaseConfigured()) {
    return { configured: false };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { configured: true, context: null };
  }

  const { data: profileData } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  const profile = profileData as ProfileRow | null;
  if (!profile) {
    return { configured: true, context: null };
  }

  let adminPermissions: AdminPermissionsRow | null = null;
  let subscription: SubscriptionRow | null = null;
  let plan: PlanRow | null = null;
  let pendingLegalReacceptance: PendingLegalReacceptance | null = null;

  if (profile.role === "admin") {
    const { data: perms } = await supabase
      .from("admin_permissions")
      .select("*")
      .eq("admin_id", profile.id)
      .maybeSingle();
    adminPermissions = (perms as AdminPermissionsRow | null) ?? null;
  }

  if (isMerchantRole(profile.role)) {
    const { data: subRows } = await supabase
      .from("subscriptions")
      .select("*")
      .eq("merchant_id", profile.id)
      .order("created_at", { ascending: false })
      .limit(1);

    subscription = (subRows?.[0] as SubscriptionRow | undefined) ?? null;

    if (subscription) {
      const { data: planRow } = await supabase
        .from("subscription_plans")
        .select("*")
        .eq("code", subscription.plan_code)
        .maybeSingle();
      plan = (planRow as PlanRow | null) ?? null;
    }
  }

  // Vérification de ré-acceptation si une nouvelle version des CGU/Confidentialité est publiée (Règle 9)
  if (
    isMerchantRole(profile.role) ||
    profile.role === "closer" ||
    profile.role === "courier"
  ) {
    const [{ data: currentDocs }, { data: userAcceptances }] =
      await Promise.all([
        supabase
          .from("legal_documents")
          .select("id, doc_type, version")
          .eq("is_current", true),
        supabase
          .from("legal_acceptances")
          .select("legal_document_id")
          .eq("user_id", profile.id),
      ]);

    const docs =
      (currentDocs as Array<{
        id: string;
        doc_type: "cgu" | "privacy_policy";
        version: string;
      }> | null) ?? [];
    const currentCgu = docs.find((d) => d.doc_type === "cgu");
    const currentPrivacy = docs.find((d) => d.doc_type === "privacy_policy");

    if (currentCgu && currentPrivacy) {
      const acceptedIds = new Set(
        (
          (userAcceptances as Array<{ legal_document_id: string }> | null) ?? []
        ).map((a) => a.legal_document_id)
      );
      if (
        !acceptedIds.has(currentCgu.id) ||
        !acceptedIds.has(currentPrivacy.id)
      ) {
        pendingLegalReacceptance = {
          cguId: currentCgu.id,
          cguVersion: currentCgu.version,
          privacyId: currentPrivacy.id,
          privacyVersion: currentPrivacy.version,
        };
      }
    }
  }

  return {
    configured: true,
    context: {
      supabaseConfigured: true,
      userId: user.id,
      profile,
      adminPermissions,
      subscription,
      plan,
      pendingLegalReacceptance,
    },
  };
}

/**
 * Contrôle d'accès serveur strict pour chaque page protégée par rôle et permission.
 */
export async function requireWorkspaceAccess(options: {
  allowedRoles: readonly UserRole[];
  requiredAdminPermission?: AdminPermissionKey;
  requiredAnyAdminPermission?: readonly AdminPermissionKey[];
  requireMerchantSubscriptionRecord?: boolean;
}): Promise<
  | { state: "unconfigured" }
  | { state: "forbidden"; context: WorkspaceContext; reason: string }
  | { state: "authorized"; context: WorkspaceContext }
> {
  const result = await getWorkspaceContext();

  if (!result.configured) {
    return { state: "unconfigured" };
  }

  if (!result.context) {
    redirect("/connexion");
  }

  const ctx = result.context;

  if (ctx.profile.account_status !== "approved") {
    redirect("/statut-compte");
  }

  const roleAllowed =
    options.allowedRoles.includes(ctx.profile.role) ||
    (options.allowedRoles.includes("closer") &&
      hasCloserCapability(ctx.profile)) ||
    (options.allowedRoles.includes("courier") &&
      hasCourierCapability(ctx.profile));

  if (!roleAllowed) {
    return {
      state: "forbidden",
      context: ctx,
      reason: "Votre profil ne dispose pas des droits requis pour cet espace.",
    };
  }

  if (
    options.requiredAdminPermission &&
    !hasAdminPermission(ctx, options.requiredAdminPermission)
  ) {
    return {
      state: "forbidden",
      context: ctx,
      reason: `Permission Administrateur requise : ${options.requiredAdminPermission}.`,
    };
  }

  if (
    options.requiredAnyAdminPermission &&
    options.requiredAnyAdminPermission.length > 0 &&
    !options.requiredAnyAdminPermission.some((perm) =>
      hasAdminPermission(ctx, perm)
    )
  ) {
    return {
      state: "forbidden",
      context: ctx,
      reason: `L'une des permissions suivantes est requise : ${options.requiredAnyAdminPermission.join(", ")}.`,
    };
  }

  if (options.requireMerchantSubscriptionRecord && isMerchantRole(ctx.profile.role)) {
    if (!ctx.subscription) {
      redirect("/abonnement/selection");
    }
    if (ctx.subscription.status === "pending_initial_payment") {
      redirect("/abonnement/paiement");
    }
  }

  return { state: "authorized", context: ctx };
}
