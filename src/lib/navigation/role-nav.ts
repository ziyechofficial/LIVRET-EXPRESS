import type { WorkspaceContext } from "@/lib/auth/session";
import {
  hasAdminPermission,
  hasCloserCapability,
  hasCourierCapability,
  isMerchantRole,
  isMergedCourierCloser,
} from "@/lib/auth/roles";
import type { AppLanguage } from "@/lib/i18n/translations";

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

const NAV_LOCALE_TEXT: Record<
  AppLanguage,
  {
    partnerSpace: string;
    directionSpace: string;
    adminSpace: string;
    merchantSpace: string;
    mergedSpace: string;
    closerSpace: string;
    courierSpace: string;
    unlimitedBadge: string;
    storesWithMax: (max: number) => string;
    items: Record<string, { label: string; shortLabel: string }>;
  }
> = {
  fr: {
    partnerSpace: "Espace partenaire",
    directionSpace: "Espace Direction",
    adminSpace: "Espace Administrateur",
    merchantSpace: "Espace Commerçant",
    mergedSpace: "Espace Livreur & Closer",
    closerSpace: "Espace Closer",
    courierSpace: "Espace Livreur",
    unlimitedBadge: "Illimitées",
    storesWithMax: (max) => `Mes boutiques (max ${max})`,
    items: {
      "dir-home": { label: "Vue exécutive", shortLabel: "Direction" },
      "dir-kyc": { label: "Validation KYC", shortLabel: "KYC" },
      "dir-payments": { label: "Paiements abonnements", shortLabel: "Paiements" },
      "dir-warehouse": { label: "Entrepôt & Stocks", shortLabel: "Entrepôt" },
      "dir-dispatch": { label: "Dispatch Closers", shortLabel: "Closers" },
      "dir-verify-orders": { label: "Commandes à vérifier", shortLabel: "À vérifier" },
      "dir-dispatch-couriers": { label: "Dispatch Livreurs & Preuves", shortLabel: "Livreurs" },
      "dir-accounting": { label: "Comptabilité & Règles", shortLabel: "Compta" },
      "dir-cash": { label: "Caisse & Réconciliation", shortLabel: "Caisse" },
      "dir-team": { label: "Équipe & Permissions", shortLabel: "Équipe" },
      "dir-legal": { label: "Documents légaux", shortLabel: "Légal" },
      "dir-zones": { label: "Zones (N'Djamena / Provinces)", shortLabel: "Zones" },
      "adm-home": { label: "Tableau de bord", shortLabel: "Accueil" },
      "adm-verify-orders": { label: "Commandes", shortLabel: "Commandes" },
      "adm-dispatch-couriers": { label: "Livraisons", shortLabel: "Livreurs" },
      "adm-dispatch": { label: "Dispatch Closers", shortLabel: "Closers" },
      "adm-warehouse": { label: "Entrepôt & Stocks", shortLabel: "Entrepôt" },
      "adm-cash": { label: "Caisse & Comptabilité", shortLabel: "Caisse" },
      "adm-payments": { label: "Paiements abonnements", shortLabel: "Paiements" },
      "adm-kyc": { label: "Utilisateurs & KYC", shortLabel: "KYC" },
      "adm-zones": { label: "Zones & Paramètres", shortLabel: "Zones" },
      "mer-home": { label: "Tableau de bord", shortLabel: "Accueil" },
      "mer-orders": { label: "Mes commandes", shortLabel: "Commandes" },
      "mer-create-order": { label: "Créer une commande", shortLabel: "Créer" },
      "mer-stock": { label: "Gestion des stocks", shortLabel: "Stocks" },
      "mer-confirmations": { label: "Confirmations", shortLabel: "Confirm." },
      "mer-warehouses": { label: "Entrepôts & Emplacements", shortLabel: "Entrepôts" },
      "mer-stores": { label: "Mes boutiques", shortLabel: "Boutiques" },
      "mer-integrations": { label: "Intégrations", shortLabel: "Intégrations" },
      "mer-reports-adv": { label: "Rapports & Analyses", shortLabel: "Rapports" },
      "mer-reports": { label: "Rapports & Statistiques", shortLabel: "Rapports" },
      "mer-packaging": { label: "Gestion des emballages", shortLabel: "Emballages" },
      "mer-accounting": { label: "Comptabilité & Gains", shortLabel: "Compta" },
      "mer-sub": { label: "Mon abonnement", shortLabel: "Forfait" },
      "cc-home": { label: "Accueil fusionné", shortLabel: "Accueil" },
      "cc-calls": { label: "Appels à traiter", shortLabel: "Appels" },
      "cc-orders": { label: "Commandes à confirmer", shortLabel: "Commandes" },
      "cc-deliveries": { label: "Mes livraisons & tournée", shortLabel: "Livraisons" },
      "cc-gains": { label: "Gains fusionnés & caisse", shortLabel: "Gains" },
      "clo-home": { label: "Accueil", shortLabel: "Accueil" },
      "clo-calls": { label: "Appels à traiter", shortLabel: "Appels" },
      "clo-conf": { label: "Commandes à confirmer", shortLabel: "Commandes" },
      "clo-gains": { label: "Mes gains", shortLabel: "Gains" },
      "cou-home": { label: "Tableau de bord", shortLabel: "Accueil" },
      "cou-route": { label: "Mes livraisons", shortLabel: "Livraisons" },
      "cou-missions": { label: "Missions & tarifs", shortLabel: "Tarifs" },
      "cou-cash": { label: "Mes gains & caisse", shortLabel: "Gains" },
    },
  },
  en: {
    partnerSpace: "Partner Space",
    directionSpace: "Management Space",
    adminSpace: "Admin Space",
    merchantSpace: "Merchant Space",
    mergedSpace: "Courier & Closer Space",
    closerSpace: "Closer Space",
    courierSpace: "Courier Space",
    unlimitedBadge: "Unlimited",
    storesWithMax: (max) => `My stores (max ${max})`,
    items: {
      "dir-home": { label: "Executive View", shortLabel: "Home" },
      "dir-kyc": { label: "KYC Review", shortLabel: "KYC" },
      "dir-payments": { label: "Subscription Payments", shortLabel: "Payments" },
      "dir-warehouse": { label: "Warehouse & Stock", shortLabel: "Warehouse" },
      "dir-dispatch": { label: "Closer Dispatch", shortLabel: "Closers" },
      "dir-verify-orders": { label: "Orders to Verify", shortLabel: "Verify" },
      "dir-dispatch-couriers": { label: "Courier Dispatch & Proofs", shortLabel: "Couriers" },
      "dir-accounting": { label: "Accounting & Rules", shortLabel: "Finance" },
      "dir-cash": { label: "Cash & Reconciliation", shortLabel: "Cash" },
      "dir-team": { label: "Team & Permissions", shortLabel: "Team" },
      "dir-legal": { label: "Legal Documents", shortLabel: "Legal" },
      "dir-zones": { label: "Zones (N'Djamena / Regions)", shortLabel: "Zones" },
      "adm-home": { label: "Dashboard", shortLabel: "Home" },
      "adm-verify-orders": { label: "Orders", shortLabel: "Orders" },
      "adm-dispatch-couriers": { label: "Deliveries", shortLabel: "Couriers" },
      "adm-dispatch": { label: "Closer Dispatch", shortLabel: "Closers" },
      "adm-warehouse": { label: "Warehouse & Stock", shortLabel: "Warehouse" },
      "adm-cash": { label: "Cash & Accounting", shortLabel: "Cash" },
      "adm-payments": { label: "Subscription Payments", shortLabel: "Payments" },
      "adm-kyc": { label: "Users & KYC", shortLabel: "KYC" },
      "adm-zones": { label: "Zones & Settings", shortLabel: "Zones" },
      "mer-home": { label: "Dashboard", shortLabel: "Home" },
      "mer-orders": { label: "My orders", shortLabel: "Orders" },
      "mer-create-order": { label: "Create order", shortLabel: "Create" },
      "mer-stock": { label: "Stock management", shortLabel: "Stock" },
      "mer-confirmations": { label: "Confirmations", shortLabel: "Confirm" },
      "mer-warehouses": { label: "Warehouses & Locations", shortLabel: "Warehouses" },
      "mer-stores": { label: "My stores", shortLabel: "Stores" },
      "mer-integrations": { label: "Integrations", shortLabel: "Sync" },
      "mer-reports-adv": { label: "Reports & Analytics", shortLabel: "Reports" },
      "mer-reports": { label: "Reports & Stats", shortLabel: "Reports" },
      "mer-packaging": { label: "Packaging management", shortLabel: "Packaging" },
      "mer-accounting": { label: "Accounting & Earnings", shortLabel: "Finance" },
      "mer-sub": { label: "My subscription", shortLabel: "Plan" },
      "cc-home": { label: "Merged home", shortLabel: "Home" },
      "cc-calls": { label: "Calls to handle", shortLabel: "Calls" },
      "cc-orders": { label: "Orders to confirm", shortLabel: "Orders" },
      "cc-deliveries": { label: "My deliveries & route", shortLabel: "Deliveries" },
      "cc-gains": { label: "Merged earnings & cash", shortLabel: "Earnings" },
      "clo-home": { label: "Home", shortLabel: "Home" },
      "clo-calls": { label: "Calls to handle", shortLabel: "Calls" },
      "clo-conf": { label: "Orders to confirm", shortLabel: "Orders" },
      "clo-gains": { label: "My earnings", shortLabel: "Earnings" },
      "cou-home": { label: "Dashboard", shortLabel: "Home" },
      "cou-route": { label: "My deliveries", shortLabel: "Deliveries" },
      "cou-missions": { label: "Missions & fees", shortLabel: "Fees" },
      "cou-cash": { label: "Earnings & cash", shortLabel: "Earnings" },
    },
  },
  ar: {
    partnerSpace: "مساحة الشريك",
    directionSpace: "مساحة الإدارة العامة",
    adminSpace: "مساحة المسؤول",
    merchantSpace: "مساحة التاجر",
    mergedSpace: "مساحة المندوب والمؤكِّد",
    closerSpace: "مساحة المؤكِّد",
    courierSpace: "مساحة المندوب",
    unlimitedBadge: "غير محدود",
    storesWithMax: (max) => `متاجري (الحد ${max})`,
    items: {
      "dir-home": { label: "النظرة التنفيذية", shortLabel: "الإدارة" },
      "dir-kyc": { label: "مراجعة الهوية", shortLabel: "الهوية" },
      "dir-payments": { label: "مدفوعات الباقات", shortLabel: "المدفوعات" },
      "dir-warehouse": { label: "المستودع والمخزون", shortLabel: "المستودع" },
      "dir-dispatch": { label: "توزيع المؤكِّدين", shortLabel: "المؤكدون" },
      "dir-verify-orders": { label: "طلبات للمراجعة", shortLabel: "مراجعة" },
      "dir-dispatch-couriers": { label: "توزيع المندوبين والإثباتات", shortLabel: "المندوبون" },
      "dir-accounting": { label: "المحاسبة والقواعد", shortLabel: "المحاسبة" },
      "dir-cash": { label: "الصندوق والتسوية", shortLabel: "الصندوق" },
      "dir-team": { label: "الفريق والصلاحيات", shortLabel: "الفريق" },
      "dir-legal": { label: "الوثائق القانونية", shortLabel: "القانون" },
      "dir-zones": { label: "المناطق (نجامينا / الأقاليم)", shortLabel: "المناطق" },
      "adm-home": { label: "لوحة التحكم", shortLabel: "الرئيسية" },
      "adm-verify-orders": { label: "الطلبات", shortLabel: "الطلبات" },
      "adm-dispatch-couriers": { label: "التوصيلات", shortLabel: "المندوبون" },
      "adm-dispatch": { label: "توزيع المؤكِّدين", shortLabel: "المؤكدون" },
      "adm-warehouse": { label: "المستودع والمخزون", shortLabel: "المستودع" },
      "adm-cash": { label: "الصندوق والمحاسبة", shortLabel: "الصندوق" },
      "adm-payments": { label: "مدفوعات الباقات", shortLabel: "المدفوعات" },
      "adm-kyc": { label: "المستخدمون والهوية", shortLabel: "الهوية" },
      "adm-zones": { label: "المناطق والإعدادات", shortLabel: "المناطق" },
      "mer-home": { label: "لوحة التحكم", shortLabel: "الرئيسية" },
      "mer-orders": { label: "طلباتي", shortLabel: "الطلبات" },
      "mer-create-order": { label: "إنشاء طلب", shortLabel: "إنشاء" },
      "mer-stock": { label: "إدارة المخزون", shortLabel: "المخزون" },
      "mer-confirmations": { label: "التأكيدات", shortLabel: "التأكيد" },
      "mer-warehouses": { label: "المستودعات والمواقع", shortLabel: "المستودعات" },
      "mer-stores": { label: "متاجري", shortLabel: "المتاجر" },
      "mer-integrations": { label: "الربط البرمجي", shortLabel: "الربط" },
      "mer-reports-adv": { label: "التقارير والتحليلات", shortLabel: "التقارير" },
      "mer-reports": { label: "التقارير والإحصائيات", shortLabel: "التقارير" },
      "mer-packaging": { label: "إدارة التغليف", shortLabel: "التغليف" },
      "mer-accounting": { label: "المحاسبة والأرباح", shortLabel: "المحاسبة" },
      "mer-sub": { label: "اشتراكي", shortLabel: "الباقة" },
      "cc-home": { label: "الرئيسية المدمجة", shortLabel: "الرئيسية" },
      "cc-calls": { label: "مكالمات للمعالجة", shortLabel: "المكالمات" },
      "cc-orders": { label: "طلبات للتأكيد", shortLabel: "الطلبات" },
      "cc-deliveries": { label: "توصيلاتي وجولتي", shortLabel: "التوصيل" },
      "cc-gains": { label: "الأرباح والصندوق", shortLabel: "الأرباح" },
      "clo-home": { label: "الرئيسية", shortLabel: "الرئيسية" },
      "clo-calls": { label: "مكالمات للمعالجة", shortLabel: "المكالمات" },
      "clo-conf": { label: "طلبات للتأكيد", shortLabel: "الطلبات" },
      "clo-gains": { label: "أرباحي", shortLabel: "الأرباح" },
      "cou-home": { label: "لوحة التحكم", shortLabel: "الرئيسية" },
      "cou-route": { label: "توصيلاتي", shortLabel: "التوصيل" },
      "cou-missions": { label: "المهام والرسوم", shortLabel: "الرسوم" },
      "cou-cash": { label: "أرباحي والصندوق", shortLabel: "الأرباح" },
    },
  },
};

function loc(lang: AppLanguage, key: string, fallback: string) {
  return NAV_LOCALE_TEXT[lang].items[key] ?? {
    label: fallback,
    shortLabel: fallback,
  };
}

/**
 * Construit uniquement les liens autorisés au rôle connecté, à ses permissions
 * granulaires (pour Administrateur) et à son forfait (pour Commerçant).
 */
export function buildRoleNavigation(
  ctx: WorkspaceContext,
  lang: AppLanguage = "fr"
): {
  spaceTitle: string;
  items: RoleNavItem[];
  mobileItems: RoleNavItem[];
} {
  const { role } = ctx.profile;
  const dict = NAV_LOCALE_TEXT[lang];
  const items: RoleNavItem[] = [];
  let spaceTitle = dict.partnerSpace;

  if (role === "direction") {
    spaceTitle = dict.directionSpace;
    items.push(
      {
        id: "dir-home",
        ...loc(lang, "dir-home", "Vue exécutive"),
        href: "/direction",
        icon: "dashboard",
        inMobileBar: true,
        readyAtCurrentStage: true,
      },
      {
        id: "dir-kyc",
        ...loc(lang, "dir-kyc", "Validation KYC"),
        href: "/admin/kyc",
        icon: "kyc",
        inMobileBar: true,
        readyAtCurrentStage: true,
      },
      {
        id: "dir-payments",
        ...loc(lang, "dir-payments", "Paiements abonnements"),
        href: "/admin/paiements",
        icon: "payments",
        inMobileBar: true,
        readyAtCurrentStage: true,
      },
      {
        id: "dir-warehouse",
        ...loc(lang, "dir-warehouse", "Entrepôt & Stocks"),
        href: "/admin/entrepot",
        icon: "warehouse",
        inMobileBar: true,
        readyAtCurrentStage: true,
      },
      {
        id: "dir-dispatch",
        ...loc(lang, "dir-dispatch", "Dispatch Closers"),
        href: "/admin/dispatch",
        icon: "dispatch",
        inMobileBar: true,
        readyAtCurrentStage: true,
      },
      {
        id: "dir-verify-orders",
        ...loc(lang, "dir-verify-orders", "Commandes à vérifier"),
        href: "/admin/commandes-a-verifier",
        icon: "orders",
        readyAtCurrentStage: true,
      },
      {
        id: "dir-dispatch-couriers",
        ...loc(lang, "dir-dispatch-couriers", "Dispatch Livreurs & Preuves"),
        href: "/admin/dispatch-livreurs",
        icon: "route",
        inMobileBar: true,
        readyAtCurrentStage: true,
      },
      {
        id: "dir-accounting",
        ...loc(lang, "dir-accounting", "Comptabilité & Règles"),
        href: "/direction/comptabilite",
        icon: "accounting",
        inMobileBar: true,
        readyAtCurrentStage: true,
      },
      {
        id: "dir-cash",
        ...loc(lang, "dir-cash", "Caisse & Réconciliation"),
        href: "/admin/caisse",
        icon: "cash",
        readyAtCurrentStage: true,
      },
      {
        id: "dir-team",
        ...loc(lang, "dir-team", "Équipe & Permissions"),
        href: "/direction/equipe",
        icon: "team",
        readyAtCurrentStage: true,
      },
      {
        id: "dir-legal",
        ...loc(lang, "dir-legal", "Documents légaux"),
        href: "/direction/legal",
        icon: "legal",
        readyAtCurrentStage: true,
      },
      {
        id: "dir-zones",
        ...loc(lang, "dir-zones", "Zones"),
        href: "/admin/zones",
        icon: "zones",
        readyAtCurrentStage: true,
      }
    );
  } else if (role === "admin") {
    spaceTitle = dict.adminSpace;
    items.push({
      id: "adm-home",
      ...loc(lang, "adm-home", "Tableau de bord"),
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
        ...loc(lang, "adm-verify-orders", "Commandes"),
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
        ...loc(lang, "adm-dispatch-couriers", "Livraisons"),
        href: "/admin/dispatch-livreurs",
        icon: "route",
        inMobileBar: true,
        readyAtCurrentStage: true,
      });
    }

    if (hasAdminPermission(ctx, "can_dispatch")) {
      items.push({
        id: "adm-dispatch",
        ...loc(lang, "adm-dispatch", "Dispatch Closers"),
        href: "/admin/dispatch",
        icon: "dispatch",
        readyAtCurrentStage: true,
      });
    }

    if (hasAdminPermission(ctx, "can_manage_warehouse")) {
      items.push({
        id: "adm-warehouse",
        ...loc(lang, "adm-warehouse", "Entrepôt & Stocks"),
        href: "/admin/entrepot",
        icon: "warehouse",
        inMobileBar: true,
        readyAtCurrentStage: true,
      });
    }

    if (hasAdminPermission(ctx, "can_reconcile_cash")) {
      items.push({
        id: "adm-cash",
        ...loc(lang, "adm-cash", "Caisse & Comptabilité"),
        href: "/admin/caisse",
        icon: "cash",
        inMobileBar: true,
        readyAtCurrentStage: true,
      });
    }

    if (hasAdminPermission(ctx, "can_verify_local_payments")) {
      items.push({
        id: "adm-payments",
        ...loc(lang, "adm-payments", "Paiements abonnements"),
        href: "/admin/paiements",
        icon: "payments",
        readyAtCurrentStage: true,
      });
    }

    if (hasAdminPermission(ctx, "can_review_kyc")) {
      items.push({
        id: "adm-kyc",
        ...loc(lang, "adm-kyc", "Utilisateurs & KYC"),
        href: "/admin/kyc",
        icon: "team",
        inMobileBar: true,
        readyAtCurrentStage: true,
      });
    }

    if (hasAdminPermission(ctx, "can_manage_zones")) {
      items.push({
        id: "adm-zones",
        ...loc(lang, "adm-zones", "Zones & Paramètres"),
        href: "/admin/zones",
        icon: "zones",
        readyAtCurrentStage: true,
      });
    }
  } else if (isMerchantRole(role)) {
    spaceTitle = ctx.plan
      ? `${dict.merchantSpace} (${ctx.plan.name})`
      : dict.merchantSpace;
    const allowsInventory = Boolean(ctx.plan?.allows_inventory);
    const allowsIntegrations = Boolean(ctx.plan?.allows_integrations);
    const allowsMultiWarehouse = Boolean(
      ctx.plan?.allows_multi_warehouse || ctx.plan?.allows_packaging
    );

    items.push(
      {
        id: "mer-home",
        ...loc(lang, "mer-home", "Tableau de bord"),
        href: "/commercant",
        icon: "dashboard",
        inMobileBar: true,
        readyAtCurrentStage: true,
      },
      {
        id: "mer-orders",
        ...loc(lang, "mer-orders", "Mes commandes"),
        href: "/commercant/commandes",
        icon: "orders",
        inMobileBar: true,
        readyAtCurrentStage: true,
      },
      {
        id: "mer-create-order",
        ...loc(lang, "mer-create-order", "Créer une commande"),
        href: "/commercant/commandes?nouvelle=1",
        icon: "create_order",
        readyAtCurrentStage: true,
      }
    );

    if (allowsInventory) {
      items.push({
        id: "mer-stock",
        ...loc(lang, "mer-stock", "Gestion des stocks"),
        href: "/commercant/produits",
        icon: "stock",
        readyAtCurrentStage: true,
      });
    } else {
      items.push({
        id: "mer-confirmations",
        ...loc(lang, "mer-confirmations", "Confirmations"),
        href: "/commercant/commandes?filtre=confirmation",
        icon: "calls",
        readyAtCurrentStage: true,
      });
    }

    if (allowsMultiWarehouse) {
      items.push({
        id: "mer-warehouses",
        ...loc(lang, "mer-warehouses", "Entrepôts & Emplacements"),
        href: "/commercant#entrepots",
        icon: "warehouse",
        readyAtCurrentStage: true,
      });
    }

    const storesItem = loc(lang, "mer-stores", "Mes boutiques");
    items.push({
      id: "mer-stores",
      label: ctx.plan?.max_stores
        ? dict.storesWithMax(ctx.plan.max_stores)
        : storesItem.label,
      shortLabel: storesItem.shortLabel,
      href: "/commercant/boutiques",
      icon: "stores",
      readyAtCurrentStage: true,
      badgeText: ctx.plan?.max_stores === null ? dict.unlimitedBadge : undefined,
    });

    if (allowsIntegrations) {
      items.push({
        id: "mer-integrations",
        ...loc(lang, "mer-integrations", "Intégrations"),
        href: "/commercant/integrations",
        icon: "integrations",
        readyAtCurrentStage: true,
        badgeText: "Shopify / YouCan",
      });
    }

    items.push({
      id: "mer-reports",
      ...(allowsMultiWarehouse
        ? loc(lang, "mer-reports-adv", "Rapports & Analyses")
        : loc(lang, "mer-reports", "Rapports & Statistiques")),
      href: "/commercant#rapports",
      icon: "reports",
      inMobileBar: true,
      readyAtCurrentStage: true,
    });

    if (allowsMultiWarehouse) {
      items.push(
        {
          id: "mer-packaging",
          ...loc(lang, "mer-packaging", "Gestion des emballages"),
          href: "/commercant#entrepots",
          icon: "confirmations",
          readyAtCurrentStage: true,
        },
        {
          id: "mer-accounting",
          ...loc(lang, "mer-accounting", "Comptabilité & Gains"),
          href: "/commercant#performance",
          icon: "accounting",
          readyAtCurrentStage: true,
        }
      );
    }

    items.push({
      id: "mer-sub",
      ...loc(lang, "mer-sub", "Mon abonnement"),
      href: "/abonnement/paiement",
      icon: "subscription",
      inMobileBar: true,
      readyAtCurrentStage: true,
    });
  } else if (isMergedCourierCloser(ctx.profile)) {
    spaceTitle = dict.mergedSpace;
    items.push(
      {
        id: "mer-home",
        ...loc(lang, "cc-home", "Accueil fusionné"),
        href: "/closer",
        icon: "dashboard",
        inMobileBar: true,
        readyAtCurrentStage: true,
      },
      {
        id: "mer-calls",
        ...loc(lang, "cc-calls", "Appels à traiter"),
        href: "/closer/appels",
        icon: "calls",
        inMobileBar: true,
        readyAtCurrentStage: true,
      },
      {
        id: "mer-orders",
        ...loc(lang, "cc-orders", "Commandes à confirmer"),
        href: "/closer/commandes",
        icon: "confirmations",
        inMobileBar: true,
        readyAtCurrentStage: true,
      },
      {
        id: "mer-deliveries",
        ...loc(lang, "cc-deliveries", "Mes livraisons & tournée"),
        href: "/livreur",
        icon: "route",
        inMobileBar: true,
        readyAtCurrentStage: true,
      },
      {
        id: "mer-gains",
        ...loc(lang, "cc-gains", "Gains fusionnés & caisse"),
        href: "/closer/gains",
        icon: "wallet",
        inMobileBar: true,
        readyAtCurrentStage: true,
      }
    );
  } else if (hasCloserCapability(ctx.profile)) {
    spaceTitle = dict.closerSpace;
    items.push(
      {
        id: "clo-home",
        ...loc(lang, "clo-home", "Accueil"),
        href: "/closer",
        icon: "dashboard",
        inMobileBar: true,
        readyAtCurrentStage: true,
      },
      {
        id: "clo-calls",
        ...loc(lang, "clo-calls", "Appels à traiter"),
        href: "/closer/appels",
        icon: "calls",
        inMobileBar: true,
        readyAtCurrentStage: true,
      },
      {
        id: "clo-conf",
        ...loc(lang, "clo-conf", "Commandes à confirmer"),
        href: "/closer/commandes",
        icon: "confirmations",
        inMobileBar: true,
        readyAtCurrentStage: true,
      },
      {
        id: "clo-gains",
        ...loc(lang, "clo-gains", "Mes gains"),
        href: "/closer/gains",
        icon: "wallet",
        inMobileBar: true,
        readyAtCurrentStage: true,
      }
    );
  } else if (hasCourierCapability(ctx.profile)) {
    spaceTitle = dict.courierSpace;
    items.push(
      {
        id: "cou-home",
        ...loc(lang, "cou-home", "Tableau de bord"),
        href: "/livreur",
        icon: "dashboard",
        inMobileBar: true,
        readyAtCurrentStage: true,
      },
      {
        id: "cou-route",
        ...loc(lang, "cou-route", "Mes livraisons"),
        href: "/livreur#tournee",
        icon: "route",
        inMobileBar: true,
        readyAtCurrentStage: true,
      },
      {
        id: "cou-missions",
        ...loc(lang, "cou-missions", "Missions & tarifs"),
        href: "/livreur#missions",
        icon: "orders",
        inMobileBar: true,
        readyAtCurrentStage: true,
      },
      {
        id: "cou-cash",
        ...loc(lang, "cou-cash", "Mes gains & caisse"),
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
