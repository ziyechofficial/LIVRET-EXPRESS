"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Banknote,
  Check,
  CheckCircle2,
  CreditCard,
  Crown,
  Eye,
  EyeOff,
  FileCheck2,
  Headphones,
  Home,
  Info,
  Lock,
  LogOut,
  MailCheck,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  Smartphone,
  Store,
  Truck,
  User,
  UserCheck,
  Wallet,
  X,
} from "lucide-react";
import { registerPartnerAccountAction } from "@/actions/onboarding";
import { KycLiveCameraCapture } from "@/components/kyc/kyc-live-camera-capture";
import {
  FullLegalReaderModal,
  ProfileConditionsAcceptance,
} from "@/components/legal/profile-conditions-acceptance";
import {
  CHECKBOX_CGU_LABEL,
  CHECKBOX_PRIVACY_LABEL,
  OFFICIAL_CGU_VERSION,
  OFFICIAL_PRIVACY_VERSION,
} from "@/lib/kyc/official-cgu";
import { uploadPrivateKycDocument } from "@/lib/kyc/upload";
import type { LocalPaymentMethodInfo } from "@/lib/payments/local-instructions";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  accountCreationStepSchema,
  legalConsentsSchema,
  profileDetailsStepSchema,
  strongPasswordSchema,
  type IdDocumentType,
  type OnboardingPaymentProvider,
  type PlanChoice,
  type PublicProfileChoice,
} from "@/schemas/kyc";
import type { Database, KycDocKind } from "@/types/database.types";

type LegalDocRow = Database["public"]["Tables"]["legal_documents"]["Row"];
type GeoZoneRow = Pick<
  Database["public"]["Tables"]["geo_zones"]["Row"],
  "id" | "region" | "city" | "district" | "is_active"
>;
type PlanRow = Database["public"]["Tables"]["subscription_plans"]["Row"];

interface AuthenticatedApplicant {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  profileChoice: PublicProfileChoice;
}

interface RegistrationWizardProps {
  supabaseConfigured: boolean;
  cguDoc: LegalDocRow | null;
  privacyDoc: LegalDocRow | null;
  geoZones: GeoZoneRow[];
  plans?: PlanRow[];
  localPaymentMethods?: LocalPaymentMethodInfo[];
  stripeConfigured?: boolean;
  existingUser?: AuthenticatedApplicant | null;
  initialProfile?: PublicProfileChoice | null;
  initialPlan?: PlanChoice;
}

interface UploadedDocRef {
  doc_kind: KycDocKind;
  storage_path: string;
  mime_type: string;
  file_sha256: string | null;
}

const PROFILE_CARDS: Array<{
  id: PublicProfileChoice;
  title: string;
  subtitle: string;
  badgeLabel: string;
  icon: typeof Store;
  iconBg: string;
  iconColor: string;
}> = [
  {
    id: "merchant",
    title: "Commerçant",
    subtitle: "Gérez votre boutique et vos commandes",
    badgeLabel: "Inscription — Commerçant",
    icon: Store,
    iconBg: "bg-[#FFF3CC]",
    iconColor: "text-[#071124]",
  },
  {
    id: "courier",
    title: "Livreur",
    subtitle: "Effectuez les livraisons",
    badgeLabel: "Inscription — Livreur",
    icon: Truck,
    iconBg: "bg-slate-100",
    iconColor: "text-[#071124]",
  },
  {
    id: "closer",
    title: "Closer (Téléopérateur)",
    subtitle: "Confirmez les commandes des clients",
    badgeLabel: "Inscription — Closer",
    icon: Headphones,
    iconBg: "bg-slate-100",
    iconColor: "text-[#071124]",
  },
  {
    id: "courier_closer",
    title: "Livreur & Closer (Interface fusionnée)",
    subtitle: "Cumulez livraisons et confirmation Closer avec le même e-mail",
    badgeLabel: "Inscription — Livreur & Closer",
    icon: UserCheck,
    iconBg: "bg-[#FFF3CC]",
    iconColor: "text-[#071124]",
  },
];

const FALLBACK_PLANS: Array<{
  code: PlanChoice;
  name: string;
  priceXaf: number;
  bullets: string[];
}> = [
  {
    code: "standard",
    name: "Standard",
    priceXaf: 7500,
    bullets: ["1 seule boutique", "Saisie manuelle des commandes"],
  },
  {
    code: "pro",
    name: "PRO",
    priceXaf: 12500,
    bullets: [
      "Jusqu'à 3 boutiques",
      "Intégration Shopify et YouCan",
      "Suivi détaillé des commandes",
    ],
  },
  {
    code: "pro_max",
    name: "PRO MAX",
    priceXaf: 17500,
    bullets: [
      "Boutiques illimitées",
      "Gestion avancée des stocks",
      "Entrepôts et emplacements",
    ],
  },
];

const STEP_LABELS: Record<1 | 2 | 3 | 4, string> = {
  1: "Informations personnelles & sécurité",
  2: "Vérification d'identité (caméra)",
  3: "Photo (Selfie en direct)",
  4: "Finalisation de la demande",
};

function splitFullName(fullName: string): {
  lastName: string;
  firstName: string;
} {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { lastName: "", firstName: "" };
  if (parts.length === 1) return { lastName: parts[0], firstName: "" };
  return { lastName: parts[0], firstName: parts.slice(1).join(" ") };
}

function formatXaf(amount: number): string {
  return `${new Intl.NumberFormat("fr-FR").format(amount).replace(/\u202f/g, " ")} FCFA`;
}

export function RegistrationWizard({
  supabaseConfigured,
  cguDoc,
  privacyDoc,
  geoZones,
  plans = [],
  localPaymentMethods = [],
  stripeConfigured = false,
  existingUser = null,
  initialProfile = null,
  initialPlan = "standard",
}: RegistrationWizardProps) {
  const initialNames = splitFullName(existingUser?.fullName ?? "");

  const [activeUser, setActiveUser] = useState<AuthenticatedApplicant | null>(
    existingUser
  );

  // Étape 0 = Choix du profil (toujours affichée en premier),
  // 1 = Infos + Mot de passe + Conditions,
  // 2 = Pièces d'identité (caméra), 3 = Selfie (caméra), 4 = Abonnement / Envoi
  const [step, setStep] = useState<0 | 1 | 2 | 3 | 4>(0);

  const [profileChoice, setProfileChoice] =
    useState<PublicProfileChoice | null>(
      existingUser?.profileChoice ?? initialProfile ?? null
    );

  // Informations personnelles + sécurité
  const [lastName, setLastName] = useState(initialNames.lastName);
  const [firstName, setFirstName] = useState(initialNames.firstName);
  const [phone, setPhone] = useState(existingUser?.phone ?? "");
  const [email, setEmail] = useState(existingUser?.email ?? "");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Boutique (Commerçant : seul le nom est obligatoire ; adresse/quartier facultatifs)
  const [businessName, setBusinessName] = useState("");
  const [businessCategory, setBusinessCategory] = useState("");
  const [businessCity, setBusinessCity] = useState("N'Djamena");
  const [businessDistrict, setBusinessDistrict] = useState("");
  const [businessLandmark, setBusinessLandmark] = useState("");
  const [intendedPlanCode, setIntendedPlanCode] =
    useState<PlanChoice>(initialPlan);
  const [intendedPaymentProvider, setIntendedPaymentProvider] =
    useState<OnboardingPaymentProvider>("airtel_money");
  const [intendedPaymentReference, setIntendedPaymentReference] = useState("");
  const [paymentWindowOpen, setPaymentWindowOpen] = useState(false);
  const [paymentMethodConfirmed, setPaymentMethodConfirmed] = useState(false);

  // Localisation générale optionnelle
  const [city] = useState("N'Djamena");
  const [district, setDistrict] = useState("");

  // Closer / Livreur (optionnels)
  const [closerAvailability, setCloserAvailability] = useState("");
  const [closerExperience, setCloserExperience] = useState("");
  const [vehicleType, setVehicleType] = useState("");
  const [vehiclePlate, setVehiclePlate] = useState("");
  const [preferredZonesText, setPreferredZonesText] = useState("");

  // Conditions générales & politique de confidentialité scopées au profil
  const [acceptCgu, setAcceptCgu] = useState(false);
  const [acceptPrivacy, setAcceptPrivacy] = useState(false);
  const [openLegalMode, setOpenLegalMode] = useState<"cgu" | "privacy" | null>(
    null
  );

  // Étape 2 & 3 — Pièces capturées uniquement en direct via caméra
  const [idDocType, setIdDocType] = useState<IdDocumentType>("nni");
  const [idFrontFile, setIdFrontFile] = useState<File | null>(null);
  const [idBackFile, setIdBackFile] = useState<File | null>(null);
  const [selfieFile, setSelfieFile] = useState<File | null>(null);
  const [uploadedRefsByFileKey, setUploadedRefsByFileKey] = useState<
    Partial<Record<KycDocKind, { signature: string; ref: UploadedDocRef }>>
  >({});

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pendingCredentials, setPendingCredentials] = useState<{
    email: string;
    password: string;
  } | null>(null);
  const [emailConfirmRequiredBanner, setEmailConfirmRequiredBanner] =
    useState(false);
  const [emailOtpCode, setEmailOtpCode] = useState("");
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [isCheckingConfirmation, setIsCheckingConfirmation] = useState(false);
  const [isResendingEmail, setIsResendingEmail] = useState(false);
  const [existingAccountRecoveryEmail, setExistingAccountRecoveryEmail] =
    useState<string | null>(null);
  const [recoveryOtpCode, setRecoveryOtpCode] = useState("");
  const [recoveryOtpSent, setRecoveryOtpSent] = useState(false);
  const [isSendingRecoveryOtp, setIsSendingRecoveryOtp] = useState(false);
  const [isVerifyingRecoveryOtp, setIsVerifyingRecoveryOtp] = useState(false);
  const [recoveryFeedbackMsg, setRecoveryFeedbackMsg] = useState<string | null>(
    null
  );
  const [resendSuccessMsg, setResendSuccessMsg] = useState<string | null>(null);
  const [resendCooldownSec, setResendCooldownSec] = useState(0);
  const [submittedSuccess, setSubmittedSuccess] = useState(false);

  useEffect(() => {
    if (resendCooldownSec <= 0) return;
    const timer = window.setTimeout(() => {
      setResendCooldownSec((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [resendCooldownSec]);
  const [isCreatingAccount, setIsCreatingAccount] = useState(false);
  const [isSubmittingDossier, setIsSubmittingDossier] = useState(false);

  const uniqueDistricts = Array.from(
    new Set(geoZones.map((z) => z.district))
  ).sort((a, b) => a.localeCompare(b, "fr"));

  const resolvedProfile: PublicProfileChoice = profileChoice ?? "merchant";
  const activeProfileMeta =
    PROFILE_CARDS.find((c) => c.id === resolvedProfile) ?? PROFILE_CARDS[0];
  const ActiveProfileIcon = activeProfileMeta.icon;

  const resolvedPlans = FALLBACK_PLANS.map((fallback) => {
    const dbMatch = plans.find((p) => p.code === fallback.code);
    return {
      code: fallback.code,
      name: dbMatch?.name ?? fallback.name,
      priceXaf: dbMatch?.monthly_price_xaf ?? fallback.priceXaf,
      bullets: fallback.bullets,
    };
  });

  const activePlan =
    resolvedPlans.find((p) => p.code === intendedPlanCode) ?? resolvedPlans[0];

  const paymentMethodLabel = (code: OnboardingPaymentProvider): string => {
    switch (code) {
      case "airtel_money":
        return "Mobile Money — Airtel Money";
      case "moov_money":
        return "Mobile Money — Moov Money";
      case "cash_agency":
        return "En espèces (Cash / Agence)";
      case "stripe":
        return "Carte bancaire (Stripe)";
    }
  };

  // Critères mot de passe en direct
  const passwordHasMinLen = password.length >= 8;
  const passwordHasLetter = /[A-Za-zÀ-ÿ]/.test(password);
  const passwordHasDigit = /[0-9]/.test(password);
  const passwordMatches =
    confirmPassword.length > 0 && password === confirmPassword;

  const normalizedEmailInput = email.trim().toLowerCase();
  const isSameExistingUser = Boolean(
    activeUser && normalizedEmailInput === activeUser.email.trim().toLowerCase()
  );
  const requiresPasswordInput = !isSameExistingUser;
  const awaitingEmailVerification = Boolean(
    emailConfirmRequiredBanner && !activeUser && pendingCredentials
  );

  const translateAuthError = (rawMessage: string): string => {
    if (/invalid\s*login\s*credentials/i.test(rawMessage)) {
      return "E-mail non confirmé ou mot de passe incorrect pour ce compte. Saisissez le code de confirmation reçu par e-mail, ou revenez à l'étape 1 pour vérifier votre adresse e-mail et votre mot de passe.";
    }
    if (/email\s*not\s*confirmed/i.test(rawMessage)) {
      return "Votre adresse e-mail n'est pas encore confirmée. Saisissez le code reçu par e-mail (ou ouvrez le lien reçu dans votre boîte mail / spams).";
    }
    if (/rate\s*limit|too\s*many|over_email_send_rate_limit/i.test(rawMessage)) {
      return "Le serveur d'envoi d'e-mails est temporairement saturé ou limité (trop de tentatives récentes ou service SMTP Supabase restreint). Patientez 60 secondes avant de réessayer, vérifiez l'orthographe de votre adresse e-mail et vos spams.";
    }
    if (/error\s*sending\s*(confirmation|recovery|magic)\s*email|smtp|bounce/i.test(rawMessage)) {
      return "Impossible d'envoyer l'e-mail de confirmation depuis le serveur actuel. Vérifiez votre adresse e-mail ou réessayez après configuration du SMTP LIVRET EXPRESS.";
    }
    if (/otp|token.*expired|invalid.*token/i.test(rawMessage)) {
      return "Code de confirmation invalide ou expiré. Cliquez sur « Renvoyer » pour en recevoir un nouveau.";
    }
    return rawMessage;
  };

  const fullNameCombined = `${lastName.trim()} ${firstName.trim()}`.trim();
  const canSubmitDossier =
    Boolean(activeUser) &&
    supabaseConfigured &&
    Boolean(cguDoc) &&
    Boolean(privacyDoc);

  const handleStep1Continue = async () => {
    setErrorMessage(null);
    setResendSuccessMsg(null);
    setExistingAccountRecoveryEmail(null);
    setRecoveryFeedbackMsg(null);

    if (!profileChoice) {
      setErrorMessage("Veuillez d'abord choisir votre profil.");
      setStep(0);
      return;
    }

    const effectiveEmail = isSameExistingUser && activeUser
      ? activeUser.email
      : normalizedEmailInput;

    const parsedDetails = profileDetailsStepSchema.safeParse({
      profileChoice,
      fullName: fullNameCombined,
      phone,
      email: effectiveEmail,
      city,
      district: district.trim(),
      businessName,
      businessCategory,
      businessCity,
      businessDistrict,
      businessLandmark,
      intendedPlanCode:
        profileChoice === "merchant" ? intendedPlanCode : undefined,
      closerAvailability,
      closerExperience,
      vehicleType,
      vehiclePlate,
      preferredZonesText,
    });

    if (requiresPasswordInput) {
      const parsedAccount = accountCreationStepSchema.safeParse({
        profileChoice,
        lastName,
        firstName,
        phone,
        email: normalizedEmailInput,
        district: district.trim(),
        password,
        confirmPassword,
        businessName,
      });

      if (!parsedAccount.success) {
        setErrorMessage(
          parsedAccount.error.issues[0]?.message ??
            "Veuillez vérifier vos informations personnelles et votre mot de passe."
        );
        return;
      }
    } else {
      if (!parsedDetails.success) {
        setErrorMessage(
          parsedDetails.error.issues[0]?.message ??
            "Veuillez vérifier vos informations."
        );
        return;
      }

      if (password.length > 0 || confirmPassword.length > 0) {
        const pwdCheck = strongPasswordSchema.safeParse(password);
        if (!pwdCheck.success) {
          setErrorMessage(
            pwdCheck.error.issues[0]?.message ??
              "Le mot de passe ne respecte pas les critères requis."
          );
          return;
        }
        if (password !== confirmPassword) {
          setErrorMessage("Les mots de passe ne correspondent pas.");
          return;
        }
      }
    }

    if (!acceptCgu) {
      setErrorMessage(
        "Veuillez cocher la case : « J'ai lu et j'accepte les conditions générales d'utilisation et d'engagement applicables à mon profil. »"
      );
      return;
    }

    if (!acceptPrivacy) {
      setErrorMessage(
        "Veuillez cocher la case : « J'ai lu et j'accepte la politique de confidentialité de LIVRET EXPRESS. »"
      );
      return;
    }

    if (!supabaseConfigured) {
      setErrorMessage(
        "Création de compte indisponible : la connexion au service d'inscription n'est pas encore configurée."
      );
      return;
    }

    setIsCreatingAccount(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const emailRedirectTo =
        typeof window !== "undefined"
          ? `${window.location.origin}/auth/callback?next=/inscription`
          : undefined;
      const cleanPhone = parsedDetails.success
        ? parsedDetails.data.phone
        : phone.trim();

      if (requiresPasswordInput) {
        if (activeUser) {
          await supabase.auth.signOut();
          setActiveUser(null);
        }

        // Tente d'abord la création serveur confirmée (soumission directe sans lien e-mail)
        const serverReg = await registerPartnerAccountAction({
          profileChoice,
          fullName: fullNameCombined,
          phone: cleanPhone,
          email: normalizedEmailInput,
          password,
        });

        if (serverReg.ok || serverReg.alreadyExists) {
          const { data: signInData, error: signInError } =
            await supabase.auth.signInWithPassword({
              email: normalizedEmailInput,
              password,
            });

          if (signInData.session && signInData.user) {
            const { error: provisionalError } = await supabase.rpc(
              "ensure_provisional_partner_profile",
              {
                p_profile_choice: profileChoice,
                p_full_name: fullNameCombined,
                p_phone: cleanPhone,
                p_email: normalizedEmailInput,
              }
            );
            if (provisionalError) {
              throw new Error(provisionalError.message);
            }
            setActiveUser({
              id: signInData.user.id,
              email: normalizedEmailInput,
              fullName: fullNameCombined,
              phone: cleanPhone,
              profileChoice,
            });
            setPendingCredentials(null);
            setEmailConfirmRequiredBanner(false);
            setStep(2);
            return;
          }

          if (
            serverReg.alreadyExists &&
            signInError &&
            !/email\s*not\s*confirmed/i.test(signInError.message)
          ) {
            setExistingAccountRecoveryEmail(normalizedEmailInput);
            throw new Error(
              "Un compte existe déjà avec cette adresse e-mail. Saisissez le mot de passe initialement choisi, ou débloquez la reprise ci-dessous avec un code envoyé sur votre e-mail."
            );
          }
        } else if (!serverReg.serviceUnconfigured && serverReg.error) {
          throw new Error(serverReg.error);
        }

        const { data: signUpData, error: signUpError } =
          await supabase.auth.signUp({
            email: normalizedEmailInput,
            password,
            options: {
              emailRedirectTo,
              data: {
                full_name: fullNameCombined,
                phone: cleanPhone,
                profile_choice: profileChoice,
              },
            },
          });

        const isAlreadyRegistered =
          (signUpError &&
            /already\s*(registered|exists)/i.test(signUpError.message)) ||
          (!signUpError &&
            signUpData.user &&
            Array.isArray(signUpData.user.identities) &&
            signUpData.user.identities.length === 0);

        if (isAlreadyRegistered) {
          const { data: signInData, error: signInError } =
            await supabase.auth.signInWithPassword({
              email: normalizedEmailInput,
              password,
            });

          if (signInData.session && signInData.user) {
            const { error: provisionalError } = await supabase.rpc(
              "ensure_provisional_partner_profile",
              {
                p_profile_choice: profileChoice,
                p_full_name: fullNameCombined,
                p_phone: cleanPhone,
                p_email: normalizedEmailInput,
              }
            );
            if (provisionalError) {
              throw new Error(provisionalError.message);
            }
            setActiveUser({
              id: signInData.user.id,
              email: normalizedEmailInput,
              fullName: fullNameCombined,
              phone: cleanPhone,
              profileChoice,
            });
            setPendingCredentials(null);
            setEmailConfirmRequiredBanner(false);
            setStep(2);
            return;
          }

          if (
            signInError &&
            /email\s*not\s*confirmed/i.test(signInError.message)
          ) {
            setPendingCredentials({
              email: normalizedEmailInput,
              password,
            });
            setEmailConfirmRequiredBanner(true);
            setStep(2);
            return;
          }

          setExistingAccountRecoveryEmail(normalizedEmailInput);
          throw new Error(
            "Un compte existe déjà avec cette adresse e-mail (ex. : inscription précédente non terminée). Vous pouvez reprendre votre dossier ci-dessous avec un code envoyé par e-mail ou réinitialiser votre mot de passe."
          );
        }

        if (signUpError || !signUpData.user) {
          if (signUpError && /rate\s*limit/i.test(signUpError.message)) {
            throw new Error(
              "Trop de tentatives récentes pour cette adresse. Patientez quelques instants avant de réessayer."
            );
          }
          throw new Error(
            signUpError?.message ?? "Impossible de créer votre compte."
          );
        }

        if (signUpData.session) {
          const { error: provisionalError } = await supabase.rpc(
            "ensure_provisional_partner_profile",
            {
              p_profile_choice: profileChoice,
              p_full_name: fullNameCombined,
              p_phone: cleanPhone,
              p_email: normalizedEmailInput,
            }
          );

          if (provisionalError) {
            throw new Error(provisionalError.message);
          }

          setActiveUser({
            id: signUpData.user.id,
            email: normalizedEmailInput,
            fullName: fullNameCombined,
            phone: cleanPhone,
            profileChoice,
          });
          setPendingCredentials(null);
          setEmailConfirmRequiredBanner(false);
        } else {
          // Confirmation e-mail en attente sur le projet Auth
          setPendingCredentials({
            email: normalizedEmailInput,
            password,
          });
          setEmailConfirmRequiredBanner(true);
        }
      } else if (activeUser && parsedDetails.success) {
        if (password.length > 0) {
          const { error: pwdError } = await supabase.auth.updateUser({
            password,
          });
          if (pwdError) {
            throw new Error(pwdError.message);
          }
          setPassword("");
          setConfirmPassword("");
        }

        const { error: provisionalError } = await supabase.rpc(
          "ensure_provisional_partner_profile",
          {
            p_profile_choice: parsedDetails.data.profileChoice,
            p_full_name: parsedDetails.data.fullName,
            p_phone: parsedDetails.data.phone,
            p_email: parsedDetails.data.email,
          }
        );
        if (provisionalError) {
          throw new Error(provisionalError.message);
        }
      }

      setStep(2);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? translateAuthError(err.message)
          : "Une erreur est survenue lors de l'enregistrement."
      );
    } finally {
      setIsCreatingAccount(false);
    }
  };

  const handleStep2Continue = () => {
    setErrorMessage(null);
    if (idDocType === "passport") {
      if (!idFrontFile) {
        setErrorMessage(
          "Veuillez filmer en direct la page d'identité (photo et numéro) de votre passeport avant de continuer."
        );
        return;
      }
    } else if (!idFrontFile || !idBackFile) {
      setErrorMessage(
        "Veuillez filmer en direct le recto ET le verso de votre NNI avant de continuer."
      );
      return;
    }
    setStep(3);
  };

  const handleStep3Continue = () => {
    setErrorMessage(null);
    if (!selfieFile) {
      setErrorMessage(
        "Veuillez prendre votre selfie en direct devant la caméra avant de continuer."
      );
      return;
    }
    setStep(4);
  };

  const fileSignature = (f: File) => `${f.name}:${f.size}:${f.lastModified}`;

  const handleSendRecoveryOtp = async () => {
    if (
      !existingAccountRecoveryEmail ||
      !supabaseConfigured ||
      resendCooldownSec > 0
    ) {
      return;
    }
    setErrorMessage(null);
    setRecoveryFeedbackMsg(null);
    setIsSendingRecoveryOtp(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.signInWithOtp({
        email: existingAccountRecoveryEmail,
        options: {
          shouldCreateUser: false,
          emailRedirectTo:
            typeof window !== "undefined"
              ? `${window.location.origin}/auth/callback?next=/inscription`
              : undefined,
        },
      });
      if (error) {
        if (/rate\s*limit|too\s*many|over_email_send_rate_limit/i.test(error.message)) {
          setResendCooldownSec(60);
        }
        throw new Error(translateAuthError(error.message));
      }
      setRecoveryOtpSent(true);
      setResendCooldownSec(60);
      setRecoveryFeedbackMsg(
        `Un code de reprise vient d'être envoyé à ${existingAccountRecoveryEmail}. Saisissez-le ci-dessous pour continuer votre inscription.`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? translateAuthError(err.message)
          : "Impossible d'envoyer le code de reprise."
      );
    } finally {
      setIsSendingRecoveryOtp(false);
    }
  };

  const handleVerifyRecoveryOtp = async () => {
    if (!existingAccountRecoveryEmail || !supabaseConfigured) return;
    const cleanCode = recoveryOtpCode.replace(/\s+/g, "").trim();
    if (cleanCode.length < 6) {
      setErrorMessage(
        "Veuillez saisir le code complet (6 à 8 chiffres) reçu par e-mail."
      );
      return;
    }

    setErrorMessage(null);
    setRecoveryFeedbackMsg(null);
    setIsVerifyingRecoveryOtp(true);
    try {
      const supabase = createSupabaseBrowserClient();
      let sessionUser = null;

      const emailRes = await supabase.auth.verifyOtp({
        email: existingAccountRecoveryEmail,
        token: cleanCode,
        type: "email",
      });
      if (emailRes.data.user && emailRes.data.session) {
        sessionUser = emailRes.data.user;
      } else {
        const signupRes = await supabase.auth.verifyOtp({
          email: existingAccountRecoveryEmail,
          token: cleanCode,
          type: "signup",
        });
        if (signupRes.data.user && signupRes.data.session) {
          sessionUser = signupRes.data.user;
        } else {
          const errMsg =
            signupRes.error?.message ||
            emailRes.error?.message ||
            "Code invalide ou expiré.";
          throw new Error(translateAuthError(errMsg));
        }
      }

      if (password.length >= 8) {
        await supabase.auth.updateUser({ password });
      }

      const { error: provisionalError } = await supabase.rpc(
        "ensure_provisional_partner_profile",
        {
          p_profile_choice: resolvedProfile,
          p_full_name: fullNameCombined,
          p_phone: phone.trim(),
          p_email: existingAccountRecoveryEmail,
        }
      );
      if (provisionalError) {
        throw new Error(provisionalError.message);
      }

      setActiveUser({
        id: sessionUser.id,
        email: existingAccountRecoveryEmail,
        fullName: fullNameCombined,
        phone: phone.trim(),
        profileChoice: resolvedProfile,
      });
      setExistingAccountRecoveryEmail(null);
      setPendingCredentials(null);
      setEmailConfirmRequiredBanner(false);
      setRecoveryOtpCode("");
      setStep(2);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? translateAuthError(err.message)
          : "Impossible de valider ce code."
      );
    } finally {
      setIsVerifyingRecoveryOtp(false);
    }
  };

  const handleVerifyEmailOtp = async () => {
    if (!pendingCredentials || !supabaseConfigured) return;
    const cleanCode = emailOtpCode.replace(/\s+/g, "").trim();
    if (cleanCode.length < 6) {
      setErrorMessage(
        "Veuillez saisir le code de confirmation complet reçu par e-mail (6 à 8 chiffres)."
      );
      return;
    }

    setErrorMessage(null);
    setResendSuccessMsg(null);
    setIsVerifyingOtp(true);
    try {
      const supabase = createSupabaseBrowserClient();
      let verifiedSessionUser = null;

      const signupRes = await supabase.auth.verifyOtp({
        email: pendingCredentials.email,
        token: cleanCode,
        type: "signup",
      });

      if (signupRes.data.user && signupRes.data.session) {
        verifiedSessionUser = signupRes.data.user;
      } else {
        const emailRes = await supabase.auth.verifyOtp({
          email: pendingCredentials.email,
          token: cleanCode,
          type: "email",
        });
        if (emailRes.data.user && emailRes.data.session) {
          verifiedSessionUser = emailRes.data.user;
        } else {
          const errMsg =
            emailRes.error?.message ||
            signupRes.error?.message ||
            "Code invalide ou expiré.";
          throw new Error(translateAuthError(errMsg));
        }
      }

      const { error: provisionalError } = await supabase.rpc(
        "ensure_provisional_partner_profile",
        {
          p_profile_choice: resolvedProfile,
          p_full_name: fullNameCombined,
          p_phone: phone.trim(),
          p_email: pendingCredentials.email,
        }
      );
      if (provisionalError) {
        throw new Error(provisionalError.message);
      }

      setActiveUser({
        id: verifiedSessionUser.id,
        email: pendingCredentials.email,
        fullName: fullNameCombined,
        phone: phone.trim(),
        profileChoice: resolvedProfile,
      });
      setPendingCredentials(null);
      setEmailConfirmRequiredBanner(false);
      setEmailOtpCode("");
      setResendSuccessMsg(
        "Adresse e-mail confirmée avec succès ! Vous pouvez maintenant soumettre votre demande."
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? translateAuthError(err.message)
          : "Impossible de vérifier le code."
      );
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  const handleCheckConfirmationAndSignIn = async () => {
    if (!pendingCredentials || !supabaseConfigured) return;
    setErrorMessage(null);
    setResendSuccessMsg(null);
    setIsCheckingConfirmation(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { data: userCheck } = await supabase.auth.getUser();
      let sessionUser = userCheck.user;

      if (!sessionUser) {
        const { data: signInData, error: signInErr } =
          await supabase.auth.signInWithPassword({
            email: pendingCredentials.email,
            password: pendingCredentials.password,
          });
        if (signInErr || !signInData.user || !signInData.session) {
          throw new Error(
            translateAuthError(
              signInErr?.message ??
                "Adresse e-mail non encore confirmée ou identifiants incorrects."
            )
          );
        }
        sessionUser = signInData.user;
      }

      const { error: provisionalError } = await supabase.rpc(
        "ensure_provisional_partner_profile",
        {
          p_profile_choice: resolvedProfile,
          p_full_name: fullNameCombined,
          p_phone: phone.trim(),
          p_email: pendingCredentials.email,
        }
      );
      if (provisionalError) {
        throw new Error(provisionalError.message);
      }

      setActiveUser({
        id: sessionUser.id,
        email: pendingCredentials.email,
        fullName: fullNameCombined,
        phone: phone.trim(),
        profileChoice: resolvedProfile,
      });
      setPendingCredentials(null);
      setEmailConfirmRequiredBanner(false);
      setResendSuccessMsg(
        "Session confirmée ! Vous pouvez maintenant soumettre votre demande."
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? translateAuthError(err.message)
          : "Impossible de vérifier la confirmation."
      );
    } finally {
      setIsCheckingConfirmation(false);
    }
  };

  const handleResendConfirmationEmail = async () => {
    const targetEmail = pendingCredentials?.email || normalizedEmailInput;
    if (!targetEmail || !supabaseConfigured || resendCooldownSec > 0) return;

    setIsResendingEmail(true);
    setResendSuccessMsg(null);
    setErrorMessage(null);
    try {
      const supabase = createSupabaseBrowserClient();
      const emailRedirectTo =
        typeof window !== "undefined"
          ? `${window.location.origin}/auth/callback?next=/inscription`
          : undefined;
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: targetEmail,
        options: { emailRedirectTo },
      });
      if (error) {
        if (/rate\s*limit|too\s*many|over_email_send_rate_limit/i.test(error.message)) {
          setResendCooldownSec(60);
        }
        throw new Error(translateAuthError(error.message));
      }
      setResendCooldownSec(60);
      setResendSuccessMsg(
        `Un nouvel e-mail de confirmation vient d'être envoyé à ${targetEmail}. Vérifiez votre boîte de réception et vos courriers indésirables (spams), puis saisissez le code ou cliquez sur le lien reçu.`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? translateAuthError(err.message)
          : "Impossible de renvoyer l'e-mail de confirmation."
      );
    } finally {
      setIsResendingEmail(false);
    }
  };

  const submitDossierToSupabase = async () => {
    setErrorMessage(null);
    setResendSuccessMsg(null);

    if (!activeUser && !pendingCredentials) {
      setErrorMessage("Veuillez d'abord valider l'étape 1.");
      setStep(1);
      return;
    }

    if (!profileChoice) {
      setErrorMessage("Veuillez d'abord choisir votre profil.");
      setStep(0);
      return;
    }

    if (!canSubmitDossier || !cguDoc || !privacyDoc) {
      setErrorMessage(
        "Soumission impossible tant que les documents légaux officiels (CGU et Politique de confidentialité) ne sont pas publiés."
      );
      return;
    }

    const effectiveEmail =
      activeUser?.email || pendingCredentials?.email || normalizedEmailInput;

    const detailsParsed = profileDetailsStepSchema.safeParse({
      profileChoice,
      fullName: fullNameCombined,
      phone,
      email: effectiveEmail,
      city,
      district: district.trim(),
      businessName,
      businessCategory,
      businessCity,
      businessDistrict,
      businessLandmark,
      intendedPlanCode:
        profileChoice === "merchant" ? intendedPlanCode : undefined,
      closerAvailability,
      closerExperience,
      vehicleType,
      vehiclePlate,
      preferredZonesText,
    });

    if (!detailsParsed.success) {
      setErrorMessage(
        detailsParsed.error.issues[0]?.message ??
          "Informations de profil incomplètes."
      );
      return;
    }

    if (idDocType === "passport") {
      if (!idFrontFile || !selfieFile) {
        setErrorMessage(
          "Les 2 captures caméra (page d'identité du passeport et selfie) sont obligatoires."
        );
        return;
      }
    } else if (!idFrontFile || !idBackFile || !selfieFile) {
      setErrorMessage(
        "Les 3 captures caméra (recto, verso et selfie) sont obligatoires."
      );
      return;
    }

    const consentParsed = legalConsentsSchema.safeParse({
      acceptCgu,
      acceptPrivacy,
    });
    if (!consentParsed.success) {
      setErrorMessage(
        "Les deux cases obligatoires (conditions d'utilisation de votre profil et politique de confidentialité) doivent être cochées avant l'envoi."
      );
      return;
    }

    setIsSubmittingDossier(true);
    try {
      const supabase = createSupabaseBrowserClient();

      let targetUser = activeUser;
      if (!targetUser && pendingCredentials) {
        const { data: signInData, error: signInErr } =
          await supabase.auth.signInWithPassword({
            email: pendingCredentials.email,
            password: pendingCredentials.password,
          });

        if (signInErr || !signInData.session || !signInData.user) {
          setEmailConfirmRequiredBanner(true);
          setPaymentWindowOpen(false);
          throw new Error(
            translateAuthError(
              signInErr?.message ??
                "Adresse e-mail non confirmée ou session requise."
            )
          );
        }

        targetUser = {
          id: signInData.user.id,
          email: pendingCredentials.email,
          fullName: detailsParsed.data.fullName,
          phone: detailsParsed.data.phone,
          profileChoice,
        };
        setActiveUser(targetUser);
        setPendingCredentials(null);
        setEmailConfirmRequiredBanner(false);
      }

      if (!targetUser) {
        throw new Error("Session utilisateur requise pour envoyer le dossier.");
      }

      const { error: provisionalError } = await supabase.rpc(
        "ensure_provisional_partner_profile",
        {
          p_profile_choice: detailsParsed.data.profileChoice,
          p_full_name: detailsParsed.data.fullName,
          p_phone: detailsParsed.data.phone,
          p_email: detailsParsed.data.email,
        }
      );
      if (provisionalError) {
        throw new Error(provisionalError.message);
      }

      const draftId =
        typeof window !== "undefined" && window.crypto?.randomUUID
          ? window.crypto.randomUUID()
          : `${Date.now()}`;

      const filesToUpload: Array<{ kind: KycDocKind; file: File }> =
        idDocType === "passport"
          ? [
              { kind: "id_front", file: idFrontFile },
              { kind: "selfie", file: selfieFile },
            ]
          : [
              { kind: "id_front", file: idFrontFile },
              { kind: "id_back", file: idBackFile as File },
              { kind: "selfie", file: selfieFile },
            ];

      const resolvedDocs: UploadedDocRef[] = [];
      const nextCache = { ...uploadedRefsByFileKey };

      for (const item of filesToUpload) {
        const sig = fileSignature(item.file);
        const cached = nextCache[item.kind];
        if (cached && cached.signature === sig) {
          resolvedDocs.push(cached.ref);
          continue;
        }

        const uploaded = await uploadPrivateKycDocument({
          userId: targetUser.id,
          submissionDraftId: draftId,
          docKind: item.kind,
          file: item.file,
        });

        nextCache[item.kind] = { signature: sig, ref: uploaded };
        setUploadedRefsByFileKey({ ...nextCache });
        resolvedDocs.push(uploaded);
      }

      const preferredZonesArray = detailsParsed.data.preferredZonesText
        ? detailsParsed.data.preferredZonesText
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean)
        : [];

      const { error: rpcError } = await supabase.rpc("submit_kyc_application", {
        p_profile_choice: detailsParsed.data.profileChoice,
        p_full_name: detailsParsed.data.fullName,
        p_phone: detailsParsed.data.phone,
        p_email: detailsParsed.data.email,
        p_city: (detailsParsed.data.city || "N'Djamena").trim(),
        p_district: (
          detailsParsed.data.district ||
          detailsParsed.data.businessDistrict ||
          "N'Djamena"
        ).trim(),
        p_intended_plan_code:
          detailsParsed.data.profileChoice === "merchant"
            ? (detailsParsed.data.intendedPlanCode ?? "standard")
            : null,
        p_intended_payment_provider:
          detailsParsed.data.profileChoice === "merchant"
            ? intendedPaymentProvider
            : null,
        p_intended_payment_reference:
          detailsParsed.data.profileChoice === "merchant" &&
          intendedPaymentReference.trim()
            ? intendedPaymentReference.trim()
            : null,
        p_business_name:
          detailsParsed.data.profileChoice === "merchant"
            ? (detailsParsed.data.businessName ?? null)
            : null,
        p_business_category:
          detailsParsed.data.profileChoice === "merchant"
            ? detailsParsed.data.businessCategory || null
            : null,
        p_business_city:
          detailsParsed.data.profileChoice === "merchant"
            ? detailsParsed.data.businessCity || null
            : null,
        p_business_district:
          detailsParsed.data.profileChoice === "merchant"
            ? detailsParsed.data.businessDistrict || null
            : null,
        p_business_landmark:
          detailsParsed.data.profileChoice === "merchant"
            ? detailsParsed.data.businessLandmark || null
            : null,
        p_vehicle_type:
          detailsParsed.data.profileChoice === "courier" ||
          detailsParsed.data.profileChoice === "courier_closer"
            ? detailsParsed.data.vehicleType || null
            : null,
        p_vehicle_plate:
          detailsParsed.data.profileChoice === "courier" ||
          detailsParsed.data.profileChoice === "courier_closer"
            ? detailsParsed.data.vehiclePlate || null
            : null,
        p_preferred_zones:
          detailsParsed.data.profileChoice === "courier" ||
          detailsParsed.data.profileChoice === "courier_closer"
            ? preferredZonesArray
            : [],
        p_closer_availability:
          (detailsParsed.data.profileChoice === "closer" ||
            detailsParsed.data.profileChoice === "courier_closer") &&
          detailsParsed.data.closerAvailability
            ? { note: detailsParsed.data.closerAvailability }
            : null,
        p_closer_experience:
          detailsParsed.data.profileChoice === "closer" ||
          detailsParsed.data.profileChoice === "courier_closer"
            ? detailsParsed.data.closerExperience || null
            : null,
        p_also_closer:
          detailsParsed.data.profileChoice === "courier_closer" ||
          detailsParsed.data.profileChoice === "closer",
        p_also_courier:
          detailsParsed.data.profileChoice === "courier_closer" ||
          detailsParsed.data.profileChoice === "courier",
        p_cgu_document_id: cguDoc.id,
        p_privacy_document_id: privacyDoc.id,
        p_id_document_type: idDocType,
        p_docs: resolvedDocs.map((d) => ({
          doc_kind: d.doc_kind,
          storage_path: d.storage_path,
          mime_type: d.mime_type,
          file_sha256: d.file_sha256,
        })),
      });

      if (rpcError) {
        throw new Error(rpcError.message);
      }

      setPassword("");
      setConfirmPassword("");
      setPaymentWindowOpen(false);
      setSubmittedSuccess(true);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? `${translateAuthError(err.message)} — Vous pouvez corriger ou réessayer sans perdre vos informations.`
          : "Une erreur est survenue lors de l'envoi du dossier. Veuillez réessayer."
      );
    } finally {
      setIsSubmittingDossier(false);
    }
  };

  const handleFinalSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);

    if (profileChoice === "merchant" && !paymentMethodConfirmed) {
      setPaymentWindowOpen(true);
      return;
    }

    await submitDossierToSupabase();
  };

  // =========================================================================
  // ÉCRAN FINAL : DEMANDE D'INSCRIPTION ENVOYÉE (Écran 7 de la maquette)
  // =========================================================================
  if (submittedSuccess) {
    return (
      <div className="mx-auto max-w-lg overflow-hidden rounded-3xl bg-[#071124] p-7 text-center text-white shadow-2xl sm:p-10">
        <div className="mb-4 flex justify-center">
          <Image
            src="/images/logo-livret-express.png"
            alt="LIVRET EXPRESS"
            width={160}
            height={52}
            className="h-10 w-auto object-contain"
          />
        </div>

        <div className="mx-auto mt-4 flex h-20 w-20 items-center justify-center rounded-full bg-[#16A34A] text-white ring-8 ring-emerald-500/20">
          <Check className="h-10 w-10 stroke-[3]" />
        </div>

        <h1 className="mt-6 text-2xl font-extrabold leading-tight sm:text-[26px]">
          Demande d&apos;inscription envoyée !
        </h1>

        <p className="mt-3 text-sm leading-relaxed text-slate-200">
          Votre dossier{" "}
          <strong className="text-[#F5B700]">{activeProfileMeta.title}</strong>{" "}
          a été transmis avec succès. Il est actuellement :
        </p>

        <p className="mt-1 text-base font-bold text-white">
          En attente de vérification par notre équipe.
        </p>

        <div className="mt-6 space-y-2 rounded-2xl border border-white/15 bg-white/10 p-4 text-left text-xs leading-relaxed text-slate-100">
          {profileChoice === "merchant" && (
            <p>
              Formule choisie :{" "}
              <strong className="text-[#F5B700]">
                {activePlan.name} ({formatXaf(activePlan.priceXaf)} / mois)
              </strong>{" "}
              — Mode de paiement prévu :{" "}
              <strong className="text-white">
                {paymentMethodLabel(intendedPaymentProvider)}
              </strong>
              .
            </p>
          )}
          <p>
            Vous pourrez suivre l’avancement de la validation dans votre espace
            ou recevoir une notification dès que votre compte sera approuvé.
          </p>
        </div>

        <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Link
            href="/statut-compte"
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full bg-[#F5B700] px-6 text-sm font-bold text-[#071124] transition hover:bg-[#ffca28]"
          >
            Voir le statut de ma demande
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full border border-white/25 bg-white/10 px-6 text-sm font-semibold text-white transition hover:bg-white/20"
          >
            <Home className="h-4 w-4" />
            Retour à l&apos;accueil
          </Link>
        </div>
      </div>
    );
  }

  // =========================================================================
  // ÉCRAN 0 : CHOIX DU PROFIL (toujours la première fenêtre de /inscription)
  // =========================================================================
  if (step === 0) {
    return (
      <div className="mx-auto max-w-2xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl">
        {/* Bandeau Hero bleu nuit + image livreur */}
        <div className="relative overflow-hidden bg-[#061328] px-6 pb-8 pt-7 text-white sm:px-8">
          <div className="pointer-events-none absolute inset-0">
            <Image
              src="/images/hero-livret-express.jpg"
              alt="Équipe LIVRET EXPRESS"
              fill
              sizes="(max-width: 768px) 100vw, 672px"
              className="object-cover object-[78%_20%] opacity-60"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#061328] via-[#061328]/90 to-[#061328]/35" />
          </div>

          {/* Vague dorée décorative en bas du bandeau */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-10 right-0 h-24 w-48 rounded-tl-[80px] bg-[#F5B700]"
          />

          <div className="relative z-10 max-w-md space-y-2">
            <Image
              src="/images/logo-livret-express.png"
              alt="LIVRET EXPRESS"
              width={148}
              height={48}
              priority
              className="h-9 w-auto object-contain"
            />
            <h1 className="text-2xl font-extrabold sm:text-[28px]">
              Créer un compte
            </h1>
            <p className="text-xs leading-relaxed text-slate-200 sm:text-sm">
              Rejoignez LIVRET EXPRESS et gérez vos commandes, stocks et
              livraisons en toute simplicité.
            </p>
          </div>
        </div>

        {/* Cartes de choix de profil */}
        <div className="space-y-5 p-6 sm:p-8">
          <h2 className="text-lg font-extrabold text-[#0B1B36]">
            Choisissez votre profil
          </h2>

          <div className="space-y-3">
            {PROFILE_CARDS.map((card) => {
              const Icon = card.icon;
              const selected = profileChoice === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => {
                    setProfileChoice(card.id);
                    setErrorMessage(null);
                  }}
                  className={`flex w-full items-center gap-4 rounded-2xl border-2 p-4 text-left transition ${
                    selected
                      ? "border-[#F5B700] bg-[#FFFDF2] shadow-sm"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <span
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${
                      selected
                        ? "bg-[#F5B700] text-[#071124]"
                        : `${card.iconBg} ${card.iconColor}`
                    }`}
                  >
                    <Icon className="h-6 w-6" />
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-bold text-[#0B1B36]">
                      {card.title}
                    </span>
                    <span className="mt-0.5 block text-xs text-slate-600 sm:text-sm">
                      {card.subtitle}
                    </span>
                  </span>

                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                      selected
                        ? "border-[#F5B700] bg-[#F5B700] text-[#071124]"
                        : "border-slate-300"
                    }`}
                  >
                    {selected && <Check className="h-3 w-3 stroke-[3]" />}
                  </span>
                </button>
              );
            })}
          </div>

          <p className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
            Les comptes internes <strong>Direction</strong> et{" "}
            <strong>Administrateur</strong> ne s&apos;inscrivent pas depuis
            cet écran public : ils sont créés uniquement en interne par la
            Direction.
          </p>

          {errorMessage && (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700 sm:text-sm"
            >
              {errorMessage}
            </p>
          )}

          <button
            type="button"
            onClick={() => {
              if (!profileChoice) {
                setErrorMessage(
                  "Veuillez sélectionner votre profil (Commerçant, Livreur ou Closer) pour continuer."
                );
                return;
              }
              setErrorMessage(null);
              setStep(1);
            }}
            className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full bg-[#F5B700] px-6 text-base font-bold text-[#071124] shadow-md transition hover:bg-[#ffca28]"
          >
            <span>Continuer</span>
            <ArrowRight className="h-5 w-5" />
          </button>

          <p className="text-center text-sm text-slate-600">
            Vous avez déjà un compte ?{" "}
            <Link
              href="/connexion"
              className="font-bold text-[#1D63DC] hover:underline"
            >
              Se connecter
            </Link>
          </p>
        </div>
      </div>
    );
  }

  // =========================================================================
  // ÉTAPES 1 À 4 DU FORMULAIRE D'INSCRIPTION
  // =========================================================================
  return (
    <form
      onSubmit={handleFinalSubmit}
      className="mx-auto max-w-2xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl"
    >
      {/* En-tête bleu nuit du parcours */}
      <div className="flex items-center justify-between bg-[#071124] px-5 py-4 text-white sm:px-7">
        <button
          type="button"
          onClick={() => {
            setErrorMessage(null);
            if (step === 1) {
              setStep(0);
            } else if (step > 1) {
              setStep((prev) => (prev - 1) as 0 | 1 | 2 | 3 | 4);
            }
          }}
          aria-label="Revenir à l'étape précédente"
          className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20 disabled:opacity-40"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>

        <Image
          src="/images/logo-livret-express.png"
          alt="LIVRET EXPRESS"
          width={136}
          height={44}
          className="h-8 w-auto object-contain"
        />

        <Link
          href="/"
          className="text-xs font-semibold text-slate-300 hover:text-white"
        >
          Accueil
        </Link>
      </div>

      {/* Sous-en-tête profil + stepper numéroté 1 - 2 - 3 - 4 */}
      <div className="border-b border-slate-200 bg-[#F8FAFC] px-5 py-5 sm:px-7">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FFF3CC] text-[#071124]">
            <ActiveProfileIcon className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-base font-extrabold text-[#0B1B36] sm:text-lg">
              {activeProfileMeta.badgeLabel}
            </h1>
            <p className="text-xs font-medium text-slate-600">
              Étape {step} sur 4 — {STEP_LABELS[step as 1 | 2 | 3 | 4]}
            </p>
          </div>
        </div>

        {/* Cercles 1 - 2 - 3 - 4 reliés */}
        <div className="mt-4 flex items-center">
          {[1, 2, 3, 4].map((index, idx) => {
            const isCompleted = index < step;
            const isActive = index === step;
            return (
              <div key={index} className="flex flex-1 items-center last:flex-none">
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-extrabold transition ${
                    isCompleted
                      ? "bg-[#16A34A] text-white"
                      : isActive
                        ? "bg-[#F5B700] text-[#071124] ring-4 ring-[#F5B700]/25"
                        : "bg-slate-200 text-slate-600"
                  }`}
                >
                  {isCompleted ? <Check className="h-4 w-4 stroke-[3]" /> : index}
                </div>
                {idx < 3 && (
                  <div
                    className={`mx-1.5 h-0.5 flex-1 ${
                      isCompleted ? "bg-[#16A34A]" : "bg-slate-200"
                    }`}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="space-y-6 p-5 sm:p-7">
        {/* Bandeau de session si déjà authentifié après confirmation e-mail */}
        {activeUser && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-slate-800">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" />
              <span>
                Session active : <strong>{activeUser.email}</strong>. Vous pouvez
                poursuivre avec ce compte ou saisir une autre adresse e-mail.
              </span>
            </div>
            <button
              type="button"
              onClick={async () => {
                const supabase = createSupabaseBrowserClient();
                await supabase.auth.signOut();
                setActiveUser(null);
                setPendingCredentials(null);
                setEmail("");
                setPassword("");
                setConfirmPassword("");
                setErrorMessage(null);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
            >
              <LogOut className="h-3 w-3" />
              Nouveau compte
            </button>
          </div>
        )}

        {/* =============================================================== */}
        {/* ÉTAPE 1 : INFORMATIONS PERSONNELLES + BOUTIQUE + MOT DE PASSE   */}
        {/* + ACCORDÉON CONDITIONS (PETITE FLÈCHE)                          */}
        {/* =============================================================== */}
        {step === 1 && (
          <div className="space-y-5">
            {/* Informations personnelles */}
            <div className="space-y-4">
              <h2 className="text-base font-extrabold text-[#0B1B36]">
                Informations personnelles
              </h2>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-[#0B1B36]">
                    <User className="h-3.5 w-3.5 text-slate-500" />
                    Nom <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Ex. : Moussa"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#071124] focus:ring-2 focus:ring-[#F5B700]/30"
                  />
                </div>

                <div>
                  <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-[#0B1B36]">
                    <User className="h-3.5 w-3.5 text-slate-500" />
                    Prénom <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="Ex. : Ali"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#071124] focus:ring-2 focus:ring-[#F5B700]/30"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-[#0B1B36]">
                    Numéro de téléphone <span className="text-red-600">*</span>
                  </label>
                  <div className="flex overflow-hidden rounded-xl border border-slate-300 bg-white focus-within:border-[#071124] focus-within:ring-2 focus-within:ring-[#F5B700]/30">
                    <span className="inline-flex items-center gap-1.5 border-r border-slate-200 bg-slate-50 px-3 text-xs font-bold text-[#0B1B36]">
                      <span
                        aria-hidden="true"
                        className="inline-flex h-3.5 w-5 overflow-hidden rounded-[2px]"
                      >
                        <span className="h-full w-1/3 bg-[#002664]" />
                        <span className="h-full w-1/3 bg-[#FECB00]" />
                        <span className="h-full w-1/3 bg-[#C60C30]" />
                      </span>
                      +235
                    </span>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="Ex. : 66 00 00 00"
                      className="w-full px-3 py-2.5 text-sm outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-[#0B1B36]">
                    Adresse e-mail <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Ex. : contact@boutique.com"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#071124] focus:ring-2 focus:ring-[#F5B700]/30"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-[#0B1B36]">
                    <MapPin className="h-3.5 w-3.5 text-slate-500" />
                    <span>Quartier (résidence / activité)</span>
                    <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    list="inscription-quartiers"
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    placeholder="Ex. : Chagoua, Moursal, Diguel, Amriguébé"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#071124] focus:ring-2 focus:ring-[#F5B700]/30"
                  />
                  {uniqueDistricts.length > 0 && (
                    <datalist id="inscription-quartiers">
                      {uniqueDistricts.map((d) => (
                        <option key={d} value={d} />
                      ))}
                    </datalist>
                  )}
                </div>
              </div>
            </div>

            {/* Informations de la boutique si Commerçant */}
            {profileChoice === "merchant" && (
              <div className="space-y-4 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4">
                <div className="flex items-center gap-2 text-sm font-extrabold text-[#0B1B36]">
                  <Store className="h-4 w-4 text-[#F5B700]" />
                  <span>Informations de la boutique</span>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-bold text-[#0B1B36]">
                      Nom de la boutique <span className="text-red-600">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder="Ex. : Shop Baladi"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#071124] focus:ring-2 focus:ring-[#F5B700]/30"
                    />
                  </div>

                  <div>
                    <label className="mb-1 flex items-center gap-1 text-xs font-bold text-[#0B1B36]">
                      <MapPin className="h-3.5 w-3.5 text-slate-500" />
                      <span>Adresse / Quartier</span>
                      <span className="font-normal text-slate-500">
                        (facultatif)
                      </span>
                    </label>
                    <input
                      type="text"
                      list="inscription-quartiers"
                      value={businessDistrict}
                      onChange={(e) => setBusinessDistrict(e.target.value)}
                      placeholder="Ex. : Chagoua, Moursal (optionnel)"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#071124] focus:ring-2 focus:ring-[#F5B700]/30"
                    />
                    {uniqueDistricts.length > 0 && (
                      <p className="mt-1 text-[11px] text-slate-400">
                        Suggestions de quartiers actives
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#0B1B36]">
                      Ville de la boutique{" "}
                      <span className="font-normal text-slate-500">
                        (facultatif)
                      </span>
                    </label>
                    <input
                      type="text"
                      value={businessCity}
                      onChange={(e) => setBusinessCity(e.target.value)}
                      placeholder="Ex. : N'Djamena"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#071124] focus:ring-2 focus:ring-[#F5B700]/30"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#0B1B36]">
                      Repère ou précision{" "}
                      <span className="font-normal text-slate-500">
                        (facultatif)
                      </span>
                    </label>
                    <input
                      type="text"
                      value={businessLandmark}
                      onChange={(e) => setBusinessLandmark(e.target.value)}
                      placeholder="Ex. : Près du marché central"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#071124] focus:ring-2 focus:ring-[#F5B700]/30"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#0B1B36]">
                      Catégorie{" "}
                      <span className="font-normal text-slate-500">
                        (facultatif)
                      </span>
                    </label>
                    <input
                      type="text"
                      value={businessCategory}
                      onChange={(e) => setBusinessCategory(e.target.value)}
                      placeholder="Ex. : Mode, électronique..."
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#071124] focus:ring-2 focus:ring-[#F5B700]/30"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Compléments optionnels Livreur */}
            {(profileChoice === "courier" ||
              profileChoice === "courier_closer") && (
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4">
                <p className="text-sm font-extrabold text-[#0B1B36]">
                  Informations de livraison (facultatives)
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#0B1B36]">
                      Type d&apos;engin
                    </label>
                    <input
                      type="text"
                      value={vehicleType}
                      onChange={(e) => setVehicleType(e.target.value)}
                      placeholder="Ex. : Moto, tricycle, voiture"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#071124]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#0B1B36]">
                      Immatriculation
                    </label>
                    <input
                      type="text"
                      value={vehiclePlate}
                      onChange={(e) => setVehiclePlate(e.target.value)}
                      placeholder="Optionnel"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#071124]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-bold text-[#0B1B36]">
                      Quartiers préférés (séparés par des virgules)
                    </label>
                    <input
                      type="text"
                      list="inscription-quartiers"
                      value={preferredZonesText}
                      onChange={(e) => setPreferredZonesText(e.target.value)}
                      placeholder="Ex. : Chagoua, Moursal, Diguel"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#071124]"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Compléments optionnels Closer */}
            {(profileChoice === "closer" ||
              profileChoice === "courier_closer") && (
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4">
                <p className="text-sm font-extrabold text-[#0B1B36]">
                  Informations Closer (facultatives)
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-bold text-[#0B1B36]">
                      Disponibilités horaires
                    </label>
                    <input
                      type="text"
                      value={closerAvailability}
                      onChange={(e) => setCloserAvailability(e.target.value)}
                      placeholder="Ex. : Lun–Sam, 8h–18h"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#071124]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-bold text-[#0B1B36]">
                      Expérience en confirmation téléphonique
                    </label>
                    <input
                      type="text"
                      value={closerExperience}
                      onChange={(e) => setCloserExperience(e.target.value)}
                      placeholder="Optionnel"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#071124]"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Mot de passe + confirmation toujours visibles (obligatoires pour tout nouveau compte) */}
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-extrabold text-[#0B1B36]">
                  <Lock className="h-4 w-4 text-[#F5B700]" />
                  <span>Sécurité du compte</span>
                </div>
                {isSameExistingUser && (
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                    Mot de passe déjà défini (optionnel pour modifier)
                  </span>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#0B1B36]">
                    Mot de passe{" "}
                    {requiresPasswordInput && (
                      <span className="text-red-600">*</span>
                    )}
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      required={requiresPasswordInput}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        requiresPasswordInput
                          ? "••••••••"
                          : "Laisser vide pour conserver l'actuel"
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pr-10 text-sm outline-none focus:border-[#071124] focus:ring-2 focus:ring-[#F5B700]/30"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label="Afficher ou masquer le mot de passe"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-[#0B1B36]">
                    Confirmer le mot de passe{" "}
                    {requiresPasswordInput && (
                      <span className="text-red-600">*</span>
                    )}
                  </label>
                  <input
                    type={showPassword ? "text" : "password"}
                    required={requiresPasswordInput}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={
                      requiresPasswordInput
                        ? "••••••••"
                        : "Confirmer le nouveau mot de passe"
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#071124] focus:ring-2 focus:ring-[#F5B700]/30"
                  />
                </div>
              </div>

              {(requiresPasswordInput || password.length > 0) && (
                <div className="rounded-xl bg-[#F4F7FA] p-3 text-xs text-slate-700">
                  <p className="font-bold text-[#0B1B36]">
                    Le mot de passe doit contenir :
                  </p>
                  <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
                    <li className="flex items-center gap-2">
                      <span
                        className={`inline-flex h-4 w-4 items-center justify-center rounded-full ${
                          passwordHasMinLen
                            ? "bg-[#16A34A] text-white"
                            : "bg-slate-300 text-white"
                        }`}
                      >
                        <Check className="h-2.5 w-2.5 stroke-[3]" />
                      </span>
                      <span>Au moins 8 caractères</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <span
                        className={`inline-flex h-4 w-4 items-center justify-center rounded-full ${
                          passwordHasLetter
                            ? "bg-[#16A34A] text-white"
                            : "bg-slate-300 text-white"
                        }`}
                      >
                        <Check className="h-2.5 w-2.5 stroke-[3]" />
                      </span>
                      <span>Au moins une lettre</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <span
                        className={`inline-flex h-4 w-4 items-center justify-center rounded-full ${
                          passwordHasDigit
                            ? "bg-[#16A34A] text-white"
                            : "bg-slate-300 text-white"
                        }`}
                      >
                        <Check className="h-2.5 w-2.5 stroke-[3]" />
                      </span>
                      <span>Au moins un chiffre</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <span
                        className={`inline-flex h-4 w-4 items-center justify-center rounded-full ${
                          passwordMatches
                            ? "bg-[#16A34A] text-white"
                            : "bg-slate-300 text-white"
                        }`}
                      >
                        <Check className="h-2.5 w-2.5 stroke-[3]" />
                      </span>
                      <span>Confirmation identique</span>
                    </li>
                  </ul>
                </div>
              )}
            </div>

            {/* ============================================================= */}
            {/* CONDITIONS GÉNÉRALES & CONFIDENTIALITÉ SCOPÉES AU PROFIL     */}
            {/* ============================================================= */}
            <ProfileConditionsAcceptance
              profileChoice={resolvedProfile}
              planChoice={
                resolvedProfile === "merchant"
                  ? "all_merchant_plans"
                  : intendedPlanCode
              }
              cguVersion={cguDoc?.version ?? OFFICIAL_CGU_VERSION}
              privacyVersion={privacyDoc?.version ?? OFFICIAL_PRIVACY_VERSION}
              acceptCgu={acceptCgu}
              acceptPrivacy={acceptPrivacy}
              onToggleCgu={setAcceptCgu}
              onTogglePrivacy={setAcceptPrivacy}
            />
          </div>
        )}

        {/* =============================================================== */}
        {/* ÉTAPE 2 : PIÈCES D'IDENTITÉ (CAMÉRA EN DIRECT RECTO & VERSO)    */}
        {/* =============================================================== */}
        {step === 2 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-lg font-extrabold text-[#0B1B36]">
                Pièces d&apos;identité
              </h2>
              <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
                {idDocType === "passport"
                  ? "Filmez en direct uniquement la page d'identité (avec photo et numéro) de votre passeport. Aucun verso n'est demandé."
                  : "Filmez directement le recto et le verso de votre NNI avec votre caméra. L'importation d'image est désactivée."}
              </p>
            </div>

            {/* Sélection NNI / Passeport (Image 3) */}
            <div className="grid gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  setIdDocType("nni");
                  setErrorMessage(null);
                }}
                className={`flex items-center gap-3 rounded-2xl border-2 p-3.5 text-left transition ${
                  idDocType === "nni"
                    ? "border-[#1D63DC] bg-[#F4F8FF]"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                    idDocType === "nni"
                      ? "border-[#1D63DC] bg-[#1D63DC]"
                      : "border-slate-300"
                  }`}
                >
                  {idDocType === "nni" && (
                    <span className="h-2 w-2 rounded-full bg-white" />
                  )}
                </span>
                <CreditCard className="h-5 w-5 shrink-0 text-[#0B1B36]" />
                <span className="text-xs font-bold text-[#0B1B36] sm:text-sm">
                  Numéro National d&apos;Identification (NNI)
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIdDocType("passport");
                  setIdBackFile(null);
                  setErrorMessage(null);
                }}
                className={`flex items-center gap-3 rounded-2xl border-2 p-3.5 text-left transition ${
                  idDocType === "passport"
                    ? "border-[#1D63DC] bg-[#F4F8FF]"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                    idDocType === "passport"
                      ? "border-[#1D63DC] bg-[#1D63DC]"
                      : "border-slate-300"
                  }`}
                >
                  {idDocType === "passport" && (
                    <span className="h-2 w-2 rounded-full bg-white" />
                  )}
                </span>
                <FileCheck2 className="h-5 w-5 shrink-0 text-[#0B1B36]" />
                <span className="text-xs font-bold text-[#0B1B36] sm:text-sm">
                  Passeport (1 photo)
                </span>
              </button>
            </div>

            {/* Captures caméra directes */}
            <div className="space-y-4">
              <KycLiveCameraCapture
                kind="id_front"
                label={
                  idDocType === "nni"
                    ? "Recto du NNI"
                    : "Page d'identité du Passeport (photo et numéro)"
                }
                description={
                  idDocType === "passport"
                    ? "Filmez en direct la page complète comportant votre photo et le numéro du passeport (une seule photo requise)."
                    : "Filmez la face avant complète, nette et bien éclairée."
                }
                file={idFrontFile}
                onChange={setIdFrontFile}
              />

              {idDocType === "nni" && (
                <KycLiveCameraCapture
                  kind="id_back"
                  label="Verso du NNI"
                  description="Filmez la face arrière complète de votre NNI."
                  file={idBackFile}
                  onChange={setIdBackFile}
                />
              )}
            </div>

            <div className="flex items-start gap-2.5 rounded-2xl border border-blue-200 bg-[#EFF6FF] p-3.5 text-xs text-[#1E3A8A]">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#1D63DC]" />
              <div>
                <p className="font-bold">Capture directe obligatoire :</p>
                <p className="mt-0.5">
                  Les photos doivent être prises en direct avec votre caméra et
                  sont stockées dans un espace strictement privé. Les documents
                  doivent être nets et lisibles.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* =============================================================== */}
        {/* ÉTAPE 3 : PHOTO SELFIE EN DIRECT (CAMÉRA FRONTALE UNIQUEMENT)   */}
        {/* =============================================================== */}
        {step === 3 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-lg font-extrabold text-[#0B1B36]">
                Selfie de vérification automatique
              </h2>
              <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
                Regardez la caméra bien en face : l&apos;application vérifie
                automatiquement qu&apos;il s&apos;agit d&apos;une personne
                humaine vivante puis prend la photo.
              </p>
            </div>

            <KycLiveCameraCapture
              kind="selfie"
              label="Selfie en direct (vérification humaine)"
              description="Centrez votre visage dans l'ovale et clignez des yeux : la capture se déclenche automatiquement."
              file={selfieFile}
              onChange={setSelfieFile}
              autoStart
            />

            <div className="rounded-2xl border border-blue-200 bg-[#EFF6FF] p-4 text-xs text-[#1E3A8A]">
              <p className="flex items-center gap-1.5 font-bold">
                <Info className="h-4 w-4 text-[#1D63DC]" />
                Conseils :
              </p>
              <ul className="mt-1.5 list-disc space-y-1 pl-5">
                <li>Votre visage doit être bien visible.</li>
                <li>Évitez les lunettes de soleil ou un chapeau.</li>
                <li>Utilisez un endroit bien éclairé.</li>
              </ul>
            </div>
          </div>
        )}

        {/* =============================================================== */}
        {/* ÉTAPE 4 : CHOIX D'ABONNEMENT (COMMERÇANT) & SOUMISSION FINALE   */}
        {/* =============================================================== */}
        {step === 4 && (
          <div className="space-y-5">
            {profileChoice === "merchant" ? (
              <div className="space-y-4">
                <div>
                  <h2 className="text-lg font-extrabold text-[#0B1B36]">
                    Choisissez votre formule
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
                    Sélectionnez votre abonnement puis ouvrez la fenêtre de
                    paiement pour choisir votre mode de règlement (Mobile
                    Money, Espèces ou Stripe).
                  </p>
                </div>

                <div className="space-y-3">
                  {resolvedPlans.map((plan) => {
                    const selected = intendedPlanCode === plan.code;
                    const isProMax = plan.code === "pro_max";
                    const isPro = plan.code === "pro";

                    return (
                      <button
                        key={plan.code}
                        type="button"
                        onClick={() => {
                          if (plan.code !== intendedPlanCode) {
                            setIntendedPlanCode(plan.code);
                            setAcceptCgu(false);
                          }
                        }}
                        className={`relative flex w-full items-start gap-3.5 rounded-2xl border-2 p-4 text-left transition ${
                          selected
                            ? isProMax
                              ? "border-[#F5B700] bg-gradient-to-r from-[#FFFDF2] to-[#FFF6D6]"
                              : isPro
                                ? "border-[#1D63DC] bg-[#F4F8FF]"
                                : "border-[#16A34A] bg-emerald-50/40"
                            : "border-slate-200 bg-white hover:border-slate-300"
                        }`}
                      >
                        <span
                          className={`mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                            selected
                              ? isProMax
                                ? "border-[#F5B700] bg-[#F5B700] text-[#071124]"
                                : isPro
                                  ? "border-[#1D63DC] bg-[#1D63DC] text-white"
                                  : "border-[#16A34A] bg-[#16A34A] text-white"
                              : "border-slate-300"
                          }`}
                        >
                          {selected && <Check className="h-3 w-3 stroke-[3]" />}
                        </span>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-base font-extrabold text-[#0B1B36]">
                              {plan.code === "standard" ? (
                                <ShoppingCart className="h-4 w-4 text-slate-600" />
                              ) : (
                                <Crown
                                  className={`h-4 w-4 ${
                                    isProMax
                                      ? "text-[#F5B700]"
                                      : "text-[#1D63DC]"
                                  }`}
                                />
                              )}
                              {plan.name}
                            </span>

                            {isProMax && (
                              <span className="rounded-full bg-[#F5B700] px-2.5 py-0.5 text-[10px] font-extrabold text-[#071124]">
                                Le plus complet
                              </span>
                            )}
                          </div>

                          <p className="mt-0.5 text-lg font-black text-[#0B1B36]">
                            {formatXaf(plan.priceXaf)}{" "}
                            <span className="text-xs font-medium text-slate-500">
                              / mois
                            </span>
                          </p>

                          <ul className="mt-2 space-y-1 text-xs text-slate-700">
                            {plan.bullets.map((b) => (
                              <li key={b} className="flex items-center gap-1.5">
                                <Check
                                  className={`h-3.5 w-3.5 shrink-0 ${
                                    isProMax
                                      ? "text-[#d49c00]"
                                      : isPro
                                        ? "text-[#1D63DC]"
                                        : "text-[#16A34A]"
                                  }`}
                                />
                                <span>{b}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Carte d'ouverture de la nouvelle fenêtre de paiement commerçant */}
                <div className="rounded-2xl border border-[#071124]/15 bg-[#F8FAFC] p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        Paiement de l&apos;abonnement ({activePlan.name})
                      </p>
                      <p className="mt-0.5 text-sm font-extrabold text-[#0B1B36]">
                        {paymentMethodConfirmed
                          ? `${paymentMethodLabel(intendedPaymentProvider)} (${formatXaf(activePlan.priceXaf)})`
                          : `Mode de paiement à choisir : Mobile Money, Espèces ou Stripe`}
                      </p>
                      {paymentMethodConfirmed && intendedPaymentReference.trim() && (
                        <p className="mt-0.5 text-xs text-slate-600">
                          Référence enregistrée :{" "}
                          <strong>{intendedPaymentReference.trim()}</strong>
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setErrorMessage(null);
                        setPaymentWindowOpen(true);
                      }}
                      className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#071124] px-4 py-2 text-xs font-bold text-[#F5B700] shadow-sm transition hover:bg-[#0d1f3f]"
                    >
                      <Wallet className="h-4 w-4" />
                      {paymentMethodConfirmed
                        ? "Modifier le paiement"
                        : "Passer au paiement"}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4">
                <h2 className="text-base font-extrabold text-[#0B1B36]">
                  Récapitulatif de votre demande ({activeProfileMeta.title})
                </h2>
                <dl className="grid gap-2 text-xs sm:grid-cols-2 sm:text-sm">
                  <div>
                    <dt className="text-slate-500">Nom complet</dt>
                    <dd className="font-bold text-[#0B1B36]">
                      {fullNameCombined}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Téléphone</dt>
                    <dd className="font-bold text-[#0B1B36]">{phone}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Adresse e-mail</dt>
                    <dd className="font-bold text-[#0B1B36]">
                      {activeUser?.email || email}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">
                      Pièces d&apos;identité &amp; selfie
                    </dt>
                    <dd className="font-bold text-[#16A34A]">
                      {idDocType === "passport"
                        ? "Passeport (1 photo) & Selfie prêts"
                        : "Recto, Verso & Selfie prêts"}
                    </dd>
                  </div>
                </dl>
              </div>
            )}

            {(!cguDoc || !privacyDoc) && (
              <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 sm:text-sm">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                  <p>
                    Les documents légaux officiels (CGU et Politique de
                    confidentialité) ne sont pas encore publiés dans{" "}
                    <code className="rounded bg-white px-1 py-0.5 text-xs">
                      legal_documents
                    </code>
                    . L&apos;envoi final sera débloqué dès leur publication par
                    la Direction.
                  </p>
                </div>
              </div>
            )}

            {(!acceptCgu || !acceptPrivacy) && (
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#071124]">
                    Confirmation finale des conditions ({activeProfileMeta.title}
                    {profileChoice === "merchant"
                      ? ` — Formule ${activePlan.name}`
                      : ""}
                    ) :
                  </p>
                  <button
                    type="button"
                    onClick={() => setOpenLegalMode("cgu")}
                    className="text-xs font-bold text-[#071124] underline"
                  >
                    Consulter intégralement les conditions
                  </button>
                </div>
                <label className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-800">
                  <input
                    type="checkbox"
                    checked={acceptCgu}
                    onChange={(e) => setAcceptCgu(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded accent-[#F5B700]"
                  />
                  <span>
                    {CHECKBOX_CGU_LABEL} (v
                    {cguDoc?.version ?? OFFICIAL_CGU_VERSION}){" "}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        setOpenLegalMode("cgu");
                      }}
                      className="font-semibold text-[#071124] underline"
                    >
                      Lire
                    </button>
                  </span>
                </label>
                <label className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-800">
                  <input
                    type="checkbox"
                    checked={acceptPrivacy}
                    onChange={(e) => setAcceptPrivacy(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded accent-[#F5B700]"
                  />
                  <span>
                    {CHECKBOX_PRIVACY_LABEL} (v
                    {privacyDoc?.version ?? OFFICIAL_PRIVACY_VERSION}){" "}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        setOpenLegalMode("privacy");
                      }}
                      className="font-semibold text-[#071124] underline"
                    >
                      Lire
                    </button>
                  </span>
                </label>
              </div>
            )}

            {awaitingEmailVerification && pendingCredentials && (
              <div className="space-y-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 sm:text-sm">
                <div className="flex items-start gap-2.5">
                  <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                  <div className="w-full space-y-3">
                    <div>
                      <p className="font-bold">
                        Confirmation e-mail requise ({pendingCredentials.email})
                      </p>
                      <p className="mt-1 text-xs leading-relaxed">
                        Vos pièces d&apos;identité et votre selfie sont prêts et
                        conservés ici. Saisissez le{" "}
                        <strong>code de confirmation</strong> reçu par e-mail
                        (ou cliquez sur le lien dans votre boîte mail / spams),
                        puis soumettez votre dossier.
                      </p>
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={8}
                        value={emailOtpCode}
                        onChange={(e) => setEmailOtpCode(e.target.value)}
                        placeholder="Code reçu (ex. : 123456)"
                        className="w-full rounded-xl border border-amber-400 bg-white px-3.5 py-2 text-sm font-bold tracking-widest text-[#0B1B36] outline-none focus:border-[#071124] sm:max-w-[220px]"
                      />
                      <button
                        type="button"
                        disabled={isVerifyingOtp || emailOtpCode.trim().length < 6}
                        onClick={() => void handleVerifyEmailOtp()}
                        className="inline-flex min-h-[40px] items-center justify-center rounded-xl bg-[#071124] px-4 py-2 text-xs font-bold text-[#F5B700] transition hover:bg-[#0f2246] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {isVerifyingOtp
                          ? "Vérification..."
                          : "Confirmer avec le code"}
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={isResendingEmail || resendCooldownSec > 0}
                        onClick={() => void handleResendConfirmationEmail()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-xs font-bold text-[#0B1B36] hover:bg-amber-100 disabled:opacity-50"
                      >
                        {isResendingEmail
                          ? "Envoi en cours..."
                          : resendCooldownSec > 0
                            ? `Patienter (${resendCooldownSec}s)`
                            : "Renvoyer l'e-mail / code"}
                      </button>

                      <button
                        type="button"
                        disabled={isCheckingConfirmation}
                        onClick={() => void handleCheckConfirmationAndSignIn()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400 bg-white px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-50 disabled:opacity-50"
                      >
                        {isCheckingConfirmation
                          ? "Vérification..."
                          : "J'ai déjà cliqué sur le lien"}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setErrorMessage(null);
                          setStep(1);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        Corriger e-mail / mot de passe
                      </button>
                    </div>

                    {resendSuccessMsg && (
                      <p className="text-xs font-semibold text-emerald-800">
                        {resendSuccessMsg}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {activeUser && resendSuccessMsg && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-semibold text-emerald-800">
                {resendSuccessMsg}
              </div>
            )}

            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 text-xs text-slate-800">
              <p className="font-bold text-[#064E2B]">
                Validation par notre équipe :
              </p>
              <p className="mt-1">
                Votre demande et vos{" "}
                {idDocType === "passport"
                  ? "2 captures caméra (Passeport + Selfie humain)"
                  : "3 captures caméra (NNI recto/verso + Selfie humain)"}{" "}
                sont envoyées de manière sécurisée pour vérification manuelle
                avant l&apos;activation de votre compte.
              </p>
            </div>
          </div>
        )}

        {errorMessage && (
          <p
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
          >
            {errorMessage}
          </p>
        )}

        {step === 1 && existingAccountRecoveryEmail && (
          <div className="space-y-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
            <p className="font-bold">
              Reprendre votre inscription sur ({existingAccountRecoveryEmail})
            </p>
            <p className="leading-relaxed">
              Si vous avez déjà commencé une inscription avant sans la terminer
              ou si vous avez oublié le mot de passe précédent, recevez un{" "}
              <strong>code temporaire par e-mail</strong> pour reprendre tout de
              suite avec votre nouveau mot de passe saisi ci-dessus :
            </p>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={isSendingRecoveryOtp || resendCooldownSec > 0}
                onClick={() => void handleSendRecoveryOtp()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#071124] px-3.5 py-2 text-xs font-bold text-[#F5B700] hover:bg-[#0f2246] disabled:opacity-50"
              >
                {isSendingRecoveryOtp
                  ? "Envoi du code..."
                  : resendCooldownSec > 0
                    ? `Patienter (${resendCooldownSec}s)`
                    : recoveryOtpSent
                      ? "Renvoyer le code par e-mail"
                      : "Recevoir un code par e-mail"}
              </button>

              <button
                type="button"
                disabled={isResendingEmail || resendCooldownSec > 0}
                onClick={() => void handleResendConfirmationEmail()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400 bg-white px-3.5 py-2 text-xs font-bold text-[#0B1B36] hover:bg-amber-100 disabled:opacity-50"
              >
                {isResendingEmail
                  ? "Envoi..."
                  : resendCooldownSec > 0
                    ? `Patienter (${resendCooldownSec}s)`
                    : "Renvoyer le lien d'inscription"}
              </button>

              <Link
                href="/connexion"
                className="inline-flex items-center rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Aller à la connexion
              </Link>
            </div>

            {recoveryFeedbackMsg && (
              <p className="font-semibold text-emerald-800">
                {recoveryFeedbackMsg}
              </p>
            )}

            <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center">
              <input
                type="text"
                inputMode="numeric"
                maxLength={8}
                value={recoveryOtpCode}
                onChange={(e) => setRecoveryOtpCode(e.target.value)}
                placeholder="Code reçu (ex. : 123456)"
                className="w-full rounded-xl border border-amber-400 bg-white px-3.5 py-2 text-sm font-bold tracking-widest text-[#0B1B36] outline-none focus:border-[#071124] sm:max-w-[220px]"
              />
              <button
                type="button"
                disabled={
                  isVerifyingRecoveryOtp || recoveryOtpCode.trim().length < 6
                }
                onClick={() => void handleVerifyRecoveryOtp()}
                className="inline-flex min-h-[40px] items-center justify-center rounded-xl bg-[#16A34A] px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {isVerifyingRecoveryOtp
                  ? "Vérification..."
                  : "Valider le code et continuer"}
              </button>
            </div>
          </div>
        )}

        {/* Navigation bas de page */}
        <div className="flex flex-col-reverse gap-3 border-t border-slate-200 pt-5 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            disabled={isCreatingAccount || isSubmittingDossier}
            onClick={() => {
              setErrorMessage(null);
              if (step === 1) {
                setStep(0);
              } else if (step > 1) {
                setStep((prev) => (prev - 1) as 0 | 1 | 2 | 3 | 4);
              }
            }}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ArrowLeft className="h-4 w-4" />
            Précédent
          </button>

          {step === 1 && (
            <button
              type="button"
              disabled={isCreatingAccount}
              onClick={handleStep1Continue}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#F5B700] px-7 py-2.5 text-sm font-bold text-[#071124] shadow-sm transition hover:bg-[#ffca28] disabled:opacity-50"
            >
              <span>
                {isCreatingAccount
                  ? "Préparation du compte..."
                  : "Suivant"}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          )}

          {step === 2 && (
            <button
              type="button"
              onClick={handleStep2Continue}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#F5B700] px-7 py-2.5 text-sm font-bold text-[#071124] shadow-sm transition hover:bg-[#ffca28]"
            >
              <span>Suivant</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          )}

          {step === 3 && (
            <button
              type="button"
              onClick={handleStep3Continue}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#F5B700] px-7 py-2.5 text-sm font-bold text-[#071124] shadow-sm transition hover:bg-[#ffca28]"
            >
              <span>Suivant</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          )}

          {step === 4 && (
            <button
              type="submit"
              disabled={
                isSubmittingDossier ||
                (profileChoice === "merchant" && !paymentMethodConfirmed
                  ? false
                  : !canSubmitDossier)
              }
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#F5B700] px-7 py-2.5 text-sm font-bold text-[#071124] shadow-md transition hover:bg-[#ffca28] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Check className="h-4 w-4 stroke-[3]" />
              <span>
                {isSubmittingDossier
                  ? "Envoi en cours..."
                  : awaitingEmailVerification &&
                      (profileChoice !== "merchant" || paymentMethodConfirmed)
                    ? "Confirmez d'abord votre e-mail ci-dessus"
                    : profileChoice === "merchant" && !paymentMethodConfirmed
                      ? "Passer au paiement & soumettre"
                      : "Soumettre ma demande"}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Fenêtre dédiée de paiement abonnement Commerçant (Mobile Money, Espèces/Cash, Stripe) */}
      {paymentWindowOpen && profileChoice === "merchant" && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4"
        >
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-3xl bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-[#071124] px-6 py-4 text-white">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#F5B700]">
                  Paiement d&apos;abonnement — {activePlan.name}
                </p>
                <h3 className="text-lg font-extrabold">
                  {formatXaf(activePlan.priceXaf)} / mois
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPaymentWindowOpen(false)}
                aria-label="Fermer la fenêtre de paiement"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-6">
              <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">
                Choisissez votre mode de paiement pour la formule{" "}
                <strong>{activePlan.name}</strong>. Votre dossier d&apos;inscription
                sera vérifié par notre équipe avant l&apos;activation définitive
                de votre boutique.
              </p>

              {/* 1. Mobile Money (Airtel Money & Moov Money) */}
              <div
                className={`rounded-2xl border-2 p-4 transition ${
                  intendedPaymentProvider === "airtel_money" ||
                  intendedPaymentProvider === "moov_money"
                    ? "border-[#F5B700] bg-[#FFFDF2]"
                    : "border-slate-200 bg-white"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFF3CC] text-[#071124]">
                    <Smartphone className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-extrabold text-[#0B1B36]">
                      Mobile Money
                    </p>
                    <p className="text-xs text-slate-600">
                      Airtel Money ou Moov Money
                    </p>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2.5">
                  {(
                    [
                      { code: "airtel_money", label: "Airtel Money" },
                      { code: "moov_money", label: "Moov Money" },
                    ] as const
                  ).map((mm) => {
                    const selected = intendedPaymentProvider === mm.code;
                    return (
                      <button
                        key={mm.code}
                        type="button"
                        onClick={() => {
                          setIntendedPaymentProvider(mm.code);
                          setPaymentMethodConfirmed(true);
                          setErrorMessage(null);
                        }}
                        className={`rounded-xl border-2 px-3 py-2.5 text-xs font-bold transition ${
                          selected
                            ? "border-[#071124] bg-[#071124] text-[#F5B700]"
                            : "border-slate-200 bg-white text-[#0B1B36] hover:border-slate-300"
                        }`}
                      >
                        {mm.label}
                      </button>
                    );
                  })}
                </div>

                {(intendedPaymentProvider === "airtel_money" ||
                  intendedPaymentProvider === "moov_money") && (
                  <div className="mt-3 space-y-2 rounded-xl bg-white p-3 text-xs text-slate-700 ring-1 ring-slate-200">
                    <p className="font-semibold text-[#0B1B36]">
                      {localPaymentMethods.find(
                        (m) => m.code === intendedPaymentProvider
                      )?.instructionText ??
                        "Les coordonnées Mobile Money officielles vous seront communiquées dès validation de votre dossier d'inscription (ou déposez votre reçu après validation)."}
                    </p>
                  </div>
                )}
              </div>

              {/* 2. Paiement en espèces (Cash / Agence) */}
              <button
                type="button"
                onClick={() => {
                  setIntendedPaymentProvider("cash_agency");
                  setPaymentMethodConfirmed(true);
                  setErrorMessage(null);
                }}
                className={`flex w-full items-start gap-3 rounded-2xl border-2 p-4 text-left transition ${
                  intendedPaymentProvider === "cash_agency"
                    ? "border-[#F5B700] bg-[#FFFDF2]"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    intendedPaymentProvider === "cash_agency"
                      ? "bg-[#071124] text-[#F5B700]"
                      : "bg-emerald-50 text-[#16A34A]"
                  }`}
                >
                  <Banknote className="h-5 w-5" />
                </span>
                <div className="flex-1">
                  <p className="text-sm font-extrabold text-[#0B1B36]">
                    En espèces (Cash / Agence)
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {localPaymentMethods.find((m) => m.code === "cash_agency")
                      ?.instructionText ??
                      "Règlement en espèces auprès de l'agence LIVRET EXPRESS ou lors de l'activation après validation de votre dossier."}
                  </p>
                </div>
              </button>

              {/* 3. Carte bancaire Stripe (conservé prêt pour ajout ultérieur) */}
              <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/80 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-200 text-slate-700">
                      <CreditCard className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-sm font-extrabold text-[#0B1B36]">
                        Carte bancaire (Stripe)
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {stripeConfigured
                          ? "Connecteur Stripe prêt pour l'activation après validation du dossier."
                          : "Option prête pour votre futur compte Stripe (non encore connecté). En attendant, choisissez Mobile Money ou En espèces ci-dessus."}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-slate-200 px-2.5 py-0.5 text-[10px] font-bold text-slate-700">
                    {stripeConfigured ? "Disponible après validation" : "Bientôt prêt"}
                  </span>
                </div>
              </div>

              {(intendedPaymentProvider === "airtel_money" ||
                intendedPaymentProvider === "moov_money" ||
                intendedPaymentProvider === "cash_agency") && (
                <div>
                  <label
                    htmlFor="onboarding-payment-ref"
                    className="mb-1 block text-xs font-bold text-[#0B1B36]"
                  >
                    Référence de transaction ou numéro de reçu{" "}
                    <span className="font-normal text-slate-500">
                      (facultatif — vous pourrez aussi payer après validation
                      du dossier)
                    </span>
                  </label>
                  <input
                    id="onboarding-payment-ref"
                    type="text"
                    value={intendedPaymentReference}
                    onChange={(e) => setIntendedPaymentReference(e.target.value)}
                    placeholder="Ex. : ID SMS Airtel/Moov ou n° reçu caisse"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#071124]"
                  />
                </div>
              )}

              {awaitingEmailVerification && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
                  <strong>Étape e-mail restante :</strong> cliquez sur{" "}
                  <strong>« Valider ce choix et revenir »</strong> puis saisissez
                  le code de confirmation reçu par e-mail avant de soumettre
                  votre demande.
                </div>
              )}

              {errorMessage && (
                <p
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
                >
                  {errorMessage}
                </p>
              )}

              <div className="flex flex-col-reverse gap-2.5 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setPaymentMethodConfirmed(true);
                    setPaymentWindowOpen(false);
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-slate-300 bg-white px-5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Valider ce choix et revenir
                </button>

                <button
                  type="button"
                  disabled={isSubmittingDossier || !canSubmitDossier}
                  onClick={() => {
                    setPaymentMethodConfirmed(true);
                    void submitDossierToSupabase();
                  }}
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full bg-[#F5B700] px-6 text-sm font-bold text-[#071124] shadow-md transition hover:bg-[#ffca28] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Check className="h-4 w-4 stroke-[3]" />
                  <span>
                    {isSubmittingDossier
                      ? "Envoi du dossier..."
                      : awaitingEmailVerification
                        ? "Confirmez d'abord votre e-mail"
                        : "Confirmer et soumettre ma demande"}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modale lecture intégrale scopée au profil et à la formule */}
      <FullLegalReaderModal
        mode={openLegalMode}
        profileChoice={resolvedProfile}
        planChoice={
          resolvedProfile === "merchant" && step < 4
            ? "all_merchant_plans"
            : intendedPlanCode
        }
        cguVersion={cguDoc?.version ?? OFFICIAL_CGU_VERSION}
        privacyVersion={privacyDoc?.version ?? OFFICIAL_PRIVACY_VERSION}
        onClose={() => setOpenLegalMode(null)}
      />
    </form>
  );
}
