"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Lock,
  ShieldAlert,
  Wallet,
} from "lucide-react";
import { reconcileCourierCashAction } from "@/actions/cash-reconciliation";
import { formatFcfa, formatNdjamenaDate } from "@/lib/formatters";
import type {
  Database,
  PayoutStatus,
  ReconciliationStatus,
} from "@/types/database.types";

type AccountingRuleRow =
  Database["public"]["Tables"]["accounting_rules"]["Row"];
type DeliveryRow = Database["public"]["Tables"]["deliveries"]["Row"];
type ReconciliationRow =
  Database["public"]["Tables"]["cash_reconciliations"]["Row"];
type DisputeRow = Database["public"]["Tables"]["disputes"]["Row"];
type PayoutRow = Database["public"]["Tables"]["payouts"]["Row"];
type OrderSummary = Pick<
  Database["public"]["Tables"]["orders"]["Row"],
  "id" | "tracking_code" | "status" | "customer_name"
>;
export type CourierCashProfile = Pick<
  Database["public"]["Tables"]["profiles"]["Row"],
  "id" | "full_name" | "phone" | "city" | "district"
>;

interface CashReconciliationBoardProps {
  isDirection: boolean;
  activeRule: AccountingRuleRow | null;
  couriers: CourierCashProfile[];
  unreconciledCashDeliveries: DeliveryRow[];
  orders: OrderSummary[];
  reconciliations: ReconciliationRow[];
  disputes: DisputeRow[];
  payouts: PayoutRow[];
}

const RECONCILIATION_BADGE: Record<
  ReconciliationStatus,
  { label: string; classes: string }
> = {
  matched: {
    label: "Conforme",
    classes: "bg-brand-emerald-soft text-brand-forest",
  },
  variance_open: {
    label: "Écart ouvert",
    classes: "bg-red-100 text-red-800",
  },
  resolved: {
    label: "Résolu",
    classes: "bg-slate-100 text-slate-700",
  },
};

const PAYOUT_STATUS_LABEL: Record<PayoutStatus, string> = {
  requested: "Demandé",
  approved: "Approuvé (en attente paiement)",
  paid: "Payé (confirmé Direction)",
  rejected: "Rejeté",
};

export function CashReconciliationBoard({
  isDirection,
  activeRule,
  couriers,
  unreconciledCashDeliveries,
  orders,
  reconciliations,
  disputes,
  payouts,
}: CashReconciliationBoardProps) {
  const router = useRouter();
  const [tab, setTab] = useState<"reconcile" | "history" | "payouts">(
    "reconcile"
  );
  // Champs strictement vides : aucune valeur préremplie ou inventée
  const [declaredByCourier, setDeclaredByCourier] = useState<
    Record<string, string>
  >({});
  const [receivedByCourier, setReceivedByCourier] = useState<
    Record<string, string>
  >({});
  const [notesByCourier, setNotesByCourier] = useState<Record<string, string>>(
    {}
  );
  const [busyCourierId, setBusyCourierId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const orderMap = new Map(orders.map((o) => [o.id, o]));
  const courierMap = new Map(couriers.map((c) => [c.id, c]));

  const missingSettings: string[] = [];
  if (!activeRule) {
    missingSettings.push(
      "Aucune règle comptable active (accounting_rules) n'est publiée par la Direction."
    );
  } else if (activeRule.max_courier_cash_holding_xaf === null) {
    missingSettings.push(
      "Le plafond d'espèces Livreur (max_courier_cash_holding_xaf) n'est pas configuré dans la règle active."
    );
  }

  const canExecuteReconciliation = missingSettings.length === 0;

  const handleReconcile = async (courierId: string) => {
    setFeedback(null);
    if (!canExecuteReconciliation) {
      setFeedback({
        type: "error",
        message: missingSettings.join(" "),
      });
      return;
    }

    const rawDeclared = declaredByCourier[courierId]?.trim() ?? "";
    const rawReceived = receivedByCourier[courierId]?.trim() ?? "";
    const declared = Number(rawDeclared);
    const received = Number(rawReceived);

    if (
      rawDeclared === "" ||
      rawReceived === "" ||
      !Number.isInteger(declared) ||
      declared < 0 ||
      !Number.isInteger(received) ||
      received < 0
    ) {
      setFeedback({
        type: "error",
        message:
          "Saisissez explicitement les montants entiers (FCFA) déclarés et reçus.",
      });
      return;
    }

    setBusyCourierId(courierId);
    try {
      const res = await reconcileCourierCashAction({
        courierId,
        declaredCashXaf: declared,
        receivedCashXaf: received,
        notes: notesByCourier[courierId],
      });

      if (!res.ok) {
        setFeedback({
          type: "error",
          message:
            res.error ?? "Impossible d'enregistrer la réconciliation.",
        });
        return;
      }

      const variance = res.varianceXaf ?? 0;
      setFeedback({
        type: "success",
        message:
          variance === 0
            ? `Réconciliation conforme enregistrée (${formatFcfa(res.receivedCashXaf ?? 0)} déposés au grand livre).`
            : `Réconciliation enregistrée avec un écart de ${formatFcfa(variance)} : un litige traçable a été ouvert pour la Direction.`,
      });

      setDeclaredByCourier((prev) => ({ ...prev, [courierId]: "" }));
      setReceivedByCourier((prev) => ({ ...prev, [courierId]: "" }));
      setNotesByCourier((prev) => ({ ...prev, [courierId]: "" }));
      router.refresh();
    } finally {
      setBusyCourierId(null);
    }
  };

  const totalUnreconciled = unreconciledCashDeliveries.reduce(
    (s, d) => s + d.cash_collected_xaf,
    0
  );

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-brand-forest p-6 text-white shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-200">
              Caisse & Réconciliation • Contrôle des espèces
            </p>
            <h1 className="mt-1 text-2xl font-bold">
              Réconciliation des espèces Livreurs
            </h1>
            <p className="mt-1.5 text-sm text-emerald-100">
              Comparez les espèces COD attendues sur livraisons effectuées avec
              les montants déclarés et physiquement reçus. Toute réconciliation
              est immuable et journalisée dans le grand livre.
            </p>
          </div>
          <div className="rounded-2xl bg-white/10 px-4 py-3 text-right">
            <p className="text-xs text-emerald-100">Espèces non réconciliées</p>
            <p className="text-xl font-extrabold">
              {formatFcfa(totalUnreconciled)}
            </p>
          </div>
        </div>
      </section>

      {missingSettings.length > 0 && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-brand-orange" />
          <div className="space-y-1 text-xs">
            <p className="text-sm font-bold">
              Réconciliation financière bloquée — réglage Direction manquant
            </p>
            <ul className="list-disc pl-4">
              {missingSettings.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
            <p>
              {isDirection
                ? "Publiez ou complétez la règle dans Comptabilité & Règles (/direction/comptabilite) avant d'exécuter une réconciliation."
                : "Demandez à la Direction de publier une règle comptable incluant max_courier_cash_holding_xaf."}
            </p>
          </div>
        </div>
      )}

      {/* Onglets */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab("reconcile")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            tab === "reconcile"
              ? "bg-brand-forest text-white"
              : "border border-slate-200 bg-white text-slate-700"
          }`}
        >
          <Wallet className="h-3.5 w-3.5" />
          Espèces à réconcilier ({unreconciledCashDeliveries.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("history")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            tab === "history"
              ? "bg-brand-forest text-white"
              : "border border-slate-200 bg-white text-slate-700"
          }`}
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          Historique & litiges ({reconciliations.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("payouts")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            tab === "payouts"
              ? "bg-brand-forest text-white"
              : "border border-slate-200 bg-white text-slate-700"
          }`}
        >
          <Banknote className="h-3.5 w-3.5" />
          Suivi reversements (lecture seule • {payouts.length})
        </button>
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

      {/* TAB 1 : RÉCONCILIATION PAR LIVREUR */}
      {tab === "reconcile" && (
        <div className="space-y-4">
          {couriers.length === 0 ? (
            <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
              Aucun Livreur approuvé trouvé.
            </div>
          ) : (
            couriers
              .map((courier) => {
                const courierDeliveries = unreconciledCashDeliveries.filter(
                  (d) => d.courier_id === courier.id
                );
                const expectedCash = courierDeliveries.reduce(
                  (s, d) => s + d.cash_collected_xaf,
                  0
                );
                return { courier, courierDeliveries, expectedCash };
              })
              .filter((entry) => entry.courierDeliveries.length > 0)
              .map(({ courier, courierDeliveries, expectedCash }) => {
                const cap = activeRule?.max_courier_cash_holding_xaf ?? null;
                const exceedsCap = cap !== null && expectedCash > cap;
                const rawRec = receivedByCourier[courier.id]?.trim() ?? "";
                const liveVariance =
                  rawRec !== "" && Number.isInteger(Number(rawRec))
                    ? Number(rawRec) - expectedCash
                    : null;
                const isBusy = busyCourierId === courier.id;

                return (
                  <div
                    key={courier.id}
                    className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h2 className="text-lg font-bold text-slate-900">
                          {courier.full_name} ({courier.phone})
                        </h2>
                        <p className="text-xs text-slate-600">
                          {courierDeliveries.length} livraison(s) espèces non
                          réconciliée(s)
                          {cap !== null
                            ? ` • Plafond Direction : ${formatFcfa(cap)}`
                            : ""}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-slate-500">
                          Attendu en caisse
                        </p>
                        <p className="text-xl font-extrabold text-brand-forest">
                          {formatFcfa(expectedCash)}
                        </p>
                        {exceedsCap && (
                          <span className="mt-1 inline-block rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-semibold text-red-800">
                            Dépassement plafond espèces — nouvelles missions suspendues
                          </span>
                        )}
                      </div>
                    </div>

                    <ul className="mt-3 space-y-1 rounded-2xl bg-brand-surface p-3 text-xs text-slate-700">
                      {courierDeliveries.map((d) => {
                        const ord = orderMap.get(d.order_id);
                        return (
                          <li
                            key={d.id}
                            className="flex flex-wrap justify-between gap-2"
                          >
                            <span>
                              •{" "}
                              <strong className="font-mono">
                                {ord?.tracking_code ?? d.order_id}
                              </strong>{" "}
                              ({ord?.customer_name ?? "Client"}) — livrée le{" "}
                              {d.delivered_at
                                ? formatNdjamenaDate(d.delivered_at)
                                : "Date non renseignée"}
                            </span>
                            <span className="font-semibold">
                              {formatFcfa(d.cash_collected_xaf)}
                            </span>
                          </li>
                        );
                      })}
                    </ul>

                    <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Montant déclaré par le Livreur (FCFA)
                        </label>
                        <input
                          type="number"
                          min={0}
                          disabled={!canExecuteReconciliation || isBusy}
                          placeholder="Saisir le montant déclaré"
                          value={declaredByCourier[courier.id] ?? ""}
                          onChange={(e) =>
                            setDeclaredByCourier((prev) => ({
                              ...prev,
                              [courier.id]: e.target.value,
                            }))
                          }
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-100"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Montant physiquement reçu (FCFA)
                        </label>
                        <input
                          type="number"
                          min={0}
                          disabled={!canExecuteReconciliation || isBusy}
                          placeholder="Saisir le montant reçu"
                          value={receivedByCourier[courier.id] ?? ""}
                          onChange={(e) =>
                            setReceivedByCourier((prev) => ({
                              ...prev,
                              [courier.id]: e.target.value,
                            }))
                          }
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-100"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Observation / bordereau (optionnel)
                        </label>
                        <input
                          type="text"
                          disabled={!canExecuteReconciliation || isBusy}
                          placeholder="Observation de caisse..."
                          value={notesByCourier[courier.id] ?? ""}
                          onChange={(e) =>
                            setNotesByCourier((prev) => ({
                              ...prev,
                              [courier.id]: e.target.value,
                            }))
                          }
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-100"
                        />
                      </div>
                    </div>

                    {liveVariance !== null && (
                      <p
                        className={`mt-2 text-xs font-semibold ${
                          liveVariance === 0
                            ? "text-brand-forest"
                            : "text-red-700"
                        }`}
                      >
                        Écart calculé (Reçu - Attendu) :{" "}
                        {formatFcfa(liveVariance)}
                        {liveVariance !== 0
                          ? " — un litige traçable sera automatiquement ouvert."
                          : " — caisse conforme."}
                      </p>
                    )}

                    <div className="mt-3">
                      <button
                        type="button"
                        disabled={!canExecuteReconciliation || isBusy}
                        onClick={() => handleReconcile(courier.id)}
                        className="inline-flex items-center gap-2 rounded-xl bg-brand-forest px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {!canExecuteReconciliation && (
                          <Lock className="h-3.5 w-3.5" />
                        )}
                        {isBusy
                          ? "Enregistrement..."
                          : "Valider la réconciliation & écrire au grand livre"}
                      </button>
                    </div>
                  </div>
                );
              })
          )}

          {unreconciledCashDeliveries.length === 0 && (
            <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
              Toutes les livraisons encaissées en espèces ont déjà été
              réconciliées.
            </div>
          )}
        </div>
      )}

      {/* TAB 2 : HISTORIQUE DES RÉCONCILIATIONS & LITIGES */}
      {tab === "history" && (
        <div className="space-y-6">
          <div className="space-y-3">
            <h2 className="text-base font-bold text-slate-900">
              Réconciliations enregistrées ({reconciliations.length})
            </h2>
            {reconciliations.length === 0 ? (
              <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600 shadow-sm">
                Aucune réconciliation enregistrée pour le moment.
              </div>
            ) : (
              reconciliations.map((rec) => {
                const courier = courierMap.get(rec.courier_id);
                const badge = RECONCILIATION_BADGE[rec.status];
                return (
                  <div
                    key={rec.id}
                    className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900">
                            {courier
                              ? `${courier.full_name} (${courier.phone})`
                              : rec.courier_id}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.classes}`}
                          >
                            {badge.label}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                          Vérifiée le {formatNdjamenaDate(rec.created_at)}
                        </p>
                        {rec.notes && (
                          <p className="mt-1 text-xs text-slate-700">
                            Note : {rec.notes}
                          </p>
                        )}
                      </div>

                      <div className="text-right text-xs">
                        <p>Attendu : {formatFcfa(rec.expected_cash_xaf)}</p>
                        <p>Déclaré : {formatFcfa(rec.declared_cash_xaf)}</p>
                        <p className="font-bold text-brand-forest">
                          Reçu : {formatFcfa(rec.received_cash_xaf)}
                        </p>
                        <p
                          className={`font-bold ${
                            rec.variance_xaf === 0
                              ? "text-brand-forest"
                              : "text-red-700"
                          }`}
                        >
                          Écart : {formatFcfa(rec.variance_xaf ?? 0)}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="space-y-3">
            <h2 className="text-base font-bold text-slate-900">
              Litiges de caisse associés ({disputes.length})
            </h2>
            {disputes.length === 0 ? (
              <p className="text-xs text-slate-600">
                Aucun litige de caisse ouvert.
              </p>
            ) : (
              disputes.map((d) => (
                <div
                  key={d.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 text-xs shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">
                      {d.dispute_type} • Statut : {d.status}
                    </span>
                    <span className="font-extrabold text-red-700">
                      {formatFcfa(d.disputed_amount_xaf)}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-500">
                    La résolution finale des litiges est réservée à la Direction
                    (/direction/comptabilite).
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3 : SUIVI REVERSEMENTS EN LECTURE SEULE */}
      {tab === "payouts" && (
        <div className="space-y-3">
          <div className="rounded-2xl border border-slate-200 bg-brand-surface p-4 text-xs text-slate-700">
            Consultation uniquement : l’approbation, la confirmation finale de
            paiement et les contre-écritures de reversements sont réservées
            strictement à la Direction (<code>/direction/comptabilite</code>).
          </div>
          {payouts.length === 0 ? (
            <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600 shadow-sm">
              Aucun reversement enregistré.
            </div>
          ) : (
            payouts.map((p) => {
              const courier = courierMap.get(p.beneficiary_id);
              const isTrulyPaid =
                p.status === "paid" &&
                Boolean(p.paid_at) &&
                Boolean(p.ledger_transaction_id) &&
                Boolean(p.external_reference);
              return (
                <div
                  key={p.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 text-xs shadow-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-slate-900">
                        {courier?.full_name ?? p.beneficiary_id}
                      </p>
                      <p className="text-slate-600">
                        {p.payment_method} •{" "}
                        {isTrulyPaid && p.paid_at
                          ? `Payé le ${formatNdjamenaDate(p.paid_at)} (réf. ${p.external_reference})`
                          : PAYOUT_STATUS_LABEL[p.status]}
                      </p>
                    </div>
                    <p className="text-sm font-extrabold text-slate-900">
                      {formatFcfa(p.amount_xaf)}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
