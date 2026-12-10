"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { CheckCircle2, FileText, Trash2, Upload } from "lucide-react";
import {
  MAX_PAYMENT_PROOF_BYTES,
  PAYMENT_PROOF_ALLOWED_MIME_TYPES,
} from "@/schemas/subscription";

interface PaymentProofCaptureProps {
  file: File | null;
  onChange: (file: File | null) => void;
}

/**
 * Champ de sélection du justificatif de paiement.
 * L'aperçu reste uniquement en mémoire (URL révoquée au démontage)
 * et le fichier est envoyé vers le bucket privé `payment-proofs`.
 */
export function PaymentProofCapture({
  file,
  onChange,
}: PaymentProofCaptureProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const previewUrl = useMemo(() => {
    if (!file || !file.type.startsWith("image/")) {
      return null;
    }
    return URL.createObjectURL(file);
  }, [file]);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setLocalError(null);
    const selected = event.target.files?.[0] ?? null;
    if (!selected) {
      return;
    }

    if (!(PAYMENT_PROOF_ALLOWED_MIME_TYPES as readonly string[]).includes(selected.type)) {
      setLocalError(
        "Format non autorisé (JPEG, PNG, WebP ou PDF uniquement)."
      );
      onChange(null);
      event.target.value = "";
      return;
    }

    if (selected.size > MAX_PAYMENT_PROOF_BYTES) {
      setLocalError("Le justificatif dépasse la limite de 10 Mo.");
      onChange(null);
      event.target.value = "";
      return;
    }

    onChange(selected);
  };

  return (
    <div
      className={`rounded-2xl border p-4 transition ${
        file
          ? "border-brand-emerald bg-brand-emerald-soft/30"
          : localError
            ? "border-red-300 bg-red-50/40"
            : "border-slate-200 bg-white"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-900">
            Justificatif de paiement <span className="text-red-600">*</span>
          </p>
          <p className="mt-0.5 text-xs text-slate-600">
            Capture d’écran SMS/reçu Mobile Money, bordereau de virement ou reçu
            d’agence.
          </p>
        </div>
        {file && (
          <span className="inline-flex items-center gap-1 rounded-full bg-brand-emerald-soft px-2.5 py-1 text-xs font-medium text-brand-forest">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Prêt
          </span>
        )}
      </div>

      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={PAYMENT_PROOF_ALLOWED_MIME_TYPES.join(",")}
        onChange={handleFileChange}
        className="sr-only"
      />

      {file ? (
        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            {previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewUrl}
                alt="Justificatif de paiement"
                className="h-16 w-16 rounded-xl border border-slate-200 object-cover"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500">
                <FileText className="h-7 w-7" />
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-slate-800">
                {file.name}
              </p>
              <p className="text-xs text-slate-500">
                {(file.size / 1024 / 1024).toFixed(2)} Mo
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor={inputId}
              className="cursor-pointer rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Remplacer
            </label>
            <button
              type="button"
              onClick={() => {
                if (inputRef.current) {
                  inputRef.current.value = "";
                }
                onChange(null);
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Retirer
            </button>
          </div>
        </div>
      ) : (
        <label
          htmlFor={inputId}
          className="mt-3 flex min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-emerald-700/40 bg-brand-surface px-4 py-3 text-sm font-semibold text-brand-forest transition hover:border-brand-forest hover:bg-brand-emerald-soft/40"
        >
          <Upload className="h-4 w-4 text-brand-forest" />
          Importer le justificatif (image ou PDF)
        </label>
      )}

      <p className="mt-2 text-[11px] text-slate-500">
        Formats acceptés : JPEG, PNG, WebP, PDF — 10 Mo maximum. Stockage privé
        dans <code>payment-proofs</code>.
      </p>

      {localError && (
        <p className="mt-1.5 text-xs font-medium text-red-600">{localError}</p>
      )}
    </div>
  );
}
