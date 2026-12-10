import type { WorkspaceContext } from "@/lib/auth/session";
import {
  hasAdminPermission,
  hasCloserCapability,
  hasCourierCapability,
  isMerchantRole,
  isMergedCourierCloser,
} from "@/lib/auth/roles";

export type NavIconKey =
  | "dashboard"
  | "kyc"
  | "payments"
  | "orders"
  | "create_order"
  | "warehouse"
  | "dispatch"
  | "zones"
  | "cash"
  | "accounting"
  | "team"
  | "legal"
  | "stock"
  | "stores"
  | "integrations"
  | "reports"
  | "calls"
  | "confirmations"
  | "route"
  | "wallet"
  | "subscription";

export interface RoleNavItem {
  id: string;
  label: string;
  shortLabel: string;
  href: string;
  icon: NavIconKey;
  inMobileBar?: boolean;
  readyAtCurrentStage: boolean;
  badgeText?: string;
}

/**
 * Construit uniquement les liens autorisés au rôle connecté, à ses permissions
 * granulaires (pour Administrateur) et à son forfait (pour Commerçant).
 * Aucun profil Magasinier séparé : l'entrepôt est sous `/admin/entrepot`.
 */
export function buildRoleNavigation(ctx: WorkspaceContext): {
  spaceTitle: string;
  items: RoleNavItem[];
  mobileItems: RoleNavItem[];
} {
  const { role } = ctx.profile;
  const items: RoleNavItem[] = [];
  let spaceTitle = "Espace partenaire";

  if (role === "direction") {
    spaceTitle = "Espace Direction";
    items.push(
      {
        id: "dir-home",
        label: "Vue exécutive",
        shortLabel: "Direction",
        href: "/direction",
        icon: "dashboard",
        inMobileBar: true,
        readyAtCurrentStage: true,
      },
      {
        id: "dir-kyc",
        label: "Validation KYC",
        shortLabel: "KYC",
        href: "/admin/kyc",
        icon: "kyc",
        inMobileBar: true,
        readyAtCurrentStage: true,
      },
      {
        id: "dir-payments",
        label: "Paiements abonnements",
        shortLabel: "Paiements",
        href: "/admin/paiements",
        icon: "payments",
        inMobileBar: true,
        readyAtCurrentStage: true,
      },
      {
        id: "dir-warehouse",
        label: "Entrepôt & Stocks",
        shortLabel: "Entrepôt",
        href: "/admin/entrepot",
        icon: "warehouse",
        inMobileBar: true,
        readyAtCurrentStage: true,
      },
      {
        id: "dir-dispatch",
        label: "Dispatch Closers",
        shortLabel: "Closers",
        href: "/admin/dispatch",
        icon: "dispatch",
        inMobileBar: true,
        readyAtCurrentStage: true,
      },
      {
        id: "dir-verify-orders",
        label: "Commandes à vérifier",
        shortLabel: "À vérifier",
        href: "/admin/commandes-a-verifier",
        icon: "orders",
        readyAtCurrentStage: true,
      },
      {
        id: "dir-dispatch-couriers",
        label: "Dispatch Livreurs & Preuves",
        shortLabel: "Livreurs",
        href: "/admin/dispatch-livreurs",
        icon: "route",
        inMobileBar: true,
        readyAtCurrentStage: true,
      },
      {
        id: "dir-accounting",
        label: "Comptabilité & Règles",
        shortLabel: "Compta",
        href: "/direction/comptabilite",
        icon: "accounting",
        inMobileBar: true,
        readyAtCurrentStage: true,
      },
      {
        id: "dir-cash",
        label: "Caisse & Réconciliation",
        shortLabel: "Caisse",
        href: "/admin/caisse",
        icon: "cash",
        readyAtCurrentStage: true,
      },
      {
        id: "dir-team",
        label: "Équipe & Permissions",
        shortLabel: "Équipe",
        href: "/direction/equipe",
        icon: "team",
        readyAtCurrentStage: true,
      },
      {
        id: "dir-legal",
        label: "Documents légaux",
        shortLabel: "Légal",
        href: "/direction/legal",
        icon: "legal",
        readyAtCurrentStage: true,
      },
      {
        id: "dir-zones",
        label: "Zones (N'Djamena / Provinces)",
        shortLabel: "Zones",
        href: "/admin/zones",
        icon: "zones",
        readyAtCurrentStage: true,
      }
    );
  } else if (role === "admin") {
    spaceTitle = "Espace Administrateur";
    items.push({
      id: "adm-home",
      label: "Tableau de bord",
      shortLabel: "Accueil",
      href: "/admin",
      icon: "dashboard",
      inMobileBar: true,
      readyAtCurrentStage: true,
    });

    if (
      hasAdminPermission(ctx, "can_dispatch") ||
      hasAdminPermission(ctx, "can_manage_warehouse")
    ) {
      items.push({
        id: "adm-verify-orders",
        label: "Commandes",
        shortLabel: "Commandes",
        href: "/admin/commandes-a-verifier",
        icon: "orders",
        inMobileBar: true,
        readyAtCurrentStage: true,
      });
    }

    if (
      hasAdminPermission(ctx, "can_dispatch") ||
      hasAdminPermission(ctx, "can_approve_courier_fees") ||
      hasAdminPermission(ctx, "can_view_delivery_proofs")
    ) {
      items.push({
        id: "adm-dispatch-couriers",
        label: "Livraisons",
        shortLabel: "Livreurs",
        href: "/admin/dispatch-livreurs",
        icon: "route",
        inMobileBar: true,
        readyAtCurrentStage: true,
      });
    }

    if (hasAdminPermission(ctx, "can_dispatch")) {
      items.push({
        id: "adm-dispatch",
        label: "Dispatch Closers",
        shortLabel: "Closers",
        href: "/admin/dispatch",
        icon: "dispatch",
        readyAtCurrentStage: true,
      });
    }

    if (hasAdminPermission(ctx, "can_manage_warehouse")) {
      items.push({
        id: "adm-warehouse",
        label: "Entrepôt & Stocks",
        shortLabel: "Entrepôt",
        href: "/admin/entrepot",
        icon: "warehouse",
        inMobileBar: true,
        readyAtCurrentStage: true,
      });
    }

    if (hasAdminPermission(ctx, "can_reconcile_cash")) {
      items.push({
        id: "adm-cash",
        label: "Caisse & Comptabilité",
        shortLabel: "Caisse",
        href: "/admin/caisse",
        icon: "cash",
        inMobileBar: true,
        readyAtCurrentStage: true,
      });
    }

    if (hasAdminPermission(ctx, "can_verify_local_payments")) {
      items.push({
        id: "adm-payments",
        label: "Paiements abonnements",
        shortLabel: "Paiements",
        href: "/admin/paiements",
        icon: "payments",
        readyAtCurrentStage: true,
      });
    }

    if (hasAdminPermission(ctx, "can_review_kyc")) {
      items.push({
        id: "adm-kyc",
        label: "Utilisateurs & KYC",
        shortLabel: "KYC",
        href: "/admin/kyc",
        icon: "team",
        inMobileBar: true,
        readyAtCurrentStage: true,
      });
    }

    if (hasAdminPermission(ctx, "can_manage_zones")) {
      items.push({
        id: "adm-zones",
        label: "Zones & Paramètres",
        shortLabel: "Zones",
        href: "/admin/zones",
        icon: "zones",
        readyAtCurrentStage: true,
      });
    }
  } else if (isMerchantRole(role)) {
    spaceTitle = ctx.plan
      ? `Espace Commerçant (${ctx.plan.name})`
      : "Espace Commerçant";
    const allowsInventory = Boolean(ctx.plan?.allows_inventory);
    const allowsIntegrations = Boolean(ctx.plan?.allows_integrations);
    const allowsMultiWarehouse = Boolean(
      ctx.plan?.allows_multi_warehouse || ctx.plan?.allows_packaging
    );

    items.push(
      {
        id: "mer-home",
        label: "Tableau de bord",
        shortLabel: "Accueil",
        href: "/commercant",
        icon: "dashboard",
        inMobileBar: true,
        readyAtCurrentStage: true,
      },
      {
        id: "mer-orders",
        label: "Mes commandes",
        shortLabel: "Commandes",
        href: "/commercant/commandes",
        icon: "orders",
        inMobileBar: true,
        readyAtCurrentStage: true,
      },
      {
        id: "mer-create-order",
        label: "Créer une commande",
        shortLabel: "Créer",
        href: "/commercant/commandes?nouvelle=1",
        icon: "create_order",
        readyAtCurrentStage: true,
      }
    );

    if (allowsInventory) {
      items.push({
        id: "mer-stock",
        label: "Gestion des stocks",
        shortLabel: "Stocks",
        href: "/commercant/produits",
        icon: "stock",
        readyAtCurrentStage: true,
      });
    } else {
      items.push({
        id: "mer-confirmations",
        label: "Confirmations",
        shortLabel: "Confirm.",
        href: "/commercant/commandes?filtre=confirmation",
        icon: "calls",
        readyAtCurrentStage: true,
      });
    }

    if (allowsMultiWarehouse) {
      items.push({
        id: "mer-warehouses",
        label: "Entrepôts & Emplacements",
        shortLabel: "Entrepôts",
        href: "/commercant#entrepots",
        icon: "warehouse",
        readyAtCurrentStage: true,
      });
    }

    items.push({
      id: "mer-stores",
      label: ctx.plan?.max_stores
        ? `Mes boutiques (max ${ctx.plan.max_stores})`
        : "Mes boutiques",
      shortLabel: "Boutiques",
      href: "/commercant/boutiques",
      icon: "stores",
      readyAtCurrentStage: true,
      badgeText: ctx.plan?.max_stores === null ? "Illimitées" : undefined,
    });

    if (allowsIntegrations) {
      items.push({
        id: "mer-integrations",
        label: "Intégrations",
        shortLabel: "Intégrations",
        href: "/commercant/integrations",
        icon: "integrations",
        readyAtCurrentStage: true,
        badgeText: "Shopify / YouCan",
      });
    }

    items.push({
      id: "mer-reports",
      label: allowsMultiWarehouse
        ? "Rapports & Analyses"
        : "Rapports & Statistiques",
      shortLabel: "Rapports",
      href: "/commercant#rapports",
      icon: "reports",
      inMobileBar: true,
      readyAtCurrentStage: true,
    });

    if (allowsMultiWarehouse) {
      items.push(
        {
          id: "mer-packaging",
          label: "Gestion des emballages",
          shortLabel: "Emballages",
          href: "/commercant#entrepots",
          icon: "confirmations",
          readyAtCurrentStage: true,
        },
        {
          id: "mer-accounting",
          label: "Comptabilité & Gains",
          shortLabel: "Compta",
          href: "/commercant#performance",
          icon: "accounting",
          readyAtCurrentStage: true,
        }
      );
    }

    items.push({
      id: "mer-sub",
      label: "Mon abonnement",
      shortLabel: "Forfait",
      href: "/abonnement/paiement",
      icon: "subscription",
      inMobileBar: true,
      readyAtCurrentStage: true,
    });
  } else if (isMergedCourierCloser(ctx.profile)) {
    spaceTitle = "Espace Livreur & Closer";
    items.push(
      {
        id: "mer-home",
        label: "Accueil fusionné",
        shortLabel: "Accueil",
        href: "/closer",
        icon: "dashboard",
        inMobileBar: true,
        readyAtCurrentStage: true,
      },
      {
        id: "mer-calls",
        label: "Appels à traiter",
        shortLabel: "Appels",
        href: "/closer/appels",
        icon: "calls",
        inMobileBar: true,
        readyAtCurrentStage: true,
      },
      {
        id: "mer-orders",
        label: "Commandes à confirmer",
        shortLabel: "Commandes",
        href: "/closer/commandes",
        icon: "confirmations",
        inMobileBar: true,
        readyAtCurrentStage: true,
      },
      {
        id: "mer-deliveries",
        label: "Mes livraisons & tournée",
        shortLabel: "Livraisons",
        href: "/livreur",
        icon: "route",
        inMobileBar: true,
        readyAtCurrentStage: true,
      },
      {
        id: "mer-gains",
        label: "Gains fusionnés & caisse",
        shortLabel: "Gains",
        href: "/closer/gains",
        icon: "wallet",
        inMobileBar: true,
        readyAtCurrentStage: true,
      }
    );
  } else if (hasCloserCapability(ctx.profile)) {
    spaceTitle = "Espace Closer";
    items.push(
      {
        id: "clo-home",
        label: "Accueil",
        shortLabel: "Accueil",
        href: "/closer",
        icon: "dashboard",
        inMobileBar: true,
        readyAtCurrentStage: true,
      },
      {
        id: "clo-calls",
        label: "Appels à traiter",
        shortLabel: "Appels",
        href: "/closer/appels",
        icon: "calls",
        inMobileBar: true,
        readyAtCurrentStage: true,
      },
      {
        id: "clo-conf",
        label: "Commandes à confirmer",
        shortLabel: "Commandes",
        href: "/closer/commandes",
        icon: "confirmations",
        inMobileBar: true,
        readyAtCurrentStage: true,
      },
      {
        id: "clo-gains",
        label: "Mes gains",
        shortLabel: "Gains",
        href: "/closer/gains",
        icon: "wallet",
        inMobileBar: true,
        readyAtCurrentStage: true,
      }
    );
  } else if (hasCourierCapability(ctx.profile)) {
    spaceTitle = "Espace Livreur";
    items.push(
      {
        id: "cou-home",
        label: "Tableau de bord",
        shortLabel: "Accueil",
        href: "/livreur",
        icon: "dashboard",
        inMobileBar: true,
        readyAtCurrentStage: true,
      },
      {
        id: "cou-route",
        label: "Mes livraisons",
        shortLabel: "Livraisons",
        href: "/livreur#tournee",
        icon: "route",
        inMobileBar: true,
        readyAtCurrentStage: true,
      },
      {
        id: "cou-missions",
        label: "Missions & tarifs",
        shortLabel: "Tarifs",
        href: "/livreur#missions",
        icon: "orders",
        inMobileBar: true,
        readyAtCurrentStage: true,
      },
      {
        id: "cou-cash",
        label: "Mes gains & caisse",
        shortLabel: "Gains",
        href: "/livreur#caisse",
        icon: "wallet",
        inMobileBar: true,
        readyAtCurrentStage: true,
      }
    );
  }

  const mobileItems = items.filter((item) => item.inMobileBar).slice(0, 5);

  return { spaceTitle, items, mobileItems };
}
