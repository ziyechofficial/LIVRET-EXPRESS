import type { AppLanguage } from "@/lib/i18n/translations";
import type { PublicProfileChoice } from "@/schemas/kyc";

export interface RegistrationTranslations {
  heroTitle: string;
  heroSubtitle: string;
  chooseProfileTitle: string;
  profiles: Record<
    PublicProfileChoice,
    { title: string; subtitle: string; badgeLabel: string }
  >;
  internalAccountsNote: string;
  selectProfileError: string;
  continueBtn: string;
  alreadyAccount: string;
  signInLink: string;
  homeLink: string;
  prevStepAria: string;
  stepLabels: Record<1 | 2 | 3 | 4, string>;
  activeSessionBeforeEmail: string;
  activeSessionAfterEmail: string;
  newAccountBtn: string;
  personalInfoTitle: string;
  lastNameLabel: string;
  lastNamePlaceholder: string;
  firstNameLabel: string;
  firstNamePlaceholder: string;
  phoneLabel: string;
  phonePlaceholder: string;
  emailLabel: string;
  emailPlaceholder: string;
  districtLabel: string;
  securityTitle: string;
  passwordAlreadySetBadge: string;
  passwordLabel: string;
  confirmPasswordLabel: string;
  keepCurrentPasswordPlaceholder: string;
  confirmNewPasswordPlaceholder: string;
  showHidePasswordAria: string;
  passwordRulesTitle: string;
  passwordMinLenRule: string;
  idTitle: string;
  idDescPassport: string;
  idDescNni: string;
  nniLabel: string;
  passportLabel: string;
  frontNniLabel: string;
  frontNniDesc: string;
  backNniLabel: string;
  backNniDesc: string;
  passportFrontLabel: string;
  passportFrontDesc: string;
  liveCaptureTitle: string;
  liveCaptureDesc: string;
  selfieTitle: string;
  selfieSubtitle: string;
  selfieLabel: string;
  selfieDesc: string;
  selfieTipsTitle: string;
  selfieTips: [string, string, string];
  choosePlanTitle: string;
  choosePlanSubtitle: string;
  mostComplete: string;
  perMonth: string;
  paymentTitle: (planName: string) => string;
  paymentPrompt: string;
  editPaymentBtn: string;
  goToPaymentBtn: string;
  summaryTitle: (profileTitle: string) => string;
  summaryFullName: string;
  summaryPhone: string;
  summaryEmail: string;
  summaryDocs: string;
  summaryDocsReadyPassport: string;
  summaryDocsReadyNni: string;
  emailConfirmTitle: (email: string) => string;
  emailConfirmHint: string;
  codePlaceholder: string;
  confirmCodeBtn: string;
  verifyingBtn: string;
  resendBtn: string;
  sendingBtn: string;
  waitSeconds: (s: number) => string;
  alreadyClickedLinkBtn: string;
  checkingBtn: string;
  fixEmailPasswordBtn: string;
  teamValidationTitle: string;
  teamValidationDesc: (countText: string) => string;
  passportCountText: string;
  nniCountText: string;
  recoveryTitle: (email: string) => string;
  recoveryHint: string;
  sendRecoveryCodeBtn: string;
  resendRecoveryCodeBtn: string;
  sendingCodeBtn: string;
  resendSignupLinkBtn: string;
  goToLoginBtn: string;
  validateRecoveryCodeBtn: string;
  prevBtn: string;
  nextBtn: string;
  preparingAccountBtn: string;
  confirmEmailFirstBtn: string;
  payAndSubmitBtn: string;
  submitApplicationBtn: string;
  submittingBtn: string;
  successTitle: string;
  successSubtitleBeforeProfile: string;
  successSubtitleAfterProfile: string;
  successPendingLine: string;
  trackMyApplicationBtn: string;
  backHomeBtn: string;
}

export const REGISTRATION_TRANSLATIONS: Record<
  AppLanguage,
  RegistrationTranslations
> = {
  fr: {
    heroTitle: "Créer un compte",
    heroSubtitle:
      "Rejoignez LIVRET EXPRESS et gérez vos commandes, stocks et livraisons en toute simplicité.",
    chooseProfileTitle: "Choisissez votre profil",
    profiles: {
      merchant: {
        title: "Commerçant",
        subtitle: "Gérez votre boutique et vos commandes",
        badgeLabel: "Inscription — Commerçant",
      },
      courier: {
        title: "Livreur",
        subtitle: "Effectuez les livraisons",
        badgeLabel: "Inscription — Livreur",
      },
      closer: {
        title: "Closer (Téléopérateur)",
        subtitle: "Confirmez les commandes des clients",
        badgeLabel: "Inscription — Closer",
      },
      courier_closer: {
        title: "Livreur & Closer (Interface fusionnée)",
        subtitle:
          "Cumulez livraisons et confirmation Closer avec le même e-mail",
        badgeLabel: "Inscription — Livreur & Closer",
      },
    },
    internalAccountsNote:
      "Les comptes internes Direction et Administrateur ne s'inscrivent pas depuis cet écran public : ils sont créés uniquement en interne par la Direction.",
    selectProfileError:
      "Veuillez sélectionner votre profil (Commerçant, Livreur ou Closer) pour continuer.",
    continueBtn: "Continuer",
    alreadyAccount: "Vous avez déjà un compte ?",
    signInLink: "Se connecter",
    homeLink: "Accueil",
    prevStepAria: "Revenir à l'étape précédente",
    stepLabels: {
      1: "Informations personnelles & sécurité",
      2: "Vérification d'identité (caméra)",
      3: "Photo (Selfie en direct)",
      4: "Finalisation de la demande",
    },
    activeSessionBeforeEmail: "Session active :",
    activeSessionAfterEmail:
      "Vous pouvez poursuivre avec ce compte ou saisir une autre adresse e-mail.",
    newAccountBtn: "Nouveau compte",
    personalInfoTitle: "Informations personnelles",
    lastNameLabel: "Nom",
    lastNamePlaceholder: "Ex. : Moussa",
    firstNameLabel: "Prénom",
    firstNamePlaceholder: "Ex. : Ali",
    phoneLabel: "Numéro de téléphone",
    phonePlaceholder: "Ex. : 66 00 00 00",
    emailLabel: "Adresse e-mail",
    emailPlaceholder: "Ex. : contact@boutique.com",
    districtLabel: "Quartier (résidence / activité)",
    securityTitle: "Sécurité du compte",
    passwordAlreadySetBadge: "Mot de passe déjà défini (optionnel pour modifier)",
    passwordLabel: "Mot de passe",
    confirmPasswordLabel: "Confirmer le mot de passe",
    keepCurrentPasswordPlaceholder: "Laisser vide pour conserver l'actuel",
    confirmNewPasswordPlaceholder: "Confirmer le nouveau mot de passe",
    showHidePasswordAria: "Afficher ou masquer le mot de passe",
    passwordRulesTitle: "Le mot de passe doit contenir :",
    passwordMinLenRule: "Au moins 8 caractères",
    idTitle: "Pièces d'identité",
    idDescPassport:
      "Filmez en direct uniquement la page d'identité (avec photo et numéro) de votre passeport. Aucun verso n'est demandé.",
    idDescNni:
      "Filmez directement le recto et le verso de votre NNI avec votre caméra. L'importation d'image est désactivée.",
    nniLabel: "Numéro National d'Identification (NNI)",
    passportLabel: "Passeport (1 photo)",
    frontNniLabel: "Recto du NNI",
    frontNniDesc: "Filmez la face avant complète, nette et bien éclairée.",
    backNniLabel: "Verso du NNI",
    backNniDesc: "Filmez la face arrière complète de votre NNI.",
    passportFrontLabel: "Page d'identité du Passeport (photo et numéro)",
    passportFrontDesc:
      "Filmez en direct la page complète comportant votre photo et le numéro du passeport (une seule photo requise).",
    liveCaptureTitle: "Capture directe obligatoire :",
    liveCaptureDesc:
      "Les photos doivent être prises en direct avec votre caméra et sont stockées dans un espace strictement privé. Les documents doivent être nets et lisibles.",
    selfieTitle: "Selfie de vérification automatique",
    selfieSubtitle:
      "Regardez la caméra bien en face : l'application vérifie automatiquement qu'il s'agit d'une personne humaine vivante puis prend la photo.",
    selfieLabel: "Selfie en direct (vérification humaine)",
    selfieDesc:
      "Centrez votre visage dans l'ovale et clignez des yeux : la capture se déclenche automatiquement.",
    selfieTipsTitle: "Conseils :",
    selfieTips: [
      "Votre visage doit être bien visible.",
      "Évitez les lunettes de soleil ou un chapeau.",
      "Utilisez un endroit bien éclairé.",
    ],
    choosePlanTitle: "Choisissez votre formule",
    choosePlanSubtitle:
      "Sélectionnez votre abonnement puis ouvrez la fenêtre de paiement pour choisir votre mode de règlement (Mobile Money, Espèces ou Stripe).",
    mostComplete: "Le plus complet",
    perMonth: "/ mois",
    paymentTitle: (planName) => `Paiement de l'abonnement (${planName})`,
    paymentPrompt:
      "Mode de paiement à choisir : Mobile Money, Espèces ou Stripe",
    editPaymentBtn: "Modifier le paiement",
    goToPaymentBtn: "Passer au paiement",
    summaryTitle: (profileTitle) =>
      `Récapitulatif de votre demande (${profileTitle})`,
    summaryFullName: "Nom complet",
    summaryPhone: "Téléphone",
    summaryEmail: "Adresse e-mail",
    summaryDocs: "Pièces d'identité & selfie",
    summaryDocsReadyPassport: "Passeport (1 photo) & Selfie prêts",
    summaryDocsReadyNni: "Recto, Verso & Selfie prêts",
    emailConfirmTitle: (email) => `Confirmation e-mail requise (${email})`,
    emailConfirmHint:
      "Ouvrez le lien reçu par e-mail (vérifiez vos spams) ou saisissez le code de confirmation s'il figure dans l'e-mail, puis soumettez votre dossier.",
    codePlaceholder: "Code reçu (ex. : 123456)",
    confirmCodeBtn: "Confirmer avec le code",
    verifyingBtn: "Vérification...",
    resendBtn: "Renvoyer l'e-mail / code",
    sendingBtn: "Envoi...",
    waitSeconds: (s) => `Patienter (${s}s)`,
    alreadyClickedLinkBtn: "J'ai déjà cliqué sur le lien",
    checkingBtn: "Vérification...",
    fixEmailPasswordBtn: "Corriger e-mail / mot de passe",
    teamValidationTitle: "Validation par notre équipe :",
    teamValidationDesc: (countText) =>
      `Votre demande et vos ${countText} sont envoyées de manière sécurisée pour vérification manuelle avant l'activation de votre compte.`,
    passportCountText: "2 captures caméra (Passeport + Selfie humain)",
    nniCountText: "3 captures caméra (NNI recto/verso + Selfie humain)",
    recoveryTitle: (email) => `Reprise ou vérification pour (${email})`,
    recoveryHint:
      "Si vous avez déjà commencé une inscription avec cette adresse sans la terminer, demandez un e-mail de reprise envoyé uniquement au propriétaire de cette boîte mail :",
    sendRecoveryCodeBtn: "Recevoir un lien / code par e-mail",
    resendRecoveryCodeBtn: "Renvoyer le lien / code",
    sendingCodeBtn: "Envoi...",
    resendSignupLinkBtn: "Renvoyer le lien d'inscription",
    goToLoginBtn: "Aller à la connexion",
    validateRecoveryCodeBtn: "Valider le code et continuer",
    prevBtn: "Précédent",
    nextBtn: "Suivant",
    preparingAccountBtn: "Préparation...",
    confirmEmailFirstBtn: "Confirmez d'abord votre e-mail ci-dessus",
    payAndSubmitBtn: "Passer au paiement & soumettre",
    submitApplicationBtn: "Soumettre ma demande",
    submittingBtn: "Envoi en cours...",
    successTitle: "Demande d'inscription envoyée !",
    successSubtitleBeforeProfile: "Votre dossier",
    successSubtitleAfterProfile: "a été transmis avec succès. Il est actuellement :",
    successPendingLine: "En attente de vérification par notre équipe.",
    trackMyApplicationBtn: "Suivre l'état de mon dossier",
    backHomeBtn: "Retour à l'accueil",
  },
  en: {
    heroTitle: "Create an account",
    heroSubtitle:
      "Join LIVRET EXPRESS and manage your orders, stock, and deliveries with full visibility.",
    chooseProfileTitle: "Choose your profile",
    profiles: {
      merchant: {
        title: "Merchant",
        subtitle: "Manage your store and orders",
        badgeLabel: "Registration — Merchant",
      },
      courier: {
        title: "Courier",
        subtitle: "Handle deliveries",
        badgeLabel: "Registration — Courier",
      },
      closer: {
        title: "Closer (Call operator)",
        subtitle: "Confirm customer orders by phone",
        badgeLabel: "Registration — Closer",
      },
      courier_closer: {
        title: "Courier & Closer (Merged workspace)",
        subtitle:
          "Combine delivery routes and Closer confirmations with one email",
        badgeLabel: "Registration — Courier & Closer",
      },
    },
    internalAccountsNote:
      "Internal Management and Administrator accounts cannot sign up publicly: they are created strictly by Management.",
    selectProfileError:
      "Please select your profile (Merchant, Courier, or Closer) to continue.",
    continueBtn: "Continue",
    alreadyAccount: "Already have an account?",
    signInLink: "Sign in",
    homeLink: "Home",
    prevStepAria: "Go back to previous step",
    stepLabels: {
      1: "Personal details & security",
      2: "ID verification (live camera)",
      3: "Photo (Live selfie)",
      4: "Final submission",
    },
    activeSessionBeforeEmail: "Active session:",
    activeSessionAfterEmail:
      "You can continue with this account or switch to another email address.",
    newAccountBtn: "New account",
    personalInfoTitle: "Personal information",
    lastNameLabel: "Last name",
    lastNamePlaceholder: "e.g. Moussa",
    firstNameLabel: "First name",
    firstNamePlaceholder: "e.g. Ali",
    phoneLabel: "Phone number",
    phonePlaceholder: "e.g. 66 00 00 00",
    emailLabel: "Email address",
    emailPlaceholder: "e.g. contact@store.com",
    districtLabel: "District (residence / activity)",
    securityTitle: "Account security",
    passwordAlreadySetBadge: "Password already set (optional to change)",
    passwordLabel: "Password",
    confirmPasswordLabel: "Confirm password",
    keepCurrentPasswordPlaceholder: "Leave empty to keep current password",
    confirmNewPasswordPlaceholder: "Confirm new password",
    showHidePasswordAria: "Show or hide password",
    passwordRulesTitle: "Your password must include:",
    passwordMinLenRule: "At least 8 characters",
    idTitle: "Identity documents",
    idDescPassport:
      "Capture only the photo & passport number page live with your camera. No back photo is requested.",
    idDescNni:
      "Capture both the front and back of your NNI card live with your camera. Gallery upload is disabled.",
    nniLabel: "National ID Card (NNI)",
    passportLabel: "Passport (1 photo)",
    frontNniLabel: "Front of NNI",
    frontNniDesc: "Capture the full front side clearly in good light.",
    backNniLabel: "Back of NNI",
    backNniDesc: "Capture the full back side of your NNI.",
    passportFrontLabel: "Passport identity page (photo & number)",
    passportFrontDesc:
      "Capture the full page containing your photo and passport number (only 1 photo required).",
    liveCaptureTitle: "Live capture required:",
    liveCaptureDesc:
      "Photos must be taken live with your camera and are stored in a strictly private space. Ensure documents are sharp and readable.",
    selfieTitle: "Automatic verification selfie",
    selfieSubtitle:
      "Look straight into the camera: the app verifies a live human face and captures the selfie automatically.",
    selfieLabel: "Live selfie (human verification)",
    selfieDesc:
      "Center your face inside the oval and blink: capture triggers automatically.",
    selfieTipsTitle: "Tips:",
    selfieTips: [
      "Keep your face clearly visible.",
      "Avoid sunglasses or hats.",
      "Use a well-lit area.",
    ],
    choosePlanTitle: "Choose your plan",
    choosePlanSubtitle:
      "Select your monthly subscription and open the payment window to pick Mobile Money, Cash, or Stripe.",
    mostComplete: "Most complete",
    perMonth: "/ month",
    paymentTitle: (planName) => `Subscription payment (${planName})`,
    paymentPrompt: "Payment method to select: Mobile Money, Cash, or Stripe",
    editPaymentBtn: "Edit payment",
    goToPaymentBtn: "Select payment",
    summaryTitle: (profileTitle) => `Application summary (${profileTitle})`,
    summaryFullName: "Full name",
    summaryPhone: "Phone",
    summaryEmail: "Email address",
    summaryDocs: "ID documents & selfie",
    summaryDocsReadyPassport: "Passport (1 photo) & Selfie ready",
    summaryDocsReadyNni: "Front, Back & Selfie ready",
    emailConfirmTitle: (email) => `Email confirmation required (${email})`,
    emailConfirmHint:
      "Open the link sent to your email (check spam) or enter the verification code if shown in the email, then submit your application.",
    codePlaceholder: "Received code (e.g. 123456)",
    confirmCodeBtn: "Confirm with code",
    verifyingBtn: "Verifying...",
    resendBtn: "Resend email / code",
    sendingBtn: "Sending...",
    waitSeconds: (s) => `Wait (${s}s)`,
    alreadyClickedLinkBtn: "I already clicked the link",
    checkingBtn: "Checking...",
    fixEmailPasswordBtn: "Fix email / password",
    teamValidationTitle: "Manual team review:",
    teamValidationDesc: (countText) =>
      `Your application and ${countText} are transmitted securely for manual review before account activation.`,
    passportCountText: "2 camera captures (Passport + Human selfie)",
    nniCountText: "3 camera captures (NNI front/back + Human selfie)",
    recoveryTitle: (email) => `Resume or verify (${email})`,
    recoveryHint:
      "If you previously started an unfinished registration with this address, request a recovery email sent only to the inbox owner:",
    sendRecoveryCodeBtn: "Send recovery link / code",
    resendRecoveryCodeBtn: "Resend link / code",
    sendingCodeBtn: "Sending...",
    resendSignupLinkBtn: "Resend signup link",
    goToLoginBtn: "Go to sign in",
    validateRecoveryCodeBtn: "Verify code and continue",
    prevBtn: "Previous",
    nextBtn: "Next",
    preparingAccountBtn: "Preparing...",
    confirmEmailFirstBtn: "Confirm your email above first",
    payAndSubmitBtn: "Choose payment & submit",
    submitApplicationBtn: "Submit application",
    submittingBtn: "Submitting...",
    successTitle: "Application submitted!",
    successSubtitleBeforeProfile: "Your",
    successSubtitleAfterProfile:
      "application has been transmitted successfully. Current status:",
    successPendingLine: "Pending manual review by our team.",
    trackMyApplicationBtn: "Track my application",
    backHomeBtn: "Back to home",
  },
  ar: {
    heroTitle: "إنشاء حساب",
    heroSubtitle:
      "انضم إلى LIVRET EXPRESS وأدِر طلباتك ومخزونك وتوصيلاتك بكل سهولة وموثوقية.",
    chooseProfileTitle: "اختر نوع حسابك",
    profiles: {
      merchant: {
        title: "تاجر",
        subtitle: "أدِر متجرك وطلباتك",
        badgeLabel: "تسجيل — تاجر",
      },
      courier: {
        title: "مندوب توصيل",
        subtitle: "نفّذ مهام التوصيل",
        badgeLabel: "تسجيل — مندوب توصيل",
      },
      closer: {
        title: "مؤكِّد طلبات (Closer)",
        subtitle: "أكد طلبات العملاء عبر الهاتف",
        badgeLabel: "تسجيل — مؤكِّد طلبات",
      },
      courier_closer: {
        title: "مندوب توصيل ومؤكِّد (واجهة مدمجة)",
        subtitle: "اجمع بين التوصيل وتأكيد الطلبات بنفس البريد الإلكتروني",
        badgeLabel: "تسجيل — مندوب ومؤكِّد",
      },
    },
    internalAccountsNote:
      "لا يتم التسجيل لحسابات الإدارة العامة والمسؤولين من هذه الواجهة العامة؛ يتم إنشاؤها داخلياً فقط من قِبل الإدارة.",
    selectProfileError:
      "يرجى اختيار ملفك (تاجر، مندوب توصيل أو مؤكِّد) للمتابعة.",
    continueBtn: "متابعة",
    alreadyAccount: "لديك حساب بالفعل؟",
    signInLink: "تسجيل الدخول",
    homeLink: "الرئيسية",
    prevStepAria: "العودة إلى الخطوة السابقة",
    stepLabels: {
      1: "المعلومات الشخصية والأمان",
      2: "التحقق من الهوية (الكاميرا)",
      3: "الصورة الشخصية (سيلفي مباشر)",
      4: "إرسال الطلب النهائي",
    },
    activeSessionBeforeEmail: "الجلسة النشطة:",
    activeSessionAfterEmail:
      "يمكنك المتابعة بهذا الحساب أو استخدام بريد إلكتروني آخر.",
    newAccountBtn: "حساب جديد",
    personalInfoTitle: "المعلومات الشخصية",
    lastNameLabel: "اسم العائلة",
    lastNamePlaceholder: "مثال: موسى",
    firstNameLabel: "الاسم الأول",
    firstNamePlaceholder: "مثال: علي",
    phoneLabel: "رقم الهاتف",
    phonePlaceholder: "مثال: 66 00 00 00",
    emailLabel: "البريد الإلكتروني",
    emailPlaceholder: "مثال: contact@boutique.com",
    districtLabel: "الحي (السكن / النشاط)",
    securityTitle: "أمان الحساب",
    passwordAlreadySetBadge: "تم تعيين كلمة المرور مسبقاً (التعديل اختياري)",
    passwordLabel: "كلمة المرور",
    confirmPasswordLabel: "تأكيد كلمة المرور",
    keepCurrentPasswordPlaceholder: "اتركه فارغاً للاحتفاظ بالحالية",
    confirmNewPasswordPlaceholder: "أكّد كلمة المرور الجديدة",
    showHidePasswordAria: "إظهار أو إخفاء كلمة المرور",
    passwordRulesTitle: "يجب أن تحتوي كلمة المرور على:",
    passwordMinLenRule: "8 أحرف على الأقل",
    idTitle: "وثائق الهوية",
    idDescPassport:
      "صوّر مباشرة صفحة الهوية (التي تحتوي على الصورة والرقم) في جواز السفر فقط. لا يُطلب الوجه الخلفي.",
    idDescNni:
      "صوّر مباشرة الوجه الأمامي والخلفي لبطاقة الهوية (NNI) بالكاميرا. رفع الصور من المعرض غير متاح.",
    nniLabel: "بطاقة الهوية الوطنية (NNI)",
    passportLabel: "جواز السفر (صورة واحدة)",
    frontNniLabel: "الوجه الأمامي لبطاقة NNI",
    frontNniDesc: "صوّر الوجه الأمامي كاملاً بوضوح وإضاءة جيدة.",
    backNniLabel: "الوجه الخلفي لبطاقة NNI",
    backNniDesc: "صوّر الوجه الخلفي كاملاً لبطاقة NNI.",
    passportFrontLabel: "صفحة الهوية في جواز السفر (الصورة والرقم)",
    passportFrontDesc:
      "صوّر مباشرة الصفحة الكاملة التي تتضمن صورتك ورقم الجواز (صورة واحدة فقط).",
    liveCaptureTitle: "التقاط مباشر إلزامي:",
    liveCaptureDesc:
      "يجب التقاط الصور مباشرة بالكاميرا وتُحفظ في مساحة خاصة محمية. يجب أن تكون الوثائق واضحة ومقروءة.",
    selfieTitle: "صورة تحقق ذاتية تلقائية (سيلفي)",
    selfieSubtitle:
      "انظر مباشرة نحو الكاميرا: يتحقق التطبيق تلقائياً من وجود شخص بشري حي ثم يلتقط الصورة.",
    selfieLabel: "سيلفي مباشر (تحقق بشري)",
    selfieDesc:
      "وسّط وجهك داخل الإطار البيضاوي وارمش بعينيك لالتقاط الصورة تلقائياً.",
    selfieTipsTitle: "نصائح:",
    selfieTips: [
      "يجب أن يكون وجهك ظاهراً بوضوح.",
      "تجنّب النظارات الشمسية أو القبعات.",
      "استخدم مكاناً جيد الإضاءة.",
    ],
    choosePlanTitle: "اختر باقتك",
    choosePlanSubtitle:
      "اختر اشتراكك ثم افتح نافذة الدفع لتحديد وسيلة الدفع (Mobile Money، نقداً أو Stripe).",
    mostComplete: "الأكثر شمولاً",
    perMonth: "/ شهرياً",
    paymentTitle: (planName) => `دفع الاشتراك (${planName})`,
    paymentPrompt:
      "اختر وسيلة الدفع: Mobile Money أو نقداً أو Stripe",
    editPaymentBtn: "تعديل الدفع",
    goToPaymentBtn: "الانتقال إلى الدفع",
    summaryTitle: (profileTitle) => `ملخص طلبك (${profileTitle})`,
    summaryFullName: "الاسم الكامل",
    summaryPhone: "الهاتف",
    summaryEmail: "البريد الإلكتروني",
    summaryDocs: "وثائق الهوية والسيلفي",
    summaryDocsReadyPassport: "جواز السفر (صورة واحدة) والسيلفي جاهزان",
    summaryDocsReadyNni: "الوجه الأمامي والخلفي والسيلفي جاهزة",
    emailConfirmTitle: (email) => `مطلوب تأكيد البريد الإلكتروني (${email})`,
    emailConfirmHint:
      "افتح الرابط المرسل إلى بريدك (تحقق من الرسائل غير المرغوب فيها) أو أدخل رمز التأكيد إن ورد في الرسالة، ثم أرسل ملفك.",
    codePlaceholder: "الرمز المستلم (مثال: 123456)",
    confirmCodeBtn: "تأكيد بالرمز",
    verifyingBtn: "جارٍ التحقق...",
    resendBtn: "إعادة إرسال البريد / الرمز",
    sendingBtn: "جارٍ الإرسال...",
    waitSeconds: (s) => `انتظر (${s} ث)`,
    alreadyClickedLinkBtn: "لقد نقرتُ على الرابط مسبقاً",
    checkingBtn: "جارٍ التحقق...",
    fixEmailPasswordBtn: "تعديل البريد / كلمة المرور",
    teamValidationTitle: "المراجعة من قِبل فريقنا:",
    teamValidationDesc: (countText) =>
      `يتم إرسال طلبك و${countText} بأمان للمراجعة اليدوية قبل تفعيل حسابك.`,
    passportCountText: "لقطتي كاميرا (جواز السفر + سيلفي بشري)",
    nniCountText: "3 لقطات كاميرا (البطاقة أمامي/خلفي + سيلفي بشري)",
    recoveryTitle: (email) => `استكمال أو تحقق للبريد (${email})`,
    recoveryHint:
      "إذا كنت قد بدأت تسجيلاً غير مكتمل بهذا البريد مسبقاً، اطلب رسالة استكمال تُرسل فقط إلى مالك هذا البريد:",
    sendRecoveryCodeBtn: "استلام رابط / رمز عبر البريد",
    resendRecoveryCodeBtn: "إعادة إرسال الرابط / الرمز",
    sendingCodeBtn: "جارٍ الإرسال...",
    resendSignupLinkBtn: "إعادة إرسال رابط التسجيل",
    goToLoginBtn: "الذهاب لتسجيل الدخول",
    validateRecoveryCodeBtn: "تأكيد الرمز والمتابعة",
    prevBtn: "السابق",
    nextBtn: "التالي",
    preparingAccountBtn: "جارٍ الإعداد...",
    confirmEmailFirstBtn: "أكّد بريدك الإلكتروني أعلاه أولاً",
    payAndSubmitBtn: "اختيار الدفع وإرسال الطلب",
    submitApplicationBtn: "إرسال طلبي",
    submittingBtn: "جارٍ الإرسال...",
    successTitle: "تم إرسال طلب التسجيل!",
    successSubtitleBeforeProfile: "تم إرسال ملفك (",
    successSubtitleAfterProfile: ") بنجاح. حالته الحالية:",
    successPendingLine: "بانتظار المراجعة والتحقق من قِبل فريقنا.",
    trackMyApplicationBtn: "متابعة حالة ملفي",
    backHomeBtn: "العودة إلى الرئيسية",
  },
};
