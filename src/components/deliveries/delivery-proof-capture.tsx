"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Camera, CheckCircle2, Trash2, Upload } from "lucide-react";
import {
  DELIVERY_PROOF_ALLOWED_MIME_TYPES,
  MAX_DELIVERY_PROOF_BYTES,
} from "@/schemas/deliveries";

interface DeliveryProofCaptureProps {
  label: string;
  description: string;
  required?: boolean;
  file: File | null;
  onChange: (file: File | null) => void;
  disabled?: boolean;
}

/**
 * Champ mobile-first de prise ou d'import de photo de preuve de livraison.
 * L'aperçu reste uniquement en mémoire (URL objet révoquée au démontage) :
 * jamais enregistré dans localStorage, sessionStorage ou un bucket public.
 */
export function DeliveryProofCapture({
  label,
  description,
  required = false,
  file,
  onChange,
  disabled = false,
}: DeliveryProofCaptureProps) {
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

    if (
      !(DELIVERY_PROOF_ALLOWED_MIME_TYPES as readonly string[]).includes(
        selected.type
      )
    ) {
      setLocalError(
        "Format non autorisé pour le bucket delivery-proofs (JPEG, PNG ou WebP uniquement)."
      );
      onChange(null);
      event.target.value = "";
      return;
    }

    if (selected.size > MAX_DELIVERY_PROOF_BYTES) {
      setLocalError("La photo dépasse la limite maximale de 10 Mo.");
      onChange(null);
      event.target.value = "";
      return;
    }

    onChange(selected);
  };

  return (
    <div
      className={`rounded-2xl border p-3.5 transition ${
        file
          ? "border-brand-emerald bg-brand-emerald-soft/25"
          : localError
            ? "border-red-300 bg-red-50/40"
            : "border-slate-200 bg-brand-surface"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-slate-900">
            {label} {required && <span className="text-red-600">*</span>}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-600">{description}</p>
        </div>
        {file && (
          <span className="inline-flex items-center gap-1 rounded-full bg-brand-emerald-soft px-2 py-0.5 text-[11px] font-medium text-brand-forest">
            <CheckCircle2 className="h-3 w-3" />
            Prête
          </span>
        )}
      </div>

      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={DELIVERY_PROOF_ALLOWED_MIME_TYPES.join(",")}
        capture="environment"
        disabled={disabled}
        onChange={handleFileChange}
        className="sr-only"
      />

      {file ? (
        <div className="mt-2.5 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            {previewUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewUrl}
                alt={label}
                className="h-14 w-14 shrink-0 rounded-xl border border-slate-200 object-cover"
              />
            )}
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-slate-800">
                {file.name}
              </p>
              <p className="text-[11px] text-slate-500">
                {(file.size / 1024 / 1024).toFixed(2)} Mo • JPEG/PNG/WebP
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              setLocalError(null);
              onChange(null);
              if (inputRef.current) {
                inputRef.current.value = "";
              }
            }}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Retirer
          </button>
        </div>
      ) : (
        <label
          htmlFor={inputId}
          className="mt-2.5 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-brand-forest hover:border-brand-forest"
        >
          <Camera className="h-4 w-4" />
          <Upload className="h-3.5 w-3.5" />
          Prendre ou choisir une photo (privée, 10 Mo max)
        </label>
      )}

      {localError && (
        <p className="mt-2 text-xs font-medium text-red-700">{localError}</p>
      )}
    </div>
  );
}
