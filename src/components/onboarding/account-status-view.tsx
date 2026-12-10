"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  FileCheck2,
  LogOut,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { signOutAction } from "@/actions/auth";
import { KycFileCapture } from "@/components/kyc/kyc-file-capture";
import { uploadPrivateKycDocument } from "@/lib/kyc/upload";
import { ROLE_LABELS_FR } from "@/lib/auth/roles";
import { formatNdjamenaDate } from "@/lib/formatters";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  kycResubmissionSchema,
  type PlanChoice,
  type PublicProfileChoice,
} from "@/schemas/kyc";
import type { Database } from "@/types/database.types";

type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];
type ApplicationRow = Database["public"]["Tables"]["partner_applications"]["Row"];
type KycDocRow = Database["public"]["Tables"]["kyc_documents"]["Row"];
type SubscriptionRow = Database["public"]["Tables"]["subscriptions"]["Row"];

interface AccountStatusViewProps {
  profile: ProfileRow | null;
  latestApplication: ApplicationRow | null;
  kycDocs: KycDocRow[];
  currentSubscription?: SubscriptionRow | null;
  userEmail: string;
}

const DOC_LABELS: Record<KycDocRow["doc_kind"], string> = {
  id_front: "Pièce d'identité — Recto",
  id_back: "Pièce d'identité — Verso",
  selfie: "Selfie de vérification",
};

function profileRoleToChoice(role: ProfileRow["role"]): PublicProfileChoice {
  if (role === "closer") return "closer";
  if (role === "courier") return "courier";
  return "merchant";
}

export function AccountStatusView({
  profile,
  latestApplication,
  kycDocs,
  currentSubscription = null,
  userEmail,
}: AccountStatusViewProps) {
  const router = useRouter();

  const effectiveChoice: PublicProfileChoice = profile
    ? profileRoleToChoice(profile.role)
    : "merchant";

  // Champs de re-soumission pré-remplis si le dossier a été refusé
  const [businessName, setBusinessName] = useState(
    latestApplication?.business_name ?? ""
  );
  const [businessCategory, setBusinessCategory] = useState(
    latestApplication?.business_category ?? ""
  );
  const [businessCity, setBusinessCity] = useState(
    latestApplication?.business_city ?? profile?.city ?? "N'Djamena"
  );
  const [businessDistrict, setBusinessDistrict] = useState(
    latestApplication?.business_district ?? profile?.district ?? ""
  );
  const [businessLandmark, setBusinessLandmark] = useState(
    latestApplication?.business_landmark ?? ""
  );
  const [intendedPlanCode, setIntendedPlanCode] = useState<PlanChoice>(
    latestApplication?.intended_plan_code === "pro" ||
      latestApplication?.intended_plan_code === "pro_max"
      ? latestApplication.intended_plan_code
      : "standard"
  );
  const [closerAvailability, setCloserAvailability] = useState(
    typeof latestApplication?.closer_availability === "object" &&
      latestApplication.closer_availability !== null &&
      "note" in latestApplication.closer_availability
      ? String((latestApplication.closer_availability as { note?: string }).note ?? "")
      : ""
  );
  const [closerExperience, setCloserExperience] = useState(
    latestApplication?.closer_experience ?? ""
  );
  const [vehicleType, setVehicleType] = useState(
    latestApplication?.vehicle_type ?? ""
  );
  const [vehiclePlate, setVehiclePlate] = useState(
    latestApplication?.vehicle_plate ?? ""
  );
  const [preferredZonesText, setPreferredZonesText] = useState(
    Array.isArray(latestApplication?.preferred_zones)
      ? (latestApplication.preferred_zones as string[]).join(", ")
      : ""
  );

  const [idFrontFile, setIdFrontFile] = useState<File | null>(null);
  const [idBackFile, setIdBackFile] = useState<File | null>(null);
  const [selfieFile, setSelfieFile] = useState<File | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleResubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);

    if (!profile) {
      setErrorMessage("Profil utilisateur introuvable.");
      return;
    }

    if (!idFrontFile || !idBackFile || !selfieFile) {
      setErrorMessage(
        "Veuillez joindre de nouveau la pièce d'identité recto, verso et le selfie."
      );
      return;
    }

    const parsed = kycResubmissionSchema.safeParse({
      profileChoice: effectiveChoice,
      fullName: profile.full_name,
      phone: profile.phone,
      city: profile.city ?? "N'Djamena",
      district: profile.district ?? businessDistrict,
      businessName,
      businessCategory,
      businessCity,
      businessDistrict,
      businessLandmark,
      intendedPlanCode:
        effectiveChoice === "merchant" ? intendedPlanCode : undefined,
      closerAvailability,
      closerExperience,
      vehicleType,
      vehiclePlate,
      preferredZonesText,
    });

    if (!parsed.success) {
      setErrorMessage(
        parsed.error.issues[0]?.message ?? "Veuillez vérifier les champs saisis."
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const draftId =
        typeof window !== "undefined" && window.crypto?.randomUUID
          ? window.crypto.randomUUID()
          : `${Date.now()}`;

      const uploadedDocs = await Promise.all([
        uploadPrivateKycDocument({
          userId: profile.id,
          submissionDraftId: draftId,
          docKind: "id_front",
          file: idFrontFile,
        }),
        uploadPrivateKycDocument({
          userId: profile.id,
          submissionDraftId: draftId,
          docKind: "id_back",
          file: idBackFile,
        }),
        uploadPrivateKycDocument({
          userId: profile.id,
          submissionDraftId: draftId,
          docKind: "selfie",
          file: selfieFile,
        }),
      ]);

      const preferredZonesArray = parsed.data.preferredZonesText
        ? parsed.data.preferredZonesText
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean)
        : [];

      const { error: rpcError } = await supabase.rpc("submit_kyc_application", {
        p_profile_choice: effectiveChoice,
        p_full_name: parsed.data.fullName,
        p_phone: parsed.data.phone,
        p_email: profile.email,
        p_city: (parsed.data.city || "N'Djamena").trim(),
        p_district: (
          parsed.data.district ||
          parsed.data.businessDistrict ||
          "N'Djamena"
        ).trim(),
        p_intended_plan_code:
          effectiveChoice === "merchant"
            ? parsed.data.intendedPlanCode ?? "standard"
            : null,
        p_business_name:
          effectiveChoice === "merchant"
            ? parsed.data.businessName ?? null
            : null,
        p_business_category:
          effectiveChoice === "merchant"
            ? parsed.data.businessCategory || null
            : null,
        p_business_city:
          effectiveChoice === "merchant"
            ? parsed.data.businessCity ?? null
            : null,
        p_business_district:
          effectiveChoice === "merchant"
            ? parsed.data.businessDistrict ?? null
            : null,
        p_business_landmark:
          effectiveChoice === "merchant"
            ? parsed.data.businessLandmark ?? null
            : null,
        p_vehicle_type:
          effectiveChoice === "courier" ? parsed.data.vehicleType || null : null,
        p_vehicle_plate:
          effectiveChoice === "courier"
            ? parsed.data.vehiclePlate || null
            : null,
        p_preferred_zones:
          effectiveChoice === "courier" ? preferredZonesArray : [],
        p_closer_availability:
          effectiveChoice === "closer" && parsed.data.closerAvailability
            ? { note: parsed.data.closerAvailability }
            : null,
        p_closer_experience:
          effectiveChoice === "closer"
            ? parsed.data.closerExperience || null
            : null,
        p_cgu_document_id: null,
        p_privacy_document_id: null,
        p_docs: uploadedDocs.map((d) => ({
          doc_kind: d.doc_kind,
          storage_path: d.storage_path,
          mime_type: d.mime_type,
          file_sha256: d.file_sha256,
        })),
      });

      if (rpcError) {
        throw new Error(rpcError.message);
      }

      setIdFrontFile(null);
      setIdBackFile(null);
      setSelfieFile(null);
      router.refresh();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Erreur lors du nouvel envoi du dossier."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!profile) {
    return (
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <h1 className="text-xl font-bold text-slate-900">
          Profil en cours d’initialisation
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Vous êtes connecté avec l’adresse <strong>{userEmail}</strong>, mais
          votre dossier d’inscription n’a pas encore été enregistré. Veuillez
          compléter votre inscription ou contacter l’équipe.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link
            href="/inscription"
            className="rounded-xl bg-brand-forest px-5 py-2.5 text-sm font-semibold text-white"
          >
            Compléter l’inscription
          </Link>
          <form action={signOutAction}>
            <button
              type="submit"
              className="rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700"
            >
              Se déconnecter
            </button>
          </form>
        </div>
      </div>
    );
  }

  const isMerchant =
    profile.role === "merchant_standard" ||
    profile.role === "merchant_pro" ||
    profile.role === "merchant_pro_max";

  const isInternal = profile.role === "direction" || profile.role === "admin";

  // Si un dossier refusé a fait l'objet d'une nouvelle soumission, on affiche "pending_review"
  const effectiveStatus =
    profile.account_status === "approved"
      ? "approved"
      : profile.account_status === "suspended"
        ? "suspended"
        : latestApplication?.status === "pending_review"
          ? "pending_review"
          : latestApplication?.status === "rejected" ||
              profile.account_status === "rejected"
            ? "rejected"
            : "pending_review";

  return (
    <div className="space-y-6">
      {/* En-tête identité du compte */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            {ROLE_LABELS_FR[profile.role]}
          </p>
          <h1 className="mt-1 text-xl font-bold text-slate-900">
            {profile.full_name}
          </h1>
          <p className="text-sm text-slate-600">
            {profile.email} • {profile.phone}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => router.refresh()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Actualiser
          </button>
          <form action={signOutAction}>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              Déconnexion
            </button>
          </form>
        </div>
      </div>

      {/* ÉTAT 1 : DOSSIER EN ATTENTE */}
      {effectiveStatus === "pending_review" && (
        <section className="rounded-3xl border border-orange-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-orange-soft text-brand-orange">
              <Clock className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                Dossier en cours de vérification
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">
                Votre dossier d’identité (soumission n°
                {latestApplication?.submission_number ?? 1}) a bien été reçu et
                est en cours de vérification par notre équipe. Aucun paiement ni
                accès aux commandes n’est possible tant que votre dossier n’est pas
                approuvé.
              </p>
            </div>
          </div>

          {kycDocs.length > 0 && (
            <div className="mt-6 rounded-2xl bg-brand-surface p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Pièces enregistrées dans l’espace privé
              </p>
              <ul className="mt-2.5 space-y-2 text-sm text-slate-700">
                {kycDocs.map((doc) => (
                  <li
                    key={doc.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3.5 py-2.5"
                  >
                    <span className="font-medium">
                      {DOC_LABELS[doc.doc_kind]}
                    </span>
                    <span className="text-xs text-slate-500">
                      Reçue le {formatNdjamenaDate(doc.uploaded_at)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* ÉTAT 2 : DOSSIER REFUSÉ + RE-SOUMISSION */}
      {effectiveStatus === "rejected" && (
        <div className="space-y-6">
          <section className="rounded-3xl border border-red-200 bg-red-50 p-6 shadow-sm">
            <div className="flex items-start gap-3">
              <XCircle className="mt-0.5 h-6 w-6 shrink-0 text-red-600" />
              <div>
                <h2 className="text-lg font-bold text-red-900">
                  Dossier refusé lors de la vérification
                </h2>
                <p className="mt-1 text-sm text-red-800">
                  <strong>Motif indiqué :</strong>{" "}
                  {latestApplication?.rejection_reason ??
                    "Veuillez vérifier vos pièces d'identité et informations."}
                </p>
              </div>
            </div>
          </section>

          <form
            onSubmit={handleResubmit}
            className="space-y-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
          >
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                Corriger et soumettre à nouveau mon dossier
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                Mettez à jour vos informations si nécessaire et téléversez de
                nouvelles pièces lisibles vers l’espace privé.
              </p>
            </div>

            {effectiveChoice === "merchant" && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-800">
                    Nom de la boutique *
                  </label>
                  <input
                    type="text"
                    required
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand-forest"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-800">
                    Catégorie (optionnel)
                  </label>
                  <input
                    type="text"
                    value={businessCategory}
                    onChange={(e) => setBusinessCategory(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand-forest"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-800">
                    Ville de la boutique *
                  </label>
                  <input
                    type="text"
                    required
                    value={businessCity}
                    onChange={(e) => setBusinessCity(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand-forest"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-800">
                    Quartier de la boutique *
                  </label>
                  <input
                    type="text"
                    required
                    value={businessDistrict}
                    onChange={(e) => setBusinessDistrict(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand-forest"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-sm font-medium text-slate-800">
                    Point de repère *
                  </label>
                  <input
                    type="text"
                    required
                    value={businessLandmark}
                    onChange={(e) => setBusinessLandmark(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand-forest"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-800">
                    Forfait envisagé (indicatif)
                  </label>
                  <select
                    value={intendedPlanCode}
                    onChange={(e) =>
                      setIntendedPlanCode(e.target.value as PlanChoice)
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-brand-forest"
                  >
                    <option value="standard">Standard — 7 500 FCFA/mois</option>
                    <option value="pro">PRO — 12 500 FCFA/mois</option>
                    <option value="pro_max">
                      PRO MAX — 17 500 FCFA/mois
                    </option>
                  </select>
                </div>
              </div>
            )}

            {effectiveChoice === "closer" && (
              <div className="grid gap-4">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-800">
                    Disponibilités horaires (optionnel)
                  </label>
                  <input
                    type="text"
                    value={closerAvailability}
                    onChange={(e) => setCloserAvailability(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand-forest"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-800">
                    Expérience (optionnel)
                  </label>
                  <textarea
                    rows={2}
                    value={closerExperience}
                    onChange={(e) => setCloserExperience(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand-forest"
                  />
                </div>
              </div>
            )}

            {effectiveChoice === "courier" && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-800">
                    Type d’engin (optionnel)
                  </label>
                  <input
                    type="text"
                    value={vehicleType}
                    onChange={(e) => setVehicleType(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand-forest"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-800">
                    Immatriculation (optionnel)
                  </label>
                  <input
                    type="text"
                    value={vehiclePlate}
                    onChange={(e) => setVehiclePlate(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand-forest"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-sm font-medium text-slate-800">
                    Zones préférées (optionnel)
                  </label>
                  <input
                    type="text"
                    value={preferredZonesText}
                    onChange={(e) => setPreferredZonesText(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand-forest"
                  />
                </div>
              </div>
            )}

            <div className="space-y-4">
              <KycFileCapture
                kind="id_front"
                label="Nouvelle pièce d'identité — Recto"
                description="Document lisible et complet."
                file={idFrontFile}
                onChange={setIdFrontFile}
              />
              <KycFileCapture
                kind="id_back"
                label="Nouvelle pièce d'identité — Verso"
                description="Face arrière du document."
                file={idBackFile}
                onChange={setIdBackFile}
              />
              <KycFileCapture
                kind="selfie"
                label="Nouveau selfie de vérification"
                description="Photo claire du visage."
                file={selfieFile}
                onChange={setSelfieFile}
              />
            </div>

            {errorMessage && (
              <p
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {errorMessage}
              </p>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-brand-forest px-6 py-3 text-sm font-semibold text-white transition hover:bg-brand-forest-dark disabled:opacity-50"
            >
              <FileCheck2 className="h-4 w-4" />
              {isSubmitting
                ? "Envoi en cours..."
                : "Soumettre à nouveau mon dossier"}
            </button>
          </form>
        </div>
      )}

      {/* ÉTAT 3 : DOSSIER APPROUVÉ */}
      {effectiveStatus === "approved" && (
        <section className="rounded-3xl border border-emerald-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-emerald-soft text-brand-forest">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <div className="space-y-2">
              <h2 className="text-xl font-bold text-slate-900">
                Dossier d&apos;inscription approuvé
              </h2>
              {isMerchant && (
                <>
                  <p className="text-sm text-slate-600">
                    Votre identité a été validée par notre équipe. Vous pouvez
                    désormais procéder au{" "}
                    <strong>
                      choix définitif de votre forfait (Standard 7 500 FCFA,
                      PRO 12 500 FCFA ou PRO MAX 17 500 FCFA) et au paiement
                    </strong>{" "}
                    pour activer votre espace commerçant.
                  </p>
                  <div className="flex flex-wrap gap-3 pt-2">
                    {currentSubscription?.status === "pending_initial_payment" ? (
                      <Link
                        href="/abonnement/paiement"
                        className="inline-flex items-center rounded-xl bg-brand-orange px-5 py-2.5 text-sm font-semibold text-white hover:bg-amber-600"
                      >
                        Reprendre mon paiement d’abonnement
                      </Link>
                    ) : currentSubscription?.status === "active" ? (
                      <Link
                        href="/commercant"
                        className="inline-flex items-center rounded-xl bg-brand-forest px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-forest-dark"
                      >
                        Accéder à mon espace commerçant
                      </Link>
                    ) : (
                      <Link
                        href="/abonnement/selection"
                        className="inline-flex items-center rounded-xl bg-brand-forest px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-forest-dark"
                      >
                        Choisir mon forfait et payer
                      </Link>
                    )}
                  </div>
                </>
              )}
              {!isMerchant && !isInternal && (
                <>
                  <p className="text-sm text-slate-600">
                    Votre dossier {ROLE_LABELS_FR[profile.role]} est approuvé.
                  </p>
                  <div className="pt-2">
                    <Link
                      href={profile.role === "closer" ? "/closer" : "/livreur"}
                      className="inline-flex items-center rounded-xl bg-brand-forest px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-forest-dark"
                    >
                      Accéder à mon espace {ROLE_LABELS_FR[profile.role]}
                    </Link>
                  </div>
                </>
              )}
              {isInternal && (
                <div className="pt-2">
                  <Link
                    href={profile.role === "direction" ? "/direction" : "/admin"}
                    className="inline-flex items-center rounded-xl bg-brand-forest px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-forest-dark"
                  >
                    Ouvrir mon espace {ROLE_LABELS_FR[profile.role]}
                  </Link>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* ÉTAT 4 : COMPTE SUSPENDU */}
      {effectiveStatus === "suspended" && (
        <section className="rounded-3xl border border-slate-300 bg-white p-6 shadow-sm">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-red-600" />
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Compte suspendu
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Votre compte est actuellement suspendu. Contactez
                l’administration LIVRET EXPRESS pour plus d’informations.
              </p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
