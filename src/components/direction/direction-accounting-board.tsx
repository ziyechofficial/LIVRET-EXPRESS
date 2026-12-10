"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeftRight,
  Banknote,
  BookOpen,
  CheckCircle2,
  Eye,
  Lock,
  PlusCircle,
  Scale,
  ShieldCheck,
  Upload,
  XCircle,
} from "lucide-react";
import {
  accrueCourierFeesAction,
  createDirectionCourierPayoutAction,
  decideCourierPayoutAction,
  getPayoutReceiptSignedUrlAction,
  publishAccountingRuleAction,
  resolveCashDisputeAction,
  reverseLedgerTransactionAction,
} from "@/actions/accounting";
import { formatFcfa, formatNdjamenaDate } from "@/lib/formatters";
import { uploadPrivatePayoutReceipt } from "@/lib/payments/upload-payout-receipt";
import type {
  Database,
  DisputeStatus,
  PaymentProvider,
  PayoutStatus,
} from "@/types/database.types";

type AccountingRuleRow =
  Database["public"]["Tables"]["accounting_rules"]["Row"];
type LedgerBalanceRow =
  Database["public"]["Views"]["v_ledger_account_balances"]["Row"];
type LedgerTransactionRow =
  Database["public"]["Tables"]["ledger_transactions"]["Row"];
type LedgerLineRow = Database["public"]["Tables"]["ledger_lines"]["Row"];
type PayoutRow = Database["public"]["Tables"]["payouts"]["Row"];
type DisputeRow = Database["public"]["Tables"]["disputes"]["Row"];
type DeliveryRow = Database["public"]["Tables"]["deliveries"]["Row"];
type OrderSummary = Pick<
  Database["public"]["Tables"]["orders"]["Row"],
  "id" | "status" | "tracking_code"
>;
export type CourierSummary = Pick<
  Database["public"]["Tables"]["profiles"]["Row"],
  "id" | "full_name" | "phone"
>;

interface DirectionAccountingBoardProps {
  rules: AccountingRuleRow[];
  activeRule: AccountingRuleRow | null;
  balances: LedgerBalanceRow[];
  transactions: LedgerTransactionRow[];
  lines: LedgerLineRow[];
  payouts: PayoutRow[];
  disputes: DisputeRow[];
  couriers: CourierSummary[];
  deliveries: DeliveryRow[];
  orders: OrderSummary[];
}

const PAYOUT_METHOD_LABELS: Record<PaymentProvider, string> = {
  airtel_money: "Airtel Money",
  moov_money: "Moov Money",
  bank_transfer: "Virement bancaire",
  cash_agency: "Paiement en agence / espèces",
  stripe: "Stripe",
};

const PAYOUT_STATUS_META: Record<
  PayoutStatus,
  { label: string; classes: string }
> = {
  requested: {
    label: "Demandé",
    classes: "bg-slate-100 text-slate-800",
  },
  approved: {
    label: "Approuvé (non payé)",
    classes: "bg-brand-orange-soft text-amber-900",
  },
  paid: {
    label: "Payé (confirmé)",
    classes: "bg-brand-emerald-soft text-brand-forest",
  },
  rejected: {
    label: "Rejeté",
    classes: "bg-red-100 text-red-800",
  },
};

const DISPUTE_STATUS_META: Record<
  DisputeStatus,
  { label: string; classes: string }
> = {
  open: { label: "Ouvert", classes: "bg-red-100 text-red-800" },
  under_review: {
    label: "En examen",
    classes: "bg-brand-orange-soft text-amber-900",
  },
  resolved: {
    label: "Résolu",
    classes: "bg-brand-emerald-soft text-brand-forest",
  },
};

export function DirectionAccountingBoard({
  rules,
  activeRule,
  balances,
  transactions,
  lines,
  payouts,
  disputes,
  couriers,
  deliveries,
  orders,
}: DirectionAccountingBoardProps) {
  const router = useRouter();
  const [tab, setTab] = useState<"rules" | "payouts" | "ledger" | "disputes">(
    "rules"
  );

  // Formulaire règle comptable : STRICTEMENT VIDE (aucun montant ni pourcentage prérempli)
  const [ruleName, setRuleName] = useState("");
  const [totalFee, setTotalFee] = useState("");
  const [closerShare, setCloserShare] = useState("");
  const [warehouseShare, setWarehouseShare] = useState("");
  const [platformShare, setPlatformShare] = useState("");
  const [failedDeliveryPct, setFailedDeliveryPct] = useState("");
  const [maxCashCap, setMaxCashCap] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState("");
  const [effectiveUntil, setEffectiveUntil] = useState("");

  // Création reversement Direction : STRICTEMENT VIDE
  const [payoutCourierId, setPayoutCourierId] = useState("");
  const [payoutAmount, setPayoutAmount] = useState("");
  const [payoutMethod, setPayoutMethod] = useState<string>("");

  // Confirmation paiement / rejet / contre-écriture / litige
  const [refByPayout, setRefByPayout] = useState<Record<string, string>>({});
  const [rejectByPayout, setRejectByPayout] = useState<Record<string, string>>(
    {}
  );
  const [receiptFileByPayout, setReceiptFileByPayout] = useState<
    Record<string, File | null>
  >({});
  const [signedReceiptUrls, setSignedReceiptUrls] = useState<
    Record<string, string>
  >({});
  const [reversalReasonByTx, setReversalReasonByTx] = useState<
    Record<string, string>
  >({});
  const [disputeNoteById, setDisputeNoteById] = useState<
    Record<string, string>
  >({});

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const courierMap = new Map(couriers.map((c) => [c.id, c]));
  const orderMap = new Map(orders.map((o) => [o.id, o]));
  const balanceByAccountId = new Map(balances.map((b) => [b.account_id, b]));
  const reversedTxIds = new Set(
    transactions
      .map((t) => t.reverses_transaction_id)
      .filter((id): id is string => Boolean(id))
  );

  // Calcul live de la somme de répartition
  const nTotal = totalFee.trim() === "" ? null : Number(totalFee);
  const nCloser = closerShare.trim() === "" ? null : Number(closerShare);
  const nWarehouse =
    warehouseShare.trim() === "" ? null : Number(warehouseShare);
  const nPlatform = platformShare.trim() === "" ? null : Number(platformShare);
  const liveSum =
    nCloser !== null && nWarehouse !== null && nPlatform !== null
      ? nCloser + nWarehouse + nPlatform
      : null;

  // Soldes Livreurs (grand livre + missions livrées en attente de comptabilisation)
  const courierStats = couriers.map((courier) => {
    const feeAccount = balances.find(
      (b) =>
        b.account_type === "courier_fee_payable" && b.owner_id === courier.id
    );
    const ledgerFeeBalance = feeAccount?.net_credit_balance_xaf ?? 0;
    const pendingPayoutSum = payouts
      .filter(
        (p) =>
          p.beneficiary_id === courier.id &&
          (p.status === "requested" || p.status === "approved")
      )
      .reduce((s, p) => s + p.amount_xaf, 0);

    const courierDeliveries = deliveries.filter(
      (d) => d.courier_id === courier.id && d.approved_fee_xaf
    );
    const deliveredFeeSum = courierDeliveries
      .filter((d) => orderMap.get(d.order_id)?.status === "delivered")
      .reduce((s, d) => s + (d.approved_fee_xaf ?? 0), 0);

    return {
      courier,
      ledgerFeeBalance,
      pendingPayoutSum,
      availableForPayout: Math.max(0, ledgerFeeBalance - pendingPayoutSum),
      deliveredFeeSum,
    };
  });

  const handlePublishRule = async (event: React.FormEvent) => {
    event.preventDefault();
    setFeedback(null);

    if (
      nTotal === null ||
      nCloser === null ||
      nWarehouse === null ||
      nPlatform === null ||
      !Number.isInteger(nTotal) ||
      !Number.isInteger(nCloser) ||
      !Number.isInteger(nWarehouse) ||
      !Number.isInteger(nPlatform)
    ) {
      setFeedback({
        type: "error",
        message:
          "Saisissez tous les montants entiers (FCFA) de répartition sans en laisser vide.",
      });
      return;
    }

    let parsedPct: number | null = null;
    if (failedDeliveryPct.trim() !== "") {
      parsedPct = Number(failedDeliveryPct);
      if (Number.isNaN(parsedPct) || parsedPct < 0 || parsedPct > 100) {
        setFeedback({
          type: "error",
          message:
            "Le pourcentage d'échec de livraison doit être compris entre 0 et 100.",
        });
        return;
      }
    }

    let parsedCashCap: number | null = null;
    if (maxCashCap.trim() !== "") {
      parsedCashCap = Number(maxCashCap);
      if (!Number.isInteger(parsedCashCap) || parsedCashCap < 0) {
        setFeedback({
          type: "error",
          message:
            "Le plafond d'espèces doit être un entier positif ou nul en FCFA.",
        });
        return;
      }
    }

    setBusyKey("publish-rule");
    try {
      const res = await publishAccountingRuleAction({
        ruleName,
        confirmationFeeTotalXaf: nTotal,
        closerShareXaf: nCloser,
        warehouseShareXaf: nWarehouse,
        platformConfirmationShareXaf: nPlatform,
        failedDeliveryCourierPct: parsedPct,
        maxCourierCashHoldingXaf: parsedCashCap,
        effectiveFrom: effectiveFrom
          ? new Date(effectiveFrom).toISOString()
          : null,
        effectiveUntil: effectiveUntil
          ? new Date(effectiveUntil).toISOString()
          : null,
      });

      if (!res.ok) {
        setFeedback({
          type: "error",
          message: res.error ?? "Impossible de publier la règle comptable.",
        });
        return;
      }

      setFeedback({
        type: "success",
        message:
          "Nouvelle règle comptable datée et immuable publiée au journal.",
      });
      setRuleName("");
      setTotalFee("");
      setCloserShare("");
      setWarehouseShare("");
      setPlatformShare("");
      setFailedDeliveryPct("");
      setMaxCashCap("");
      setEffectiveFrom("");
      setEffectiveUntil("");
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  };

  const handleAccrueCourierFees = async () => {
    setFeedback(null);
    setBusyKey("accrue");
    try {
      const res = await accrueCourierFeesAction(null);
      if (!res.ok) {
        setFeedback({
          type: "error",
          message: res.error ?? "Impossible de comptabiliser les frais.",
        });
        return;
      }
      setFeedback({
        type: "success",
        message: `Comptabilisation effectuée : ${res.accruedCount ?? 0} écriture(s) ajoutée(s) au grand livre.`,
      });
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreatePayout = async (event: React.FormEvent) => {
    event.preventDefault();
    setFeedback(null);

    if (!payoutCourierId || !payoutMethod) {
      setFeedback({
        type: "error",
        message: "Sélectionnez un Livreur et un mode de reversement.",
      });
      return;
    }

    const parsedAmount = Number(payoutAmount);
    if (!Number.isInteger(parsedAmount) || parsedAmount <= 0) {
      setFeedback({
        type: "error",
        message:
          "Saisissez un montant entier strictement positif en FCFA.",
      });
      return;
    }

    setBusyKey("create-payout");
    try {
      const res = await createDirectionCourierPayoutAction({
        courierId: payoutCourierId,
        amountXaf: parsedAmount,
        paymentMethod: payoutMethod as PaymentProvider,
      });

      if (!res.ok) {
        setFeedback({
          type: "error",
          message: res.error ?? "Impossible de préparer le reversement.",
        });
        return;
      }

      setFeedback({
        type: "success",
        message:
          "Ordre de reversement créé (statut : Approuvé — en attente de confirmation réelle de paiement).",
      });
      setPayoutCourierId("");
      setPayoutAmount("");
      setPayoutMethod("");
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  };

  const handleDecidePayout = async (
    payout: PayoutRow,
    decision: "approve" | "mark_paid" | "reject"
  ) => {
    setFeedback(null);
    setBusyKey(payout.id);
    try {
      let proofStoragePath: string | null = null;
      if (decision === "mark_paid" && receiptFileByPayout[payout.id]) {
        proofStoragePath = await uploadPrivatePayoutReceipt({
          beneficiaryId: payout.beneficiary_id,
          payoutId: payout.id,
          file: receiptFileByPayout[payout.id]!,
        });
      }

      const res = await decideCourierPayoutAction({
        payoutId: payout.id,
        decision,
        externalReference: refByPayout[payout.id],
        proofStoragePath,
        rejectionReason: rejectByPayout[payout.id],
      });

      if (!res.ok) {
        setFeedback({
          type: "error",
          message: res.error ?? "Impossible de traiter ce reversement.",
        });
        return;
      }

      setFeedback({
        type: "success",
        message:
          decision === "mark_paid"
            ? "Reversement confirmé payé avec écriture équilibrée au grand livre."
            : decision === "approve"
              ? "Reversement approuvé (en attente de confirmation finale de paiement)."
              : "Reversement rejeté et journalisé.",
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err instanceof Error ? err.message : "Erreur lors de l'opération.",
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handlePreviewReceipt = async (payoutId: string) => {
    setFeedback(null);
    setBusyKey(`receipt-${payoutId}`);
    try {
      const res = await getPayoutReceiptSignedUrlAction(payoutId);
      if (!res.ok || !res.signedUrl) {
        setFeedback({
          type: "error",
          message: res.error ?? "Impossible d'ouvrir le reçu privé.",
        });
        return;
      }
      setSignedReceiptUrls((prev) => ({ ...prev, [payoutId]: res.signedUrl! }));
    } finally {
      setBusyKey(null);
    }
  };

  const handleReverseTransaction = async (txId: string) => {
    setFeedback(null);
    setBusyKey(`rev-${txId}`);
    try {
      const res = await reverseLedgerTransactionAction({
        transactionId: txId,
        reason: reversalReasonByTx[txId] ?? "",
      });

      if (!res.ok) {
        setFeedback({
          type: "error",
          message: res.error ?? "Impossible d'exécuter la contre-écriture.",
        });
        return;
      }

      setFeedback({
        type: "success",
        message:
          "Contre-écriture comptable équilibrée enregistrée de manière immuable.",
      });
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  };

  const handlePrefillOfficialConfirmationRule = () => {
    setRuleName(
      "Barème officiel confirmation (1 000 FCFA : 500 Closer / 500 Entrepôt)"
    );
    setTotalFee("1000");
    setCloserShare("500");
    setWarehouseShare("500");
    setPlatformShare("0");
  };

  const handleExportLedgerCsv = () => {
    const header = [
      "date",
      "event_type",
      "reference_type",
      "reference_id",
      "description",
      "total_debit_xaf",
      "total_credit_xaf",
    ];
    const rows = transactions.map((tx) => {
      const txLines = lines.filter((l) => l.transaction_id === tx.id);
      const totalDebit = txLines.reduce((s, l) => s + l.debit_xaf, 0);
      const totalCredit = txLines.reduce((s, l) => s + l.credit_xaf, 0);
      const esc = (val: string) => `"${val.replace(/"/g, '""')}"`;
      return [
        esc(tx.created_at),
        esc(tx.event_type),
        esc(tx.reference_type),
        esc(tx.reference_id),
        esc(tx.description),
        String(totalDebit),
        String(totalCredit),
      ].join(",");
    });
    const csv = [header.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `grand-livre-livret-express-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleResolveDispute = async (disputeId: string) => {
    setFeedback(null);
    setBusyKey(`disp-${disputeId}`);
    try {
      const res = await resolveCashDisputeAction({
        disputeId,
        resolutionNote: disputeNoteById[disputeId] ?? "",
      });
      if (!res.ok) {
        setFeedback({
          type: "error",
          message: res.error ?? "Impossible de clôturer ce litige.",
        });
        return;
      }
      setFeedback({
        type: "success",
        message: "Litige clôturé et journalisé.",
      });
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-brand-forest p-6 text-white shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-200">
              Direction uniquement • Grand livre en partie double
            </p>
            <h1 className="mt-1 text-2xl font-bold">
              Règles comptables, Grand livre & Reversements
            </h1>
            <p className="mt-1.5 text-sm text-emerald-100">
              Publiez les règles tarifaires datées et immuables (aucune valeur
              inventée), supervisez les écritures Débit = Crédit, exécutez les
              reversements Livreurs confirmés et réalisez les contre-écritures
              traçables.
            </p>
          </div>

          <div className="rounded-2xl bg-white/10 px-4 py-3 text-right">
            <p className="text-xs text-emerald-100">Règle active</p>
            <p className="text-sm font-bold">
              {activeRule ? activeRule.rule_name : "Aucune règle publiée"}
            </p>
          </div>
        </div>
      </section>

      {!activeRule && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-brand-orange" />
          <div>
            <p className="font-semibold">
              Aucune règle comptable active publiée
            </p>
            <p className="mt-0.5 text-xs">
              La réconciliation des espèces, le crédit des commissions Closer,
              la comptabilisation des gains Livreurs et les reversements restent
              bloqués tant qu’une règle n’est pas publiée ci-dessous.
            </p>
          </div>
        </div>
      )}

      {/* Onglets */}
      <div className="flex flex-wrap gap-2">
        {[
          {
            id: "rules" as const,
            label: `Règles comptables (${rules.length})`,
            icon: Scale,
          },
          {
            id: "payouts" as const,
            label: `Reversements Livreurs (${payouts.length})`,
            icon: Banknote,
          },
          {
            id: "ledger" as const,
            label: `Grand livre (${transactions.length})`,
            icon: BookOpen,
          },
          {
            id: "disputes" as const,
            label: `Litiges caisse (${disputes.filter((d) => d.status !== "resolved").length})`,
            icon: ShieldCheck,
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                tab === item.id
                  ? "bg-brand-forest text-white"
                  : "border border-slate-200 bg-white text-slate-700"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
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

      {/* TAB 1 : PUBLICATION & HISTORIQUE DES RÈGLES COMPTABLES */}
      {tab === "rules" && (
        <div className="space-y-6">
          <form
            onSubmit={handlePublishRule}
            className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Publier une nouvelle règle comptable datée
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  Aucun pourcentage ou plafond non décidé n’est prérempli. Une
                  règle publiée est strictement immuable et ne modifie jamais
                  les opérations comptables passées.
                </p>
              </div>
              <button
                type="button"
                onClick={handlePrefillOfficialConfirmationRule}
                className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100"
              >
                Pré-remplir barème confirmation (1 000 = 500 + 500)
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nom de la règle <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex. Grille lancement Tchad"
                  value={ruleName}
                  onChange={(e) => setRuleName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-brand-forest"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Frais total de confirmation Closer (FCFA){" "}
                  <span className="text-red-600">*</span>
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  placeholder="Saisir le montant"
                  value={totalFee}
                  onChange={(e) => setTotalFee(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-brand-forest"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Part Closer (FCFA) <span className="text-red-600">*</span>
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  placeholder="Saisir le montant"
                  value={closerShare}
                  onChange={(e) => setCloserShare(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-brand-forest"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Part Entrepôt (FCFA) <span className="text-red-600">*</span>
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  placeholder="Saisir le montant"
                  value={warehouseShare}
                  onChange={(e) => setWarehouseShare(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-brand-forest"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Part Plateforme confirmation (FCFA){" "}
                  <span className="text-red-600">*</span>
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  placeholder="Saisir le montant"
                  value={platformShare}
                  onChange={(e) => setPlatformShare(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-brand-forest"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Plafond espèces Livreur `max_courier_cash_holding_xaf` (FCFA)
                </label>
                <input
                  type="number"
                  min={0}
                  placeholder="Laisser vide si non décidé"
                  value={maxCashCap}
                  onChange={(e) => setMaxCashCap(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-brand-forest"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Pourcentage échec livraison `failed_delivery_courier_pct` (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  placeholder="Laisser vide si non décidé"
                  value={failedDeliveryPct}
                  onChange={(e) => setFailedDeliveryPct(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-brand-forest"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Date d’effet (vide = immédiat, non rétroactif)
                </label>
                <input
                  type="datetime-local"
                  value={effectiveFrom}
                  onChange={(e) => setEffectiveFrom(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-brand-forest"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Date de fin d’effet (optionnel)
                </label>
                <input
                  type="datetime-local"
                  value={effectiveUntil}
                  onChange={(e) => setEffectiveUntil(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-brand-forest"
                />
              </div>
            </div>

            {liveSum !== null && nTotal !== null && (
              <div
                className={`rounded-2xl border p-3 text-xs font-semibold ${
                  liveSum === nTotal
                    ? "border-emerald-200 bg-brand-emerald-soft/40 text-brand-forest"
                    : "border-red-200 bg-red-50 text-red-700"
                }`}
              >
                Vérification de répartition : {formatFcfa(liveSum)} / Total{" "}
                {formatFcfa(nTotal)} —{" "}
                {liveSum === nTotal
                  ? "Somme équilibrée"
                  : "Déséquilibre détecté (publication bloquée)"}
              </div>
            )}

            <button
              type="submit"
              disabled={busyKey === "publish-rule"}
              className="inline-flex items-center gap-2 rounded-xl bg-brand-forest px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
            >
              <PlusCircle className="h-4 w-4" />
              {busyKey === "publish-rule"
                ? "Publication..."
                : "Publier cette règle comptable"}
            </button>
          </form>

          {/* Historique immuable des règles */}
          <div className="space-y-3">
            <h3 className="text-base font-bold text-slate-900">
              Historique des règles publiées ({rules.length})
            </h3>
            {rules.length === 0 ? (
              <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600 shadow-sm">
                Aucune règle comptable enregistrée pour le moment.
              </div>
            ) : (
              rules.map((rule) => {
                const isActive = activeRule?.id === rule.id;
                return (
                  <div
                    key={rule.id}
                    className={`rounded-3xl border p-5 shadow-sm ${
                      isActive
                        ? "border-brand-forest bg-white"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-bold text-slate-900">
                            {rule.rule_name}
                          </h4>
                          {isActive && (
                            <span className="rounded-full bg-brand-emerald-soft px-2.5 py-0.5 text-xs font-semibold text-brand-forest">
                              En vigueur
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] text-slate-700">
                            <Lock className="h-3 w-3" />
                            Immuable
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                          Effet : {formatNdjamenaDate(rule.effective_from)}
                          {rule.effective_until
                            ? ` → ${formatNdjamenaDate(rule.effective_until)}`
                            : " (sans date de fin)"}
                        </p>
                      </div>
                      <p className="text-sm font-extrabold text-brand-forest">
                        Confirmation :{" "}
                        {formatFcfa(rule.confirmation_fee_total_xaf)}
                      </p>
                    </div>

                    <div className="mt-3 grid gap-2 rounded-2xl bg-brand-surface p-3 text-xs text-slate-700 sm:grid-cols-3">
                      <span>Closer : {formatFcfa(rule.closer_share_xaf)}</span>
                      <span>
                        Entrepôt : {formatFcfa(rule.warehouse_share_xaf)}
                      </span>
                      <span>
                        Plateforme :{" "}
                        {formatFcfa(rule.platform_confirmation_share_xaf)}
                      </span>
                      <span>
                        Plafond espèces :{" "}
                        <strong>
                          {rule.max_courier_cash_holding_xaf !== null
                            ? formatFcfa(rule.max_courier_cash_holding_xaf)
                            : "Non défini"}
                        </strong>
                      </span>
                      <span>
                        Échec livraison :{" "}
                        <strong>
                          {rule.failed_delivery_courier_pct !== null
                            ? `${rule.failed_delivery_courier_pct}%`
                            : "Non défini"}
                        </strong>
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 2 : SUIVI & EXÉCUTION DES REVERSEMENTS LIVREURS */}
      {tab === "payouts" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Comptabilisation des gains Livreurs approuvés
              </h2>
              <p className="text-xs text-slate-600">
                Enregistre dans le grand livre les frais de livraison approuvés
                sur missions livrées (et échecs uniquement si{" "}
                <code>failed_delivery_courier_pct</code> est configuré).
              </p>
            </div>
            <button
              type="button"
              disabled={!activeRule || busyKey === "accrue"}
              onClick={handleAccrueCourierFees}
              className="rounded-xl bg-brand-forest px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
            >
              {busyKey === "accrue"
                ? "Comptabilisation..."
                : "Comptabiliser les frais éligibles"}
            </button>
          </div>

          {/* Soldes par Livreur */}
          <div className="grid gap-3 sm:grid-cols-2">
            {courierStats.map((stat) => (
              <div
                key={stat.courier.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <p className="font-bold text-slate-900">
                  {stat.courier.full_name} ({stat.courier.phone})
                </p>
                <div className="mt-2 space-y-1 text-xs text-slate-600">
                  <p>
                    Total missions livrées (tarifs approuvés) :{" "}
                    <strong>{formatFcfa(stat.deliveredFeeSum)}</strong>
                  </p>
                  <p>
                    Solde grand livre (<code>courier_fee_payable</code>) :{" "}
                    <strong>{formatFcfa(stat.ledgerFeeBalance)}</strong>
                  </p>
                  <p>
                    Disponible pour reversement (hors demandes en cours) :{" "}
                    <strong className="text-brand-forest">
                      {formatFcfa(stat.availableForPayout)}
                    </strong>
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Préparation d'un ordre de reversement */}
          <form
            onSubmit={handleCreatePayout}
            className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <h3 className="text-base font-bold text-slate-900">
              Préparer un ordre de reversement Livreur
            </h3>
            <p className="text-xs text-slate-600">
              Aucun compte, téléphone ni moyen de paiement n’est prérempli.
              L’ordre créé passe à <code>approved</code> et ne s’affichera comme
              payé qu’après confirmation finale réelle avec référence humaine.
            </p>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Livreur bénéficiaire
                </label>
                <select
                  value={payoutCourierId}
                  disabled={!activeRule}
                  onChange={(e) => setPayoutCourierId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"
                >
                  <option value="">— Choisir un Livreur —</option>
                  {couriers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.full_name} ({c.phone})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Montant (FCFA)
                </label>
                <input
                  type="number"
                  min={1}
                  disabled={!activeRule}
                  placeholder="Saisir le montant"
                  value={payoutAmount}
                  onChange={(e) => setPayoutAmount(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Mode prévu (<code>payment_provider</code>)
                </label>
                <select
                  value={payoutMethod}
                  disabled={!activeRule}
                  onChange={(e) => setPayoutMethod(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"
                >
                  <option value="">— Choisir le mode —</option>
                  <option value="airtel_money">Airtel Money</option>
                  <option value="moov_money">Moov Money</option>
                  <option value="bank_transfer">Virement bancaire</option>
                  <option value="cash_agency">Paiement en agence / espèces</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={!activeRule || busyKey === "create-payout"}
              className="rounded-xl bg-brand-forest px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
            >
              {busyKey === "create-payout"
                ? "Création..."
                : "Créer l’ordre de reversement (non payé)"}
            </button>
          </form>

          {/* Liste des reversements */}
          <div className="space-y-4">
            {payouts.length === 0 ? (
              <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600 shadow-sm">
                Aucun reversement enregistré pour le moment.
              </div>
            ) : (
              payouts.map((payout) => {
                const courier = courierMap.get(payout.beneficiary_id);
                const isTrulyPaid =
                  payout.status === "paid" &&
                  Boolean(payout.paid_at) &&
                  Boolean(payout.paid_by) &&
                  Boolean(payout.ledger_transaction_id) &&
                  Boolean(payout.external_reference);
                const statusMeta = PAYOUT_STATUS_META[payout.status];
                const isBusy = busyKey === payout.id;

                return (
                  <div
                    key={payout.id}
                    className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900">
                            {courier
                              ? `${courier.full_name} (${courier.phone})`
                              : payout.beneficiary_id}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusMeta.classes}`}
                          >
                            {isTrulyPaid
                              ? statusMeta.label
                              : payout.status === "paid"
                                ? "Confirmation incomplète"
                                : statusMeta.label}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-600">
                          Mode : {PAYOUT_METHOD_LABELS[payout.payment_method]} •
                          Créé le {formatNdjamenaDate(payout.created_at)}
                        </p>
                        {isTrulyPaid && (
                          <p className="mt-1 text-xs font-semibold text-brand-forest">
                            Confirmé payé le{" "}
                            {payout.paid_at
                              ? formatNdjamenaDate(payout.paid_at)
                              : "Date non renseignée"}{" "}
                            • Réf. <code>{payout.external_reference}</code>
                          </p>
                        )}
                        {payout.rejection_reason && (
                          <p className="mt-1 text-xs text-red-700">
                            Motif du rejet : {payout.rejection_reason}
                          </p>
                        )}
                      </div>

                      <p className="text-lg font-extrabold text-slate-900">
                        {formatFcfa(payout.amount_xaf)}
                      </p>
                    </div>

                    {payout.proof_storage_path && (
                      <div className="mt-3 space-y-2">
                        <button
                          type="button"
                          onClick={() => handlePreviewReceipt(payout.id)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-brand-forest"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Voir le reçu privé (5 min)
                        </button>
                        {signedReceiptUrls[payout.id] && (
                          <div>
                            <a
                              href={signedReceiptUrls[payout.id]}
                              target="_blank"
                              rel="noreferrer"
                              className="text-xs font-semibold text-brand-forest underline"
                            >
                              Ouvrir le reçu signé temporaire
                            </a>
                          </div>
                        )}
                      </div>
                    )}

                    {(payout.status === "requested" ||
                      payout.status === "approved") && (
                      <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-700">
                              Référence de transaction / bordereau (obligatoire
                              pour marquer payé)
                            </label>
                            <input
                              type="text"
                              placeholder="Référence réelle fournie par l'opérateur..."
                              value={refByPayout[payout.id] ?? ""}
                              onChange={(e) =>
                                setRefByPayout((prev) => ({
                                  ...prev,
                                  [payout.id]: e.target.value,
                                }))
                              }
                              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-700">
                              Reçu privé `payment-proofs` (optionnel)
                            </label>
                            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-300 px-3 py-2 text-xs text-slate-700 hover:border-brand-forest">
                              <Upload className="h-3.5 w-3.5 text-brand-forest" />
                              <span className="truncate">
                                {receiptFileByPayout[payout.id]?.name ??
                                  "Joindre un reçu (JPEG/PNG/WebP/PDF)"}
                              </span>
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp,application/pdf"
                                className="sr-only"
                                onChange={(e) =>
                                  setReceiptFileByPayout((prev) => ({
                                    ...prev,
                                    [payout.id]: e.target.files?.[0] ?? null,
                                  }))
                                }
                              />
                            </label>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {payout.status === "requested" && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleDecidePayout(payout, "approve")
                              }
                              className="rounded-xl border border-brand-forest bg-white px-3.5 py-2 text-xs font-semibold text-brand-forest hover:bg-brand-emerald-soft/40 disabled:opacity-50"
                            >
                              Approuver
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              handleDecidePayout(payout, "mark_paid")
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-forest px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Confirmer paiement effectué
                          </button>

                          <div className="flex flex-1 items-center gap-2">
                            <input
                              type="text"
                              placeholder="Motif de rejet (min 5 car.)"
                              value={rejectByPayout[payout.id] ?? ""}
                              onChange={(e) =>
                                setRejectByPayout((prev) => ({
                                  ...prev,
                                  [payout.id]: e.target.value,
                                }))
                              }
                              className="min-w-[160px] flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs"
                            />
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleDecidePayout(payout, "reject")
                              }
                              className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Rejeter
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 3 : GRAND LIVRE EN PARTIE DOUBLE & CONTRE-ÉCRITURES */}
      {tab === "ledger" && (
        <div className="space-y-6">
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-3 text-base font-bold text-slate-900">
              Balances des comptes du grand livre
            </h2>
            {balances.length === 0 ? (
              <p className="text-xs text-slate-600">
                Aucun compte initialisé pour le moment.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3">Code compte</th>
                      <th className="py-2 pr-3">Type</th>
                      <th className="py-2 pr-3 text-right">Débits</th>
                      <th className="py-2 pr-3 text-right">Crédits</th>
                      <th className="py-2 text-right">Solde net (Cr - Db)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {balances.map((b) => (
                      <tr key={b.account_id} className="border-b border-slate-100">
                        <td className="py-2 pr-3 font-mono font-semibold text-slate-800">
                          {b.account_code}
                        </td>
                        <td className="py-2 pr-3 text-slate-600">
                          {b.account_type}
                        </td>
                        <td className="py-2 pr-3 text-right">
                          {formatFcfa(b.total_debits_xaf ?? 0)}
                        </td>
                        <td className="py-2 pr-3 text-right">
                          {formatFcfa(b.total_credits_xaf ?? 0)}
                        </td>
                        <td className="py-2 text-right font-bold text-brand-forest">
                          {formatFcfa(b.net_credit_balance_xaf ?? 0)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">
                Journal des écritures immuables ({transactions.length})
              </h3>
              {transactions.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportLedgerCsv}
                  className="rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50"
                >
                  Exporter le journal (CSV)
                </button>
              )}
            </div>
            {transactions.length === 0 ? (
              <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600 shadow-sm">
                Aucune écriture comptable enregistrée pour le moment.
              </div>
            ) : (
              transactions.map((tx) => {
                const txLines = lines.filter((l) => l.transaction_id === tx.id);
                const alreadyReversed = reversedTxIds.has(tx.id);
                const isReversal = Boolean(tx.reverses_transaction_id);

                return (
                  <div
                    key={tx.id}
                    className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-brand-surface px-2.5 py-0.5 text-xs font-semibold text-slate-800">
                            {tx.event_type}
                          </span>
                          {isReversal && (
                            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                              Contre-écriture
                            </span>
                          )}
                          {alreadyReversed && (
                            <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-800">
                              Extournée
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-sm font-bold text-slate-900">
                          {tx.description}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {formatNdjamenaDate(tx.created_at)} • Réf :{" "}
                          <code>{tx.idempotency_key}</code>
                        </p>
                      </div>
                    </div>

                    <ul className="mt-3 space-y-1 rounded-2xl bg-brand-surface p-3 text-xs text-slate-700">
                      {txLines.map((ln) => {
                        const acc = balanceByAccountId.get(ln.account_id);
                        return (
                          <li
                            key={ln.id}
                            className="flex flex-wrap justify-between gap-2"
                          >
                            <span className="font-mono">
                              {acc?.account_code ?? ln.account_id}
                            </span>
                            <span>
                              {ln.debit_xaf > 0
                                ? `Débit : ${formatFcfa(ln.debit_xaf)}`
                                : `Crédit : ${formatFcfa(ln.credit_xaf)}`}
                            </span>
                          </li>
                        );
                      })}
                    </ul>

                    {!alreadyReversed && !isReversal && (
                      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                        <input
                          type="text"
                          placeholder="Motif de contre-écriture (min 5 car.)"
                          value={reversalReasonByTx[tx.id] ?? ""}
                          onChange={(e) =>
                            setReversalReasonByTx((prev) => ({
                              ...prev,
                              [tx.id]: e.target.value,
                            }))
                          }
                          className="min-w-[200px] flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs"
                        />
                        <button
                          type="button"
                          disabled={busyKey === `rev-${tx.id}`}
                          onClick={() => handleReverseTransaction(tx.id)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-100 disabled:opacity-50"
                        >
                          <ArrowLeftRight className="h-3.5 w-3.5" />
                          Passer une contre-écriture
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 4 : LITIGES D'ÉCART DE CAISSE */}
      {tab === "disputes" && (
        <div className="space-y-4">
          {disputes.length === 0 ? (
            <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600 shadow-sm">
              Aucun litige de caisse signalé.
            </div>
          ) : (
            disputes.map((dispute) => {
              const meta = DISPUTE_STATUS_META[dispute.status];
              return (
                <div
                  key={dispute.id}
                  className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900">
                          {dispute.dispute_type}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${meta.classes}`}
                        >
                          {meta.label}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Ouvert le {formatNdjamenaDate(dispute.created_at)}
                      </p>
                      {dispute.resolution_note && (
                        <p className="mt-1 text-xs text-slate-700">
                          Note : {dispute.resolution_note}
                        </p>
                      )}
                    </div>
                    <p className="text-lg font-extrabold text-red-700">
                      {formatFcfa(dispute.disputed_amount_xaf)}
                    </p>
                  </div>

                  {dispute.status !== "resolved" && (
                    <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                      <input
                        type="text"
                        placeholder="Note de résolution (min 5 car.)"
                        value={disputeNoteById[dispute.id] ?? ""}
                        onChange={(e) =>
                          setDisputeNoteById((prev) => ({
                            ...prev,
                            [dispute.id]: e.target.value,
                          }))
                        }
                        className="min-w-[200px] flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs"
                      />
                      <button
                        type="button"
                        disabled={busyKey === `disp-${dispute.id}`}
                        onClick={() => handleResolveDispute(dispute.id)}
                        className="rounded-xl bg-brand-forest px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
                      >
                        Clôturer le litige
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
