export type LocalPaymentProviderCode =
  | "airtel_money"
  | "moov_money"
  | "bank_transfer"
  | "cash_agency";

export interface LocalPaymentMethodInfo {
  code: LocalPaymentProviderCode;
  label: string;
  instructionText: string | null;
}

/**
 * Lit les instructions réelles de paiement local depuis les variables d'environnement
 * si elles sont configurées. N'invente aucun numéro de téléphone, RIB ou adresse.
 */
export function getLocalPaymentMethodsInfo(): LocalPaymentMethodInfo[] {
  return [
    {
      code: "airtel_money",
      label: "Airtel Money",
      instructionText:
        process.env.NEXT_PUBLIC_AIRTEL_MONEY_INSTRUCTIONS?.trim() || null,
    },
    {
      code: "moov_money",
      label: "Moov Money",
      instructionText:
        process.env.NEXT_PUBLIC_MOOV_MONEY_INSTRUCTIONS?.trim() || null,
    },
    {
      code: "bank_transfer",
      label: "Virement bancaire",
      instructionText:
        process.env.NEXT_PUBLIC_BANK_TRANSFER_INSTRUCTIONS?.trim() || null,
    },
    {
      code: "cash_agency",
      label: "En espèces (Cash / Agence)",
      instructionText:
        process.env.NEXT_PUBLIC_CASH_AGENCY_INSTRUCTIONS?.trim() || null,
    },
  ];
}
