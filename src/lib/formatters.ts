/**
 * Utilitaires de formatage adaptés au contexte tchadien :
 * devise FCFA (XAF), fuseau Africa/Ndjamena et indicatif +235.
 */

export function formatFcfa(amountXaf: number): string {
  const rounded = Math.round(amountXaf);
  return `${new Intl.NumberFormat("fr-FR").format(rounded)} FCFA`;
}

export function formatNdjamenaDate(date: Date | string): string {
  const parsed = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Africa/Ndjamena",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(parsed);
}

export function normalizeChadPhone(input: string): string {
  const digits = input.replace(/\D/g, "");
  if (digits.startsWith("235") && digits.length === 11) {
    return `+${digits}`;
  }
  if (digits.length === 8) {
    return `+235${digits}`;
  }
  return input.trim();
}
