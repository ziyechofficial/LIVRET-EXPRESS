export interface OfficialSupportContacts {
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  facebookUrl: string | null;
  hours: string | null;
  hasAnyContact: boolean;
}

export const OFFICIAL_COMPANY_CONTACTS = {
  phone: "+235 66 77 35 69",
  whatsapp: "+235 66 77 35 69",
  email: "livretexpress1@gmail.com",
  facebookUrl: "https://www.facebook.com/profile.php?id=61597467117914",
} as const;

/**
 * Retourne les coordonnées officielles de l'entreprise LIVRET EXPRESS
 * (appel & WhatsApp +235 66 77 35 69, e-mail livretexpress1@gmail.com,
 * page Facebook officielle), avec surcharge optionnelle par variables d'environnement.
 */
export function getOfficialSupportContacts(): OfficialSupportContacts {
  const phone =
    process.env.NEXT_PUBLIC_SUPPORT_PHONE?.trim() ||
    OFFICIAL_COMPANY_CONTACTS.phone;
  const whatsapp =
    process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP?.trim() ||
    OFFICIAL_COMPANY_CONTACTS.whatsapp;
  const email =
    process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim() ||
    OFFICIAL_COMPANY_CONTACTS.email;
  const facebookUrl =
    process.env.NEXT_PUBLIC_SUPPORT_FACEBOOK?.trim() ||
    OFFICIAL_COMPANY_CONTACTS.facebookUrl;
  const hours = process.env.NEXT_PUBLIC_SUPPORT_HOURS?.trim() || null;

  return {
    phone,
    whatsapp,
    email,
    facebookUrl,
    hours,
    hasAnyContact: Boolean(phone || whatsapp || email || facebookUrl),
  };
}
