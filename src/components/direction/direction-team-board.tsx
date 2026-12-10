"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  ShieldCheck,
  Users,
} from "lucide-react";
import { updateAdminPermissionsAction } from "@/actions/team";
import { ADMIN_PERMISSIONS, type AdminPermissionKey } from "@/lib/auth/roles";
import { formatNdjamenaDate } from "@/lib/formatters";
import type { Database } from "@/types/database.types";

type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];
type AdminPermissionsRow =
  Database["public"]["Tables"]["admin_permissions"]["Row"];

interface DirectionTeamBoardProps {
  directionAccounts: ProfileRow[];
  adminAccounts: ProfileRow[];
  permissionsList: AdminPermissionsRow[];
  serviceRoleConfigured: boolean;
}

const PERMISSION_LABELS: Record<
  AdminPermissionKey,
  { label: string; description: string }
> = {
  can_review_kyc: {
    label: "Validation KYC",
    description: "Examiner les dossiers et pièces d'identité partenaires.",
  },
  can_manage_warehouse: {
    label: "Entrepôt & stocks",
    description: "Réceptionner le stock, préparer et gérer les retours/incidents.",
  },
  can_manage_zones: {
    label: "Zones géographiques",
    description: "Créer, activer et désactiver les zones de livraison.",
  },
  can_dispatch: {
    label: "Dispatch Closers & Livreurs",
    description: "Affecter manuellement les commandes aux Closers et Livreurs.",
  },
  can_approve_courier_fees: {
    label: "Tarifs livreurs",
    description: "Approuver ou refuser les tarifs proposés par les Livreurs.",
  },
  can_verify_local_payments: {
    label: "Paiements locaux",
    description: "Vérifier les justificatifs d'abonnements commerciaux.",
  },
  can_reconcile_cash: {
    label: "Caisse & réconciliation",
    description: "Enregistrer les remises d'espèces des Livreurs.",
  },
  can_view_delivery_proofs: {
    label: "Preuves photo privées",
    description: "Consulter les preuves photographiques déposées par les Livreurs.",
  },
};

type PermFlags = Record<AdminPermissionKey, boolean>;

function extractFlags(row?: AdminPermissionsRow): PermFlags {
  return {
    can_review_kyc: Boolean(row?.can_review_kyc),
    can_manage_warehouse: Boolean(row?.can_manage_warehouse),
    can_manage_zones: Boolean(row?.can_manage_zones),
    can_dispatch: Boolean(row?.can_dispatch),
    can_approve_courier_fees: Boolean(row?.can_approve_courier_fees),
    can_verify_local_payments: Boolean(row?.can_verify_local_payments),
    can_reconcile_cash: Boolean(row?.can_reconcile_cash),
    can_view_delivery_proofs: Boolean(row?.can_view_delivery_proofs),
  };
}

export function DirectionTeamBoard({
  directionAccounts,
  adminAccounts,
  permissionsList,
  serviceRoleConfigured,
}: DirectionTeamBoardProps) {
  const router = useRouter();
  const initialMap = new Map(permissionsList.map((p) => [p.admin_id, p]));
  const [draftPerms, setDraftPerms] = useState<Record<string, PermFlags>>(() => {
    const out: Record<string, PermFlags> = {};
    for (const adm of adminAccounts) {
      out[adm.id] = extractFlags(initialMap.get(adm.id));
    }
    return out;
  });
  const [busyAdminId, setBusyAdminId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const toggleFlag = (adminId: string, key: AdminPermissionKey) => {
    setDraftPerms((prev) => {
      const current = prev[adminId] ?? extractFlags(undefined);
      return {
        ...prev,
        [adminId]: {
          ...current,
          [key]: !current[key],
        },
      };
    });
  };

  const handleSavePermissions = async (admin: ProfileRow) => {
    setFeedback(null);
    setBusyAdminId(admin.id);
    try {
      const flags = draftPerms[admin.id] ?? extractFlags(undefined);
      const res = await updateAdminPermissionsAction({
        adminId: admin.id,
        ...flags,
      });

      if (!res.ok) {
        setFeedback({
          type: "error",
          message:
            res.error ?? "Impossible de mettre à jour ces permissions.",
        });
        return;
      }

      setFeedback({
        type: "success",
        message: `Permissions enregistrées et journalisées pour ${admin.full_name}.`,
      });
      router.refresh();
    } finally {
      setBusyAdminId(null);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-brand-forest p-6 text-white shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-wide text-emerald-200">
          Direction uniquement • Gouvernance interne
        </p>
        <h1 className="mt-1 text-2xl font-bold">
          Équipe interne & Permissions Administrateur
        </h1>
        <p className="mt-1.5 text-sm text-emerald-100">
          Consultez les comptes internes existants et attribuez les 8
          permissions granulaires des Administrateurs. Aucun profil partenaire
          public ne peut être promu ou transformé en compte interne.
        </p>
      </section>

      {/* Dépendance serveur pour création de nouveaux comptes internes */}
      <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-xs text-slate-700 shadow-sm">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-brand-forest" />
        <div className="space-y-1">
          <p className="font-bold text-slate-900">
            Création de nouveaux comptes internes réservée au provisionnement
            serveur
          </p>
          <p>
            Aucun formulaire navigateur ne crée de compte <code>direction</code>{" "}
            ou <code>admin</code> ni ne demande de clé secrète. La création d’un
            nouvel utilisateur interne requiert le script/administration serveur
            Supabase avec <code>SUPABASE_SERVICE_ROLE_KEY</code> (état de la
            variable serveur sur cet environnement :{" "}
            <strong>
              {serviceRoleConfigured ? "configurée" : "absente / non configurée"}
            </strong>
            ).
          </p>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`flex items-start gap-2.5 rounded-2xl border p-4 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-brand-emerald-soft/40 text-brand-forest"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
          ) : (
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Comptes Direction (lecture seule) */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <ShieldCheck className="h-4 w-4 text-brand-forest" />
          Comptes Direction ({directionAccounts.length})
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {directionAccounts.map((dir) => (
            <div
              key={dir.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 text-xs shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-bold text-slate-900">{dir.full_name}</p>
                <span className="rounded-full bg-brand-emerald-soft px-2.5 py-0.5 font-semibold text-brand-forest">
                  Direction ({dir.account_status})
                </span>
              </div>
              <p className="mt-1 text-slate-600">
                {dir.email} • {dir.phone}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Comptes Administrateur internes & permissions */}
      <section className="space-y-4">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <Users className="h-4 w-4 text-brand-forest" />
          Comptes Administrateur internes ({adminAccounts.length})
        </h2>

        {adminAccounts.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
            Aucun compte Administrateur interne n’est encore créé dans{" "}
            <code>profiles</code>. Provisionnez d’abord le compte côté serveur
            avant de lui attribuer des permissions ici.
          </div>
        ) : (
          adminAccounts.map((adm) => {
            const flags = draftPerms[adm.id] ?? extractFlags(undefined);
            const permRow = initialMap.get(adm.id);
            const isBusy = busyAdminId === adm.id;

            return (
              <div
                key={adm.id}
                className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-bold text-slate-900">
                        {adm.full_name}
                      </h3>
                      <span className="rounded-full bg-brand-surface px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                        admin • {adm.account_status}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {adm.email} • {adm.phone}
                    </p>
                    {permRow?.updated_at && (
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        Dernière mise à jour des permissions :{" "}
                        {formatNdjamenaDate(permRow.updated_at)}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleSavePermissions(adm)}
                    className="rounded-xl bg-brand-forest px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-900 disabled:opacity-50"
                  >
                    {isBusy ? "Enregistrement..." : "Enregistrer les permissions"}
                  </button>
                </div>

                <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  {ADMIN_PERMISSIONS.map((key) => {
                    const meta = PERMISSION_LABELS[key];
                    const checked = flags[key];
                    return (
                      <label
                        key={key}
                        className={`flex cursor-pointer items-start gap-2.5 rounded-2xl border p-3 text-xs transition ${
                          checked
                            ? "border-brand-emerald bg-brand-emerald-soft/25"
                            : "border-slate-200 bg-brand-surface"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={isBusy}
                          onChange={() => toggleFlag(adm.id, key)}
                          className="mt-0.5 h-4 w-4 accent-brand-forest"
                        />
                        <span>
                          <span className="block font-semibold text-slate-900">
                            {meta.label}
                          </span>
                          <span className="mt-0.5 block text-[11px] text-slate-600">
                            {meta.description}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}
