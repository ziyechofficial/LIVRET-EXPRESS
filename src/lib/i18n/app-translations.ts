import type { AppLanguage } from "@/lib/i18n/translations";
import type { OrderStatus } from "@/types/database.types";

export const ROLE_LABELS_BY_LANG: Record<
  AppLanguage,
  {
    direction: string;
    admin: string;
    merchant_standard: string;
    merchant_pro: string;
    merchant_pro_max: string;
    closer: string;
    courier: string;
    courier_closer: string;
  }
> = {
  fr: {
    direction: "Direction",
    admin: "Administrateur",
    merchant_standard: "Commerçant Standard",
    merchant_pro: "Commerçant PRO",
    merchant_pro_max: "Commerçant PRO MAX",
    closer: "Closer",
    courier: "Livreur",
    courier_closer: "Livreur & Closer",
  },
  en: {
    direction: "Management",
    admin: "Administrator",
    merchant_standard: "Standard Merchant",
    merchant_pro: "PRO Merchant",
    merchant_pro_max: "PRO MAX Merchant",
    closer: "Closer",
    courier: "Courier",
    courier_closer: "Courier & Closer",
  },
  ar: {
    direction: "الإدارة العامة",
    admin: "المسؤول",
    merchant_standard: "تاجر Standard",
    merchant_pro: "تاجر PRO",
    merchant_pro_max: "تاجر PRO MAX",
    closer: "مؤكِّد الطلبات",
    courier: "مندوب التوصيل",
    courier_closer: "مندوب توصيل ومؤكِّد",
  },
};

export const ORDER_STATUS_LABELS_BY_LANG: Record<
  AppLanguage,
  Record<OrderStatus, string>
> = {
  fr: {
    new: "Nouvelle",
    pending_confirmation: "À confirmer",
    confirmed: "Confirmée",
    preparing: "En préparation",
    ready_for_pickup: "Prête à récupérer",
    picked_up: "Récupérée",
    in_transit: "En cours de livraison",
    delivered: "Livrée",
    delivery_failed: "Échec livraison",
    returned_to_warehouse: "Retournée entrepôt",
    returned_to_merchant: "Retournée commerçant",
    canceled: "Annulée",
    refunded: "Remboursée",
  },
  en: {
    new: "New",
    pending_confirmation: "Pending confirmation",
    confirmed: "Confirmed",
    preparing: "Preparing",
    ready_for_pickup: "Ready for pickup",
    picked_up: "Picked up",
    in_transit: "In transit",
    delivered: "Delivered",
    delivery_failed: "Delivery failed",
    returned_to_warehouse: "Returned to warehouse",
    returned_to_merchant: "Returned to merchant",
    canceled: "Canceled",
    refunded: "Refunded",
  },
  ar: {
    new: "جديد",
    pending_confirmation: "بانتظار التأكيد",
    confirmed: "مؤكد",
    preparing: "قيد التحضير",
    ready_for_pickup: "جاهز للاستلام",
    picked_up: "تم الاستلام",
    in_transit: "قيد التوصيل",
    delivered: "تم التوصيل",
    delivery_failed: "فشل التوصيل",
    returned_to_warehouse: "مُرجَع للمستودع",
    returned_to_merchant: "مُرجَع للتاجر",
    canceled: "ملغى",
    refunded: "مسترد",
  },
};

export interface AuthTranslations {
  loginTitle: string;
  loginSubtitle: string;
  emailLabel: string;
  emailPlaceholder: string;
  passwordLabel: string;
  forgotLink: string;
  showPassword: string;
  hidePassword: string;
  submitLogin: string;
  submittingLogin: string;
  noAccountYet: string;
  signUpLink: string;
  invalidInput: string;
  invalidCredentials: string;
  attemptsRemaining: (n: number) => string;
  forgotSuggestionAfter3: string;
  rateLimitedMessage: (minutes: number, seconds: number) => string;
  emailNotConfirmed: string;
  resendConfirmationBtn: string;
  resendingConfirmationBtn: string;
  resendConfirmationSuccess: (email: string) => string;
  resendRateLimited: string;
  resendError: string;
  resendConfigError: string;
  serviceUnavailable: string;
  callbackErrors: {
    lien_expire: string;
    lien_invalide: string;
    confirmation_invalide: string;
    session_absente: string;
    configuration: string;
  };
  forgotTitle: string;
  forgotSubtitle: string;
  sendResetLink: string;
  sendingResetLink: string;
  resetEmailInvalid: string;
  resetConfigError: string;
  resetRateLimitError: string;
  resetGenericError: string;
  resetSentSuccess: string;
  backToLogin: string;
  resetPageTitle: string;
  resetPageSubtitle: string;
  checkingLink: string;
  missingOrExpiredLink: string;
  newPasswordLabel: string;
  newPasswordPlaceholder: string;
  confirmPasswordLabel: string;
  confirmPasswordPlaceholder: string;
  passwordTooShort: string;
  passwordMismatch: string;
  updatePasswordError: string;
  updatePasswordSuccess: string;
  savePasswordBtn: string;
  savingPasswordBtn: string;
  signInNowBtn: string;
  supabaseNoticeTitle: string;
  supabaseNoticeDefaultBody: string;
  accessDeniedTitle: string;
  backToMyWorkspace: string;
}

export const AUTH_TRANSLATIONS: Record<AppLanguage, AuthTranslations> = {
  fr: {
    loginTitle: "Se connecter",
    loginSubtitle:
      "Accédez à votre espace LIVRET EXPRESS ou au suivi de votre dossier.",
    emailLabel: "Adresse e-mail",
    emailPlaceholder: "exemple@boutique.td",
    passwordLabel: "Mot de passe",
    forgotLink: "Mot de passe oublié ?",
    showPassword: "Afficher le mot de passe",
    hidePassword: "Masquer le mot de passe",
    submitLogin: "Se connecter",
    submittingLogin: "Connexion en cours...",
    noAccountYet: "Pas encore de compte partenaire ?",
    signUpLink: "S’inscrire",
    invalidInput: "Veuillez vérifier l'adresse e-mail et le mot de passe saisis.",
    invalidCredentials: "Adresse e-mail ou mot de passe incorrect.",
    attemptsRemaining: (n) =>
      `${n} tentative${n > 1 ? "s" : ""} restante${n > 1 ? "s" : ""} avant une pause de sécurité de 10 minutes.`,
    forgotSuggestionAfter3:
      "Plusieurs tentatives ont échoué. Vous pouvez réinitialiser votre mot de passe ci-dessous :",
    rateLimitedMessage: (m, s) =>
      `Limite de 5 tentatives atteinte. Patientez ${m} min ${String(s).padStart(2, "0")} s avant de réessayer, ou utilisez « Mot de passe oublié ? ».`,
    emailNotConfirmed:
      "Votre adresse e-mail n'est pas encore confirmée. Ouvrez le lien reçu par e-mail (vérifiez vos spams) ou renvoyez l'e-mail ci-dessous.",
    resendConfirmationBtn: "Renvoyer l'e-mail de confirmation",
    resendingConfirmationBtn: "Envoi...",
    resendConfirmationSuccess: (email) =>
      `E-mail de confirmation renvoyé à ${email}. Vérifiez votre boîte de réception et vos courriers indésirables (spams).`,
    resendRateLimited:
      "Trop de demandes récentes : aucun e-mail n'a été envoyé. Patientez quelques minutes avant de réessayer.",
    resendError:
      "Impossible de renvoyer l'e-mail de confirmation pour le moment.",
    resendConfigError:
      "Erreur de configuration du serveur d'e-mails : aucun e-mail n'a pu être envoyé.",
    serviceUnavailable:
      "Service d'authentification momentanément indisponible. Réessayez dans un instant.",
    callbackErrors: {
      lien_expire:
        "Ce lien de confirmation ou de réinitialisation a expiré. Demandez un nouvel e-mail ci-dessous.",
      lien_invalide:
        "Ce lien n'est plus valide ou a déjà été utilisé. Demandez un nouvel e-mail pour continuer.",
      confirmation_invalide:
        "La validation de l'e-mail a échoué ou le lien a expiré. Demandez un nouveau lien.",
      session_absente:
        "Aucune session active n'a été trouvée pour ce lien. Reconnectez-vous ou demandez un nouveau lien.",
      configuration:
        "Service momentanément indisponible : configuration requise.",
    },
    forgotTitle: "Mot de passe oublié",
    forgotSubtitle:
      "Saisissez votre adresse e-mail pour recevoir un lien sécurisé de réinitialisation.",
    sendResetLink: "Envoyer le lien de réinitialisation",
    sendingResetLink: "Envoi en cours...",
    resetEmailInvalid: "Veuillez saisir une adresse e-mail valide.",
    resetConfigError:
      "Le service d'envoi d'e-mails LIVRET EXPRESS n'est pas encore configuré. Aucun e-mail n'a été envoyé.",
    resetRateLimitError:
      "Trop de demandes d'envoi récentes. Patientez quelques minutes avant de réessayer.",
    resetGenericError:
      "Impossible d'envoyer l'e-mail de réinitialisation pour le moment. Réessayez plus tard.",
    resetSentSuccess:
      "Si un compte correspond à cette adresse e-mail, un lien de réinitialisation vient d’être envoyé. Vérifiez votre boîte de réception et vos courriers indésirables (spams).",
    backToLogin: "Retour à la connexion",
    resetPageTitle: "Nouveau mot de passe",
    resetPageSubtitle:
      "Choisissez un mot de passe d’au moins 8 caractères pour sécuriser votre compte LIVRET EXPRESS.",
    checkingLink: "Vérification du lien de réinitialisation...",
    missingOrExpiredLink:
      "Lien de réinitialisation manquant, expiré ou déjà utilisé. Demandez un nouveau lien depuis l’écran de connexion.",
    newPasswordLabel: "Nouveau mot de passe",
    newPasswordPlaceholder: "Minimum 8 caractères",
    confirmPasswordLabel: "Confirmer le mot de passe",
    confirmPasswordPlaceholder: "Retapez le mot de passe",
    passwordTooShort:
      "Le nouveau mot de passe doit contenir au moins 8 caractères.",
    passwordMismatch: "Les deux mots de passe ne correspondent pas.",
    updatePasswordError:
      "Impossible de mettre à jour le mot de passe. Le lien a peut-être expiré ; demandez un nouveau lien.",
    updatePasswordSuccess:
      "Votre mot de passe a bien été mis à jour. Vous pouvez maintenant vous connecter.",
    savePasswordBtn: "Enregistrer le nouveau mot de passe",
    savingPasswordBtn: "Enregistrement...",
    signInNowBtn: "Se connecter maintenant",
    supabaseNoticeTitle: "Service en attente de configuration",
    supabaseNoticeDefaultBody:
      "La connexion au serveur de données n'est pas encore active dans cet environnement. L'accès aux comptes et aux opérations réelles sera disponible dès la finalisation du paramétrage par l'équipe technique.",
    accessDeniedTitle: "Accès refusé à cet espace",
    backToMyWorkspace: "Revenir à mon espace autorisé",
  },
  en: {
    loginTitle: "Sign in",
    loginSubtitle:
      "Access your LIVRET EXPRESS workspace or check your application status.",
    emailLabel: "Email address",
    emailPlaceholder: "example@store.td",
    passwordLabel: "Password",
    forgotLink: "Forgot password?",
    showPassword: "Show password",
    hidePassword: "Hide password",
    submitLogin: "Sign in",
    submittingLogin: "Signing in...",
    noAccountYet: "No partner account yet?",
    signUpLink: "Sign up",
    invalidInput: "Please check the email address and password you entered.",
    invalidCredentials: "Incorrect email address or password.",
    attemptsRemaining: (n) =>
      `${n} attempt${n > 1 ? "s" : ""} remaining before a 10-minute security pause.`,
    forgotSuggestionAfter3:
      "Several sign-in attempts failed. You can reset your password below:",
    rateLimitedMessage: (m, s) =>
      `5-attempt limit reached. Please wait ${m}m ${String(s).padStart(2, "0")}s before trying again, or use "Forgot password?".`,
    emailNotConfirmed:
      "Your email address is not confirmed yet. Open the link sent to your inbox (check spam) or resend the email below.",
    resendConfirmationBtn: "Resend confirmation email",
    resendingConfirmationBtn: "Sending...",
    resendConfirmationSuccess: (email) =>
      `Confirmation email resent to ${email}. Please check your inbox and spam folder.`,
    resendRateLimited:
      "Too many recent requests: no email was sent. Please wait a few minutes and try again.",
    resendError: "Unable to resend the confirmation email right now.",
    resendConfigError:
      "Mail server configuration error: no email could be sent.",
    serviceUnavailable:
      "Authentication service is temporarily unavailable. Please try again shortly.",
    callbackErrors: {
      lien_expire:
        "This confirmation or reset link has expired. Please request a new email below.",
      lien_invalide:
        "This link is no longer valid or has already been used. Please request a new email.",
      confirmation_invalide:
        "Email verification failed or the link expired. Please request a new link.",
      session_absente:
        "No active session was found for this link. Please sign in or request a new link.",
      configuration:
        "Service temporarily unavailable: configuration required.",
    },
    forgotTitle: "Forgot password",
    forgotSubtitle:
      "Enter your email address to receive a secure password reset link.",
    sendResetLink: "Send reset link",
    sendingResetLink: "Sending...",
    resetEmailInvalid: "Please enter a valid email address.",
    resetConfigError:
      "LIVRET EXPRESS email delivery is not yet configured. No email was sent.",
    resetRateLimitError:
      "Too many recent reset requests. Please wait a few minutes before retrying.",
    resetGenericError:
      "Unable to send the reset email right now. Please try again later.",
    resetSentSuccess:
      "If an account matches this email address, a password reset link has been sent. Please check your inbox and spam folder.",
    backToLogin: "Back to sign in",
    resetPageTitle: "New password",
    resetPageSubtitle:
      "Choose a password with at least 8 characters to protect your LIVRET EXPRESS account.",
    checkingLink: "Verifying reset link...",
    missingOrExpiredLink:
      "Missing, expired, or already used reset link. Request a new link from the sign-in screen.",
    newPasswordLabel: "New password",
    newPasswordPlaceholder: "At least 8 characters",
    confirmPasswordLabel: "Confirm password",
    confirmPasswordPlaceholder: "Re-enter password",
    passwordTooShort: "The new password must contain at least 8 characters.",
    passwordMismatch: "The two passwords do not match.",
    updatePasswordError:
      "Unable to update password. The link may have expired; request a new link.",
    updatePasswordSuccess:
      "Your password has been updated. You can now sign in.",
    savePasswordBtn: "Save new password",
    savingPasswordBtn: "Saving...",
    signInNowBtn: "Sign in now",
    supabaseNoticeTitle: "Service awaiting configuration",
    supabaseNoticeDefaultBody:
      "The data service connection is not yet active in this environment. Account access and live operations will be enabled once technical setup is completed.",
    accessDeniedTitle: "Access denied to this workspace",
    backToMyWorkspace: "Return to my authorized workspace",
  },
  ar: {
    loginTitle: "تسجيل الدخول",
    loginSubtitle:
      "ادخل إلى مساحتك في LIVRET EXPRESS أو تابع حالة ملفك.",
    emailLabel: "البريد الإلكتروني",
    emailPlaceholder: "example@store.td",
    passwordLabel: "كلمة المرور",
    forgotLink: "نسيت كلمة المرور؟",
    showPassword: "إظهار كلمة المرور",
    hidePassword: "إخفاء كلمة المرور",
    submitLogin: "تسجيل الدخول",
    submittingLogin: "جارٍ تسجيل الدخول...",
    noAccountYet: "ليس لديك حساب شريك بعد؟",
    signUpLink: "إنشاء حساب",
    invalidInput: "يرجى التحقق من البريد الإلكتروني وكلمة المرور المدخلة.",
    invalidCredentials: "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
    attemptsRemaining: (n) =>
      `تبقّت ${n} محاولة قبل الإيقاف المؤقت للأمان لمدة 10 دقائق.`,
    forgotSuggestionAfter3:
      "فشلت عدة محاولات. يمكنك إعادة تعيين كلمة المرور أدناه:",
    rateLimitedMessage: (m, s) =>
      `تم بلوغ الحد الأقصى (5 محاولات). يرجى الانتظار ${m} دقيقة و${String(s).padStart(2, "0")} ثانية قبل المحاولة مجدداً، أو استخدام «نسيت كلمة المرور؟».`,
    emailNotConfirmed:
      "لم يتم تأكيد بريدك الإلكتروني بعد. افتح الرابط المرسل إلى بريدك (تحقق من الرسائل غير المرغوب فيها) أو أعد الإرسال أدناه.",
    resendConfirmationBtn: "إعادة إرسال بريد التأكيد",
    resendingConfirmationBtn: "جارٍ الإرسال...",
    resendConfirmationSuccess: (email) =>
      `تمت إعادة إرسال بريد التأكيد إلى ${email}. يرجى التحقق من صندوق الوارد والرسائل غير المرغوب فيها.`,
    resendRateLimited:
      "طلبات كثيرة مؤخراً: لم يتم إرسال أي بريد. انتظر بضع دقائق ثم أعد المحاولة.",
    resendError: "تعذر إعادة إرسال بريد التأكيد حالياً.",
    resendConfigError:
      "خطأ في إعداد خادم البريد الإلكتروني: تعذر إرسال أي رسالة.",
    serviceUnavailable:
      "خدمة المصادقة غير متاحة مؤقتاً. يرجى المحاولة بعد قليل.",
    callbackErrors: {
      lien_expire:
        "انتهت صلاحية رابط التأكيد أو إعادة التعيين. يرجى طلب رابط جديد أدناه.",
      lien_invalide:
        "هذا الرابط غير صالح أو استُخدم مسبقاً. يرجى طلب بريد إلكتروني جديد.",
      confirmation_invalide:
        "فشل تأكيد البريد الإلكتروني أو انتهت صلاحية الرابط. اطلب رابطاً جديداً.",
      session_absente:
        "لم يتم العثور على جلسة نشطة لهذا الرابط. سجّل الدخول أو اطلب رابطاً جديداً.",
      configuration: "الخدمة غير متاحة مؤقتاً: يلزم إتمام الإعدادات.",
    },
    forgotTitle: "نسيت كلمة المرور",
    forgotSubtitle:
      "أدخل بريدك الإلكتروني لاستلام رابط آمن لإعادة تعيين كلمة المرور.",
    sendResetLink: "إرسال رابط إعادة التعيين",
    sendingResetLink: "جارٍ الإرسال...",
    resetEmailInvalid: "يرجى إدخال عنوان بريد إلكتروني صالح.",
    resetConfigError:
      "خدمة إرسال البريد الإلكتروني في LIVRET EXPRESS غير مفعّلة بعد. لم يتم إرسال أي رسالة.",
    resetRateLimitError:
      "تم إرسال طلبات كثيرة مؤخراً. انتظر بضع دقائق قبل إعادة المحاولة.",
    resetGenericError:
      "تعذر إرسال رابط إعادة التعيين حالياً. يرجى المحاولة لاحقاً.",
    resetSentSuccess:
      "إذا كان هناك حساب مرتبط بهذا البريد الإلكتروني، فقد تم إرسال رابط إعادة التعيين. تحقق من صندوق الوارد والرسائل غير المرغوب فيها.",
    backToLogin: "العودة إلى تسجيل الدخول",
    resetPageTitle: "كلمة مرور جديدة",
    resetPageSubtitle:
      "اختر كلمة مرور من 8 أحرف على الأقل لحماية حسابك في LIVRET EXPRESS.",
    checkingLink: "جارٍ التحقق من رابط إعادة التعيين...",
    missingOrExpiredLink:
      "رابط إعادة التعيين مفقود أو منتهي الصلاحية أو مستخدم مسبقاً. اطلب رابطاً جديداً من صفحة تسجيل الدخول.",
    newPasswordLabel: "كلمة المرور الجديدة",
    newPasswordPlaceholder: "8 أحرف على الأقل",
    confirmPasswordLabel: "تأكيد كلمة المرور",
    confirmPasswordPlaceholder: "أعد كتابة كلمة المرور",
    passwordTooShort: "يجب أن تتكون كلمة المرور الجديدة من 8 أحرف على الأقل.",
    passwordMismatch: "كلمتا المرور غير متطابقتين.",
    updatePasswordError:
      "تعذر تحديث كلمة المرور. ربما انتهت صلاحية الرابط؛ اطلب رابطاً جديداً.",
    updatePasswordSuccess:
      "تم تحديث كلمة المرور بنجاح. يمكنك الآن تسجيل الدخول.",
    savePasswordBtn: "حفظ كلمة المرور الجديدة",
    savingPasswordBtn: "جارٍ الحفظ...",
    signInNowBtn: "تسجيل الدخول الآن",
    supabaseNoticeTitle: "الخدمة بانتظار الإعداد",
    supabaseNoticeDefaultBody:
      "الاتصال بخادم البيانات غير مفعّل في هذه البيئة حالياً. سيتم تفعيل الوصول إلى الحسابات والعمليات فور إتمام الإعداد التقني.",
    accessDeniedTitle: "تم رفض الوصول إلى هذه المساحة",
    backToMyWorkspace: "العودة إلى مساحتي المصرح بها",
  },
};

export interface CourierTranslations {
  workspaceTitle: string;
  greeting: (firstName: string) => string;
  online: string;
  paused: string;
  bannerTagline: string;
  kpiToDeliver: string;
  kpiDelivered: string;
  kpiInProgress: string;
  kpiReturns: string;
  todayEarningsTitle: string;
  showEarnings: string;
  hideEarnings: string;
  todayDeliveredSummary: (count: number) => string;
  cashInHandLabel: string;
  thisMonthLabel: string;
  totalDeliveriesLabel: string;
  scanParcelBtn: string;
  myDeliveriesTodayTitle: string;
  tabAll: (n: number) => string;
  tabInProgress: (n: number) => string;
  tabToDeliver: (n: number) => string;
  tabDelivered: (n: number) => string;
  emptyDeliveryList: string;
  customerFallback: string;
  phoneMissing: string;
  zoneUndefined: string;
  toVerifyPrice: string;
  badgeDelivered: string;
  badgeInProgress: string;
  badgeReturnFailed: string;
  badgeToDeliver: string;
  viewRouteBtn: string;
  cumulCloserNotice: string;
  cumulCloserLink: string;
  mergedWorkspaceBannerTitle: string;
  mergedWorkspaceBannerBody: string;
  openCloserSpace: string;
  sectionMissionsTitle: (n: number) => string;
  sectionMissionsEmpty: string;
  sectionRouteTitle: (n: number) => string;
  sectionRouteEmpty: string;
  sectionCashTitle: string;
  codCollectedCard: string;
  alreadyReconciled: string;
  cashCapCard: string;
  notConfigured: string;
  activeRuleLabel: string;
  noActiveRuleLabel: string;
  approvedFeesCard: string;
  payoutsCountLabel: (n: number) => string;
  rulesCardTitle: string;
  ruleMissingGeneral: string;
  ruleMissingCashCap: string;
  ruleMissingFailedPct: string;
  ruleActiveSummary: (
    ruleName: string,
    capText: string,
    pctText: string
  ) => string;
  ruleCashRoleNote: string;
  payoutRequestTitle: string;
  payoutRequestDesc: string;
  payoutAmountLabel: string;
  payoutAmountPlaceholder: string;
  payoutMethodLabel: string;
  payoutChooseMethod: string;
  payoutBlockedBtn: string;
  payoutSubmittingBtn: string;
  payoutSubmitBtn: string;
  payoutHistoryTitle: (n: number) => string;
  payoutPaidOn: (date: string, ref: string) => string;
  payoutRejected: (reason: string) => string;
  payoutApprovedWaiting: string;
  payoutRequestedWaiting: string;
  closedMissionsTitle: (n: number) => string;
  scanModalTitle: string;
  scanModalHint: string;
  scanPlaceholder: string;
  scanEmpty: string;
  routeModalTitle: string;
  routeModalEmpty: string;
  closeBtn: string;
  failedDeliveryNoIndemnity: string;
  statusUpdatedPrefix: string;
  methods: {
    airtel_money: string;
    moov_money: string;
    bank_transfer: string;
    cash_agency: string;
  };
}

export const COURIER_TRANSLATIONS: Record<AppLanguage, CourierTranslations> = {
  fr: {
    workspaceTitle: "Espace Livreur",
    greeting: (firstName) =>
      `Bonjour ${firstName}, voici votre activité du jour.`,
    online: "En ligne",
    paused: "En pause",
    bannerTagline: "Vos livraisons en toute simplicité !",
    kpiToDeliver: "Livraisons à faire",
    kpiDelivered: "Livraisons effectuées",
    kpiInProgress: "En cours",
    kpiReturns: "Retours / Échecs",
    todayEarningsTitle: "Mes gains du jour",
    showEarnings: "Afficher mes gains",
    hideEarnings: "Masquer mes gains",
    todayDeliveredSummary: (count) =>
      `${count} livraison(s) effectuée(s) aujourd'hui`,
    cashInHandLabel: "Espèces en main :",
    thisMonthLabel: "Ce mois :",
    totalDeliveriesLabel: "Total livraisons :",
    scanParcelBtn: "Scanner un colis",
    myDeliveriesTodayTitle: "Mes livraisons (Aujourd'hui)",
    tabAll: (n) => `Toutes (${n})`,
    tabInProgress: (n) => `En cours (${n})`,
    tabToDeliver: (n) => `À livrer (${n})`,
    tabDelivered: (n) => `Livrées (${n})`,
    emptyDeliveryList:
      "Aucune livraison dans cette catégorie pour le moment.",
    customerFallback: "Client",
    phoneMissing: "Téléphone non renseigné",
    zoneUndefined: "Zone non définie",
    toVerifyPrice: "À vérifier",
    badgeDelivered: "Livrée",
    badgeInProgress: "En cours",
    badgeReturnFailed: "Retour / Échec",
    badgeToDeliver: "À livrer",
    viewRouteBtn: "Voir l'itinéraire sur la carte",
    cumulCloserNotice:
      "Vous souhaitez aussi confirmer les commandes en tant que Closer avec le même e-mail ?",
    cumulCloserLink: "Demander l'accès Closer",
    mergedWorkspaceBannerTitle: "Compte fusionné Livreur + Closer actif",
    mergedWorkspaceBannerBody:
      "Gérez vos tournées ici et retrouvez vos appels Closer avec le même compte.",
    openCloserSpace: "Ouvrir l'espace Closer",
    sectionMissionsTitle: (n) => `Missions & tarifs à valider (${n})`,
    sectionMissionsEmpty:
      "Aucune mission en attente de proposition ou d’approbation de tarif.",
    sectionRouteTitle: (n) => `Tournée du jour (${n})`,
    sectionRouteEmpty: "Aucune livraison en cours dans votre tournée.",
    sectionCashTitle: "Ma caisse, espèces & gains",
    codCollectedCard: "Espèces encaissées (COD)",
    alreadyReconciled: "Déjà reversé / réconcilié :",
    cashCapCard: "Plafond d’espèces (Direction)",
    notConfigured: "En attente de publication",
    activeRuleLabel: "Règle active :",
    noActiveRuleLabel: "Aucune règle active",
    approvedFeesCard: "Tarifs approuvés sur livraisons effectuées",
    payoutsCountLabel: (n) => `Reversements enregistrés : ${n}`,
    rulesCardTitle: "Règles financières applicables (Direction)",
    ruleMissingGeneral:
      "Les paramètres financiers officiels n'ont pas encore été publiés par la Direction. Les demandes de reversement restent bloquées en attendant cette publication ; votre profil Livreur ne peut pas modifier ces réglages.",
    ruleMissingCashCap:
      "Le plafond maximal d'espèces en main n'est pas encore publié par la Direction. Les dépôts et déblocages de caisse sont gérés par un Administrateur habilité.",
    ruleMissingFailedPct:
      "Le pourcentage d'indemnisation en cas d'échec de livraison n'est pas encore publié par la Direction. Aucune indemnité automatique n'est créditée tant qu'il n'est pas fixé.",
    ruleActiveSummary: (ruleName, capText, pctText) =>
      `Règle active (${ruleName}) : plafond espèces ${capText} (en cas de dépassement après encaissement, les nouvelles missions sont suspendues jusqu'au dépôt en caisse) • indemnisation échec : ${pctText}.`,
    ruleCashRoleNote:
      "La vérification et la remise de vos espèces encaissées sont effectuées par un Administrateur habilité ou par la Direction. Le paiement final des reversements relève uniquement de la Direction ; ces paramètres ne sont pas modifiables depuis votre compte Livreur.",
    payoutRequestTitle: "Demander un reversement de mes gains",
    payoutRequestDesc:
      "Aucun montant, numéro de compte ni mode n’est prérempli. Un reversement n’apparaît comme payé qu’après confirmation réelle par la Direction.",
    payoutAmountLabel: "Montant demandé (FCFA)",
    payoutAmountPlaceholder: "Saisir le montant",
    payoutMethodLabel: "Mode souhaité",
    payoutChooseMethod: "— Choisir un mode —",
    payoutBlockedBtn: "Bloqué (règle Direction requise)",
    payoutSubmittingBtn: "Envoi...",
    payoutSubmitBtn: "Soumettre ma demande",
    payoutHistoryTitle: (n) => `Historique de vos reversements (${n})`,
    payoutPaidOn: (date, ref) => `Payé le ${date} (réf. ${ref})`,
    payoutRejected: (reason) => `Rejeté : ${reason}`,
    payoutApprovedWaiting:
      "Approuvé par la Direction (en attente de confirmation de paiement)",
    payoutRequestedWaiting: "Demandé (en attente Direction)",
    closedMissionsTitle: (n) => `Missions terminées ou retournées (${n})`,
    scanModalTitle: "Scanner / Rechercher un colis",
    scanModalHint:
      "Saisissez ou scannez le code du colis (ex. : LE-XXXX-XXXX-XXXX) pour filtrer votre tournée.",
    scanPlaceholder: "Code colis (LE-...)",
    scanEmpty: "Aucun colis correspondant trouvé dans vos missions.",
    routeModalTitle: "Itinéraire des livraisons",
    routeModalEmpty: "Aucune destination active à afficher sur la tournée.",
    closeBtn: "Fermer",
    failedDeliveryNoIndemnity:
      "Échec de livraison enregistré avec preuve privée. Aucune indemnité financière n'a été créditée car le taux d'indemnisation n'est pas encore publié par la Direction.",
    statusUpdatedPrefix: "Statut mis à jour :",
    methods: {
      airtel_money: "Airtel Money",
      moov_money: "Moov Money",
      bank_transfer: "Virement bancaire",
      cash_agency: "Paiement en agence / espèces",
    },
  },
  en: {
    workspaceTitle: "Courier Workspace",
    greeting: (firstName) =>
      `Hello ${firstName}, here is your activity for today.`,
    online: "Online",
    paused: "Paused",
    bannerTagline: "Your deliveries made simple!",
    kpiToDeliver: "Pending deliveries",
    kpiDelivered: "Completed deliveries",
    kpiInProgress: "In progress",
    kpiReturns: "Returns / Failed",
    todayEarningsTitle: "Today's earnings",
    showEarnings: "Show earnings",
    hideEarnings: "Hide earnings",
    todayDeliveredSummary: (count) =>
      `${count} delivery(ies) completed today`,
    cashInHandLabel: "Cash in hand:",
    thisMonthLabel: "This month:",
    totalDeliveriesLabel: "Total deliveries:",
    scanParcelBtn: "Scan a parcel",
    myDeliveriesTodayTitle: "My deliveries (Today)",
    tabAll: (n) => `All (${n})`,
    tabInProgress: (n) => `In progress (${n})`,
    tabToDeliver: (n) => `To deliver (${n})`,
    tabDelivered: (n) => `Delivered (${n})`,
    emptyDeliveryList: "No deliveries in this category at the moment.",
    customerFallback: "Customer",
    phoneMissing: "Phone not provided",
    zoneUndefined: "Zone not set",
    toVerifyPrice: "To verify",
    badgeDelivered: "Delivered",
    badgeInProgress: "In progress",
    badgeReturnFailed: "Return / Failed",
    badgeToDeliver: "To deliver",
    viewRouteBtn: "View route details",
    cumulCloserNotice:
      "Do you also want to confirm orders as a Closer using the same email?",
    cumulCloserLink: "Request Closer access",
    mergedWorkspaceBannerTitle: "Merged Courier + Closer account active",
    mergedWorkspaceBannerBody:
      "Manage your delivery routes here and access your Closer call queue with the same account.",
    openCloserSpace: "Open Closer space",
    sectionMissionsTitle: (n) => `Missions & fees to confirm (${n})`,
    sectionMissionsEmpty:
      "No mission waiting for fee proposal or approval.",
    sectionRouteTitle: (n) => `Today's route (${n})`,
    sectionRouteEmpty: "No active delivery on your route.",
    sectionCashTitle: "Cash, COD & earnings",
    codCollectedCard: "Cash collected (COD)",
    alreadyReconciled: "Already reconciled:",
    cashCapCard: "Cash ceiling (Management)",
    notConfigured: "Awaiting publication",
    activeRuleLabel: "Active rule:",
    noActiveRuleLabel: "No active rule",
    approvedFeesCard: "Approved fees on completed deliveries",
    payoutsCountLabel: (n) => `Recorded payouts: ${n}`,
    rulesCardTitle: "Financial rules (Management)",
    ruleMissingGeneral:
      "Official financial settings have not been published by Management yet. Payout requests remain blocked until publication; couriers cannot modify these settings.",
    ruleMissingCashCap:
      "The maximum cash-in-hand ceiling has not been published by Management yet. Cash handover checks are handled by an authorized Administrator.",
    ruleMissingFailedPct:
      "The failed-delivery compensation rate has not been published by Management yet. No automatic compensation is credited until it is set.",
    ruleActiveSummary: (ruleName, capText, pctText) =>
      `Active rule (${ruleName}): cash ceiling ${capText} (new pickups are paused once exceeded until cash deposit) • failed-delivery compensation: ${pctText}.`,
    ruleCashRoleNote:
      "Cash verification and deposit are processed by an authorized Administrator or Management. Final payout approval and payment belong exclusively to Management and cannot be changed by a courier.",
    payoutRequestTitle: "Request an earnings payout",
    payoutRequestDesc:
      "No amount, account number, or method is prefilled. A payout only shows as paid after actual confirmation by Management.",
    payoutAmountLabel: "Requested amount (FCFA)",
    payoutAmountPlaceholder: "Enter amount",
    payoutMethodLabel: "Preferred method",
    payoutChooseMethod: "— Choose a method —",
    payoutBlockedBtn: "Blocked (Management rule required)",
    payoutSubmittingBtn: "Submitting...",
    payoutSubmitBtn: "Submit payout request",
    payoutHistoryTitle: (n) => `Your payout history (${n})`,
    payoutPaidOn: (date, ref) => `Paid on ${date} (ref. ${ref})`,
    payoutRejected: (reason) => `Rejected: ${reason}`,
    payoutApprovedWaiting:
      "Approved by Management (awaiting payment confirmation)",
    payoutRequestedWaiting: "Requested (pending Management)",
    closedMissionsTitle: (n) => `Completed or returned missions (${n})`,
    scanModalTitle: "Scan / Search a parcel",
    scanModalHint:
      "Enter or scan the parcel code (e.g. LE-XXXX-XXXX-XXXX) to locate a delivery.",
    scanPlaceholder: "Parcel code (LE-...)",
    scanEmpty: "No matching parcel found in your missions.",
    routeModalTitle: "Delivery route",
    routeModalEmpty: "No active destination to show on the route.",
    closeBtn: "Close",
    failedDeliveryNoIndemnity:
      "Delivery failure recorded with private proof. No financial compensation was credited because Management has not published the rate yet.",
    statusUpdatedPrefix: "Status updated:",
    methods: {
      airtel_money: "Airtel Money",
      moov_money: "Moov Money",
      bank_transfer: "Bank transfer",
      cash_agency: "Agency cash / in-person",
    },
  },
  ar: {
    workspaceTitle: "مساحة مندوب التوصيل",
    greeting: (firstName) => `مرحباً ${firstName}، إليك نشاطك اليوم.`,
    online: "متصل",
    paused: "في استراحة",
    bannerTagline: "توصيلاتك بكل بساطة!",
    kpiToDeliver: "توصيلات مطلوبة",
    kpiDelivered: "توصيلات منجزة",
    kpiInProgress: "قيد التوصيل",
    kpiReturns: "مرتجعات / فشل",
    todayEarningsTitle: "أرباحي اليوم",
    showEarnings: "إظهار الأرباح",
    hideEarnings: "إخفاء الأرباح",
    todayDeliveredSummary: (count) => `تم إنجاز ${count} توصيلة اليوم`,
    cashInHandLabel: "النقد بحوزتك:",
    thisMonthLabel: "هذا الشهر:",
    totalDeliveriesLabel: "إجمالي التوصيلات:",
    scanParcelBtn: "مسح رمز الطرد",
    myDeliveriesTodayTitle: "توصيلاتي (اليوم)",
    tabAll: (n) => `الكل (${n})`,
    tabInProgress: (n) => `قيد التنفيذ (${n})`,
    tabToDeliver: (n) => `للتوصيل (${n})`,
    tabDelivered: (n) => `تم التوصيل (${n})`,
    emptyDeliveryList: "لا توجد توصيلات في هذه الفئة حالياً.",
    customerFallback: "عميل",
    phoneMissing: "الهاتف غير مسجل",
    zoneUndefined: "المنطقة غير محددة",
    toVerifyPrice: "يحتاج مراجعة",
    badgeDelivered: "تم التوصيل",
    badgeInProgress: "قيد التوصيل",
    badgeReturnFailed: "إرجاع / فشل",
    badgeToDeliver: "للتوصيل",
    viewRouteBtn: "عرض مسار التوصيل",
    cumulCloserNotice:
      "هل ترغب أيضاً في تأكيد الطلبات بصفتك مؤكِّد طلبات بنفس البريد الإلكتروني؟",
    cumulCloserLink: "طلب صلاحية المؤكِّد",
    mergedWorkspaceBannerTitle: "الحساب المدمج (مندوب + مؤكِّد) مفعّل",
    mergedWorkspaceBannerBody:
      "أدِر جولات التوصيل هنا وانتقل إلى قائمة مكالمات التأكيد بنفس الحساب.",
    openCloserSpace: "فتح مساحة المؤكِّد",
    sectionMissionsTitle: (n) => `المهام والرسوم المطلوب اعتمادها (${n})`,
    sectionMissionsEmpty:
      "لا توجد مهام بانتظار اقتراح أو اعتماد رسوم التوصيل.",
    sectionRouteTitle: (n) => `جولة اليوم (${n})`,
    sectionRouteEmpty: "لا توجد توصيلات نشطة في جولتك.",
    sectionCashTitle: "الصندوق، النقد والأرباح",
    codCollectedCard: "المبالغ المحصّلة نقداً",
    alreadyReconciled: "تمت تسويته مسبقاً:",
    cashCapCard: "سقف النقد المسموح (الإدارة)",
    notConfigured: "بانتظار النشر",
    activeRuleLabel: "القاعدة النشطة:",
    noActiveRuleLabel: "لا توجد قاعدة نشطة",
    approvedFeesCard: "الرسوم المعتمدة على التوصيلات المنجزة",
    payoutsCountLabel: (n) => `طلبات السحب المسجلة: ${n}`,
    rulesCardTitle: "القواعد المالية المطبّقة (الإدارة)",
    ruleMissingGeneral:
      "لم تنشر الإدارة العامة الإعدادات المالية الرسمية بعد. تبقى طلبات صرف الأرباح متوقفة حتى نشرها؛ ولا يمكن لحساب المندوب تعديل هذه الإعدادات.",
    ruleMissingCashCap:
      "لم تحدد الإدارة السقف الأقصى للنقد المحتفظ به بعد. تتم تسوية المبالغ المحصّلة عبر مسؤول مخوّل.",
    ruleMissingFailedPct:
      "لم تنشر الإدارة نسبة التعويض عند فشل التوصيل بعد. لن يُضاف أي تعويض تلقائي حتى تحديدها.",
    ruleActiveSummary: (ruleName, capText, pctText) =>
      `القاعدة النشطة (${ruleName}): سقف النقد ${capText} (تُعلّق المهام الجديدة عند تجاوزه حتى توريد المبلغ للصندوق) • تعويض فشل التوصيل: ${pctText}.`,
    ruleCashRoleNote:
      "يتم التحقق من المبالغ النقدية وتسويتها من قِبل مسؤول مخوّل أو الإدارة العامة، كما تختص الإدارة العامة وحدها باعتماد وصرف الأرباح؛ هذه الإعدادات غير قابلة للتعديل من حساب المندوب.",
    payoutRequestTitle: "طلب صرف أرباحي",
    payoutRequestDesc:
      "لا يتم تعبئة أي مبلغ أو حساب أو وسيلة دفع مسبقاً. لا يظهر التحويل كمدفوع إلا بعد تأكيد الإدارة الفعلي.",
    payoutAmountLabel: "المبلغ المطلوب (فرنك)",
    payoutAmountPlaceholder: "أدخل المبلغ",
    payoutMethodLabel: "طريقة الاستلام المطلوبة",
    payoutChooseMethod: "— اختر طريقة الدفع —",
    payoutBlockedBtn: "موقوف (يلزم نشر قاعدة الإدارة)",
    payoutSubmittingBtn: "جارٍ الإرسال...",
    payoutSubmitBtn: "إرسال طلب السحب",
    payoutHistoryTitle: (n) => `سجل طلبات السحب (${n})`,
    payoutPaidOn: (date, ref) => `مدفوع في ${date} (مرجع ${ref})`,
    payoutRejected: (reason) => `مرفوض: ${reason}`,
    payoutApprovedWaiting: "معتمد من الإدارة (بانتظار تأكيد الدفع)",
    payoutRequestedWaiting: "مطلوب (بانتظار الإدارة)",
    closedMissionsTitle: (n) => `المهام المكتملة أو المرجعة (${n})`,
    scanModalTitle: "مسح / البحث عن طرد",
    scanModalHint:
      "أدخل رمز الطرد (مثال: LE-XXXX-XXXX-XXXX) للعثور عليه في جولتك.",
    scanPlaceholder: "رمز الطرد (LE-...)",
    scanEmpty: "لم يتم العثور على طرد مطابق في مهامك.",
    routeModalTitle: "مسار التوصيلات",
    routeModalEmpty: "لا توجد وجهات نشطة لعرضها في الجولة.",
    closeBtn: "إغلاق",
    failedDeliveryNoIndemnity:
      "تم تسجيل فشل التوصيل مع إثبات خاص. لم يُحتسب أي تعويض مالي لأن الإدارة لم تنشر نسبة التعويض بعد.",
    statusUpdatedPrefix: "تم تحديث الحالة:",
    methods: {
      airtel_money: "Airtel Money",
      moov_money: "Moov Money",
      bank_transfer: "تحويل بنكي",
      cash_agency: "نقداً في الوكالة",
    },
  },
};

export interface WorkspaceCommonTranslations {
  suivi: {
    badge: string;
    titlePrefix: string;
    subtitle: string;
    cardTitle: string;
    expectedFormat: string;
    lostCode: string;
    openHelp: string;
    notFoundTitle: string;
    notFoundBody: (code: string) => string;
    retrySearch: string;
    trackingCodeLabel: string;
    timelineTitle: string;
    destinationLabel: string;
    steps: [string, string, string, string];
  };
  status: {
    pageTitle: string;
    pendingTitle: string;
    pendingBody: string;
    rejectedTitle: string;
    rejectedReason: string;
    resubmitBtn: string;
    approvedTitle: string;
    approvedMerchantBody: string;
    approvedPartnerBody: (roleLabel: string) => string;
    choosePlanBtn: string;
    resumePayBtn: string;
    openMerchantSpaceBtn: string;
    openWorkspaceBtn: (roleLabel: string) => string;
    suspendedTitle: string;
    suspendedBody: string;
    signOutBtn: string;
    docsTitle: string;
    docFront: string;
    docBack: string;
    docSelfie: string;
  };
  subscriptions: {
    selectTitle: string;
    selectSubtitle: string;
    perMonth: string;
    confirmPlanBtn: string;
    resumePaymentBtn: string;
    backToAccountBtn: string;
    paymentTitle: string;
    paymentSubtitle: string;
    referenceLabel: string;
    proofLabel: string;
    submitProofBtn: string;
    pendingTitle: string;
    pendingBody: string;
    stripeNotConfigured: string;
  };
  legal: {
    nonFrenchNoticeTitle: string;
    nonFrenchNoticeBody: string;
    readFullBtn: string;
    closeBtn: string;
    cguTitle: string;
    privacyTitle: string;
    reacceptanceTitle: string;
    reacceptanceBody: (version: string) => string;
    confirmBtn: string;
    savingBtn: string;
  };
  dashboards: {
    closerTitle: string;
    closerCallsTab: string;
    closerOrdersTab: string;
    closerGainsTab: string;
    closerToConfirm: string;
    closerConfirmed: string;
    merchantTitle: string;
    merchantNewOrder: string;
    merchantOrders: string;
    merchantStores: string;
    merchantStocks: string;
    merchantIntegrations: string;
    adminTitle: string;
    directionTitle: string;
    partialWorkspaceNote: string;
  };
}

export const WORKSPACE_COMMON_TRANSLATIONS: Record<
  AppLanguage,
  WorkspaceCommonTranslations
> = {
  fr: {
    suivi: {
      badge: "Suivi public sécurisé sans connexion",
      titlePrefix: "Suivre un colis",
      subtitle:
        "Consultez en temps réel l’avancement de votre livraison grâce à votre code unique, sans exposer de données personnelles.",
      cardTitle: "Entrez votre numéro de suivi",
      expectedFormat: "Format attendu :",
      lostCode: "Vous ne retrouvez pas votre code ?",
      openHelp: "Consulter Aide & FAQ",
      notFoundTitle: "Aucun colis trouvé pour ce code",
      notFoundBody: (code) =>
        `Le code ${code} ne correspond à aucune commande enregistrée.`,
      retrySearch: "Vérifiez l'orthographe du code et réessayez ci-dessus.",
      trackingCodeLabel: "Code de suivi public",
      timelineTitle: "Historique de progression",
      destinationLabel: "Destination :",
      steps: ["Enregistrée", "Confirmée / Prête", "En livraison", "Livrée"],
    },
    status: {
      pageTitle: "Suivi de mon dossier",
      pendingTitle: "Dossier en cours de vérification",
      pendingBody:
        "Votre demande d'inscription a bien été reçue. Un Administrateur ou la Direction vérifie actuellement vos pièces d'identité et informations avant activation.",
      rejectedTitle: "Dossier refusé — correction requise",
      rejectedReason: "Motif communiqué :",
      resubmitBtn: "Soumettre les corrections",
      approvedTitle: "Dossier d'inscription approuvé",
      approvedMerchantBody:
        "Votre identité a été validée par notre équipe. Vous pouvez désormais choisir définitivement votre forfait (Standard 7 500 FCFA, PRO 12 500 FCFA ou PRO MAX 17 500 FCFA) et régler votre abonnement.",
      approvedPartnerBody: (roleLabel) =>
        `Votre dossier ${roleLabel} est approuvé.`,
      choosePlanBtn: "Choisir mon forfait et payer",
      resumePayBtn: "Reprendre mon paiement d’abonnement",
      openMerchantSpaceBtn: "Accéder à mon espace commerçant",
      openWorkspaceBtn: (roleLabel) => `Accéder à mon espace ${roleLabel}`,
      suspendedTitle: "Compte suspendu",
      suspendedBody:
        "Votre compte est actuellement suspendu. Contactez l’administration LIVRET EXPRESS pour plus d’informations.",
      signOutBtn: "Se déconnecter",
      docsTitle: "Pièces justificatives enregistrées",
      docFront: "Pièce d'identité — Recto",
      docBack: "Pièce d'identité — Verso",
      docSelfie: "Selfie de vérification",
    },
    subscriptions: {
      selectTitle: "Choisir votre formule Commerçant",
      selectSubtitle:
        "Votre dossier KYC est approuvé. Sélectionnez votre formule mensuelle pour activer votre espace commerçant.",
      perMonth: "/ mois",
      confirmPlanBtn: "Continuer vers le paiement",
      resumePaymentBtn: "Reprendre le paiement en cours",
      backToAccountBtn: "Retour au suivi du dossier",
      paymentTitle: "Paiement de l'abonnement",
      paymentSubtitle:
        "Utilisez uniquement les moyens de paiement officiellement disponibles ci-dessous.",
      referenceLabel: "Référence de transaction",
      proofLabel: "Preuve de paiement (photo ou reçu)",
      submitProofBtn: "Envoyer ma preuve de paiement",
      pendingTitle: "Paiement en attente de validation",
      pendingBody:
        "Votre preuve a été transmise à l'administration pour confirmation réelle.",
      stripeNotConfigured:
        "Le paiement par carte (Stripe) n'est pas encore activé sur cet environnement.",
    },
    legal: {
      nonFrenchNoticeTitle: "Texte juridique officiel de référence (Français)",
      nonFrenchNoticeBody:
        "Pour garantir l'exactitude juridique, les clauses officielles des Conditions Générales et de la Politique de confidentialité restent affichées en français en attente de validation par la Direction.",
      readFullBtn: "Lire en entier",
      closeBtn: "Fermer",
      cguTitle: "Conditions Générales d'Utilisation et d'Engagement",
      privacyTitle: "Politique de confidentialité — LIVRET EXPRESS",
      reacceptanceTitle: "Mise à jour des conditions LIVRET EXPRESS",
      reacceptanceBody: (version) =>
        `Une nouvelle version des conditions applicables à votre profil (v${version}) a été publiée. Veuillez en prendre connaissance et confirmer votre acceptation pour continuer.`,
      confirmBtn: "Valider et continuer",
      savingBtn: "Enregistrement...",
    },
    dashboards: {
      closerTitle: "Espace Closer",
      closerCallsTab: "Appels à traiter",
      closerOrdersTab: "Commandes à confirmer",
      closerGainsTab: "Mes gains",
      closerToConfirm: "À confirmer",
      closerConfirmed: "Confirmées",
      merchantTitle: "Espace Commerçant",
      merchantNewOrder: "Nouvelle commande",
      merchantOrders: "Mes commandes",
      merchantStores: "Mes boutiques",
      merchantStocks: "Stocks",
      merchantIntegrations: "Intégrations",
      adminTitle: "Espace Administrateur",
      directionTitle: "Espace Direction",
      partialWorkspaceNote:
        "Les textes juridiques officiels et certains tableaux comptables détaillés restent affichés dans leur formulation de référence en français.",
    },
  },
  en: {
    suivi: {
      badge: "Secure public tracking without login",
      titlePrefix: "Track a parcel",
      subtitle:
        "Follow your delivery status in real time with your unique tracking code, without exposing personal data.",
      cardTitle: "Enter your tracking number",
      expectedFormat: "Expected format:",
      lostCode: "Cannot find your tracking code?",
      openHelp: "Open Help & FAQ",
      notFoundTitle: "No parcel found for this code",
      notFoundBody: (code) =>
        `Code ${code} does not match any registered order.`,
      retrySearch: "Check the spelling of the code and try again above.",
      trackingCodeLabel: "Public tracking code",
      timelineTitle: "Delivery progress history",
      destinationLabel: "Destination:",
      steps: ["Recorded", "Confirmed / Ready", "Out for delivery", "Delivered"],
    },
    status: {
      pageTitle: "Application Status",
      pendingTitle: "Application under review",
      pendingBody:
        "Your registration has been received. An Administrator or Management is currently reviewing your ID documents and information before activation.",
      rejectedTitle: "Application rejected — corrections required",
      rejectedReason: "Reason stated:",
      resubmitBtn: "Submit updated application",
      approvedTitle: "Registration approved",
      approvedMerchantBody:
        "Your identity has been verified by our team. You can now select your monthly plan (Standard 7,500 FCFA, PRO 12,500 FCFA, or PRO MAX 17,500 FCFA) and complete payment.",
      approvedPartnerBody: (roleLabel) =>
        `Your ${roleLabel} application is approved.`,
      choosePlanBtn: "Choose plan and pay",
      resumePayBtn: "Resume subscription payment",
      openMerchantSpaceBtn: "Open my merchant workspace",
      openWorkspaceBtn: (roleLabel) => `Open my ${roleLabel} workspace`,
      suspendedTitle: "Account suspended",
      suspendedBody:
        "Your account is currently suspended. Contact LIVRET EXPRESS administration for more details.",
      signOutBtn: "Sign out",
      docsTitle: "Submitted ID documents",
      docFront: "ID Document — Front",
      docBack: "ID Document — Back",
      docSelfie: "Verification selfie",
    },
    subscriptions: {
      selectTitle: "Choose your Merchant plan",
      selectSubtitle:
        "Your KYC file is approved. Select your monthly plan to activate your merchant workspace.",
      perMonth: "/ month",
      confirmPlanBtn: "Continue to payment",
      resumePaymentBtn: "Resume pending payment",
      backToAccountBtn: "Back to application status",
      paymentTitle: "Subscription payment",
      paymentSubtitle:
        "Use only the payment methods officially enabled below.",
      referenceLabel: "Transaction reference",
      proofLabel: "Payment proof (photo or receipt)",
      submitProofBtn: "Submit payment proof",
      pendingTitle: "Payment pending verification",
      pendingBody:
        "Your payment proof has been sent to administration for manual verification.",
      stripeNotConfigured:
        "Card payment (Stripe) is not yet enabled in this environment.",
    },
    legal: {
      nonFrenchNoticeTitle: "Official reference legal text (French)",
      nonFrenchNoticeBody:
        "To preserve legal accuracy, the official Terms and Privacy Policy clauses remain displayed in French until Management validates official translations.",
      readFullBtn: "Read in full",
      closeBtn: "Close",
      cguTitle: "Terms of Use & Commitment",
      privacyTitle: "Privacy Policy — LIVRET EXPRESS",
      reacceptanceTitle: "Updated LIVRET EXPRESS terms",
      reacceptanceBody: (version) =>
        `A new version of the terms for your profile (v${version}) has been published. Please review and accept them to continue.`,
      confirmBtn: "Confirm and continue",
      savingBtn: "Saving...",
    },
    dashboards: {
      closerTitle: "Closer Workspace",
      closerCallsTab: "Calls to handle",
      closerOrdersTab: "Orders to confirm",
      closerGainsTab: "My earnings",
      closerToConfirm: "To confirm",
      closerConfirmed: "Confirmed",
      merchantTitle: "Merchant Workspace",
      merchantNewOrder: "New order",
      merchantOrders: "My orders",
      merchantStores: "My stores",
      merchantStocks: "Inventory",
      merchantIntegrations: "Integrations",
      adminTitle: "Administrator Workspace",
      directionTitle: "Management Workspace",
      partialWorkspaceNote:
        "Note: official legal clauses and detailed internal accounting/operations tables remain shown in French reference terminology.",
    },
  },
  ar: {
    suivi: {
      badge: "تتبع عام آمن بدون تسجيل دخول",
      titlePrefix: "تتبع طرداً",
      subtitle:
        "تابع حالة توصيل طردك لحظياً باستخدام رمز التتبع الفريد دون كشف بيانات شخصية.",
      cardTitle: "أدخل رقم التتبع",
      expectedFormat: "الصيغة المطلوبة:",
      lostCode: "لا تجد رمز التتبع الخاص بك؟",
      openHelp: "فتح المساعدة والأسئلة الشائعة",
      notFoundTitle: "لم يتم العثور على طرد بهذا الرمز",
      notFoundBody: (code) => `الرمز ${code} لا يطابق أي طلب مسجل.`,
      retrySearch: "تحقق من كتابة الرمز وأعد المحاولة أعلاه.",
      trackingCodeLabel: "رمز التتبع العام",
      timelineTitle: "سجل مراحل التوصيل",
      destinationLabel: "الوجهة:",
      steps: ["مسجّل", "مؤكد / جاهز", "قيد التوصيل", "تم التوصيل"],
    },
    status: {
      pageTitle: "متابعة حالة الملف",
      pendingTitle: "الملف قيد المراجعة",
      pendingBody:
        "تم استلام طلب التسجيل بنجاح. يقوم المسؤول أو الإدارة حالياً بمراجعة وثائق الهوية والبيانات قبل التفعيل.",
      rejectedTitle: "تم رفض الملف — يلزم التصحيح",
      rejectedReason: "سبب الرفض المذكور:",
      resubmitBtn: "إعادة إرسال التعديلات",
      approvedTitle: "تمت الموافقة على ملف التسجيل",
      approvedMerchantBody:
        "تم التحقق من هويتك بنجاح. يمكنك الآن اختيار باقتك الشهرية (Standard بـ 7,500 فرنك أو PRO بـ 12,500 فرنك أو PRO MAX بـ 17,500 فرنك) وإتمام الدفع.",
      approvedPartnerBody: (roleLabel) => `تمت الموافقة على ملفك (${roleLabel}).`,
      choosePlanBtn: "اختيار الباقة والدفع",
      resumePayBtn: "استكمال دفع الاشتراك",
      openMerchantSpaceBtn: "الدخول إلى مساحة التاجر",
      openWorkspaceBtn: (roleLabel) => `الدخول إلى مساحة ${roleLabel}`,
      suspendedTitle: "الحساب موقوف",
      suspendedBody:
        "حسابك موقوف حالياً. تواصل مع إدارة LIVRET EXPRESS لمزيد من المعلومات.",
      signOutBtn: "تسجيل الخروج",
      docsTitle: "الوثائق المرفوعة",
      docFront: "وثيقة الهوية — الوجه الأمامي",
      docBack: "وثيقة الهوية — الوجه الخلفي",
      docSelfie: "صورة التحقق الذاتية (سيلفي)",
    },
    subscriptions: {
      selectTitle: "اختر باقة التاجر",
      selectSubtitle:
        "تمت الموافقة على هويتك. اختر باقتك الشهرية لتفعيل مساحة التاجر الخاصة بك.",
      perMonth: "/ شهرياً",
      confirmPlanBtn: "المتابعة إلى الدفع",
      resumePaymentBtn: "استكمال الدفع الحالي",
      backToAccountBtn: "العودة إلى متابعة الملف",
      paymentTitle: "دفع الاشتراك",
      paymentSubtitle:
        "استخدم فقط وسائل الدفع المفعلة رسمياً أدناه.",
      referenceLabel: "مرجع المعاملة",
      proofLabel: "إثبات الدفع (صورة أو إيصال)",
      submitProofBtn: "إرسال إثبات الدفع",
      pendingTitle: "الدفع بانتظار التحقق",
      pendingBody: "تم إرسال إثبات الدفع إلى الإدارة للتحقق الفعلي.",
      stripeNotConfigured:
        "الدفع بالبطاقة (Stripe) غير مفعّل بعد في هذه البيئة.",
    },
    legal: {
      nonFrenchNoticeTitle: "النص القانوني المرجعي الرسمي (بالفرنسية)",
      nonFrenchNoticeBody:
        "حفاظاً على الدقة القانونية، تظل بنود الشروط العامة وسياسة الخصوصية معروضة بصيغتها الرسمية بالفرنسية إلى حين اعتماد الإدارة للترجمات الرسمية.",
      readFullBtn: "قراءة النص الكامل",
      closeBtn: "إغلاق",
      cguTitle: "شروط الاستخدام والالتزام",
      privacyTitle: "سياسة الخصوصية — LIVRET EXPRESS",
      reacceptanceTitle: "تحديث شروط LIVRET EXPRESS",
      reacceptanceBody: (version) =>
        `تم نشر إصدار جديد من الشروط الخاصة بملفك (v${version}). يرجى الاطلاع والموافقة للمتابعة.`,
      confirmBtn: "موافق ومتابعة",
      savingBtn: "جارٍ الحفظ...",
    },
    dashboards: {
      closerTitle: "مساحة مؤكِّد الطلبات",
      closerCallsTab: "مكالمات للمعالجة",
      closerOrdersTab: "طلبات للتأكيد",
      closerGainsTab: "أرباحي",
      closerToConfirm: "للتأكيد",
      closerConfirmed: "مؤكدة",
      merchantTitle: "مساحة التاجر",
      merchantNewOrder: "طلب جديد",
      merchantOrders: "طلباتي",
      merchantStores: "متاجري",
      merchantStocks: "المخزون",
      merchantIntegrations: "الربط البرمجي",
      adminTitle: "مساحة المسؤول",
      directionTitle: "مساحة الإدارة العامة",
      partialWorkspaceNote:
        "ملاحظة: تظل البنود القانونية الرسمية وبعض جداول المحاسبة والعمليات التفصيلية بالصيغة المرجعية الفرنسية.",
    },
  },
};
