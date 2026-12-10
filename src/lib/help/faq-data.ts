import type { AppLanguage } from "@/lib/i18n/translations";

export type HelpCategoryId =
  | "all"
  | "inscription"
  | "identite"
  | "abonnements"
  | "paiements"
  | "commandes"
  | "integrations"
  | "confirmation"
  | "entrepot"
  | "livraisons"
  | "retours"
  | "especes"
  | "securite";

export interface HelpFaqItem {
  id: string;
  category: Exclude<HelpCategoryId, "all">;
  audience: string;
  question: string;
  answer: string;
}

export interface HelpGuide {
  id: string;
  title: string;
  audience: string;
  steps: string[];
  actionHref?: string;
  actionLabel?: string;
}

export interface HelpPageDictionary {
  heroEyebrow: string;
  heroTitle: string;
  heroSubtitle: string;
  searchPlaceholder: string;
  allCategoriesLabel: string;
  noResultText: string;
  resetSearch: string;
  guidesTitle: string;
  guidesSubtitle: string;
  faqTitle: string;
  faqSubtitle: string;
  supportTitle: string;
  supportSubtitle: string;
  supportConfiguredPhone: string;
  supportConfiguredWhatsapp: string;
  supportConfiguredEmail: string;
  supportConfiguredFacebook: string;
  supportConfiguredHours: string;
  supportUnconfiguredTitle: string;
  supportUnconfiguredBody: string;
  trackingShortcutTitle: string;
  trackingShortcutBody: string;
  trackingShortcutCta: string;
  categories: Array<{ id: HelpCategoryId; label: string }>;
  items: HelpFaqItem[];
  guides: HelpGuide[];
}

export const HELP_DICTIONARY: Record<AppLanguage, HelpPageDictionary> = {
  fr: {
    heroEyebrow: "Centre d'aide officiel • LIVRET EXPRESS",
    heroTitle: "Aide, FAQ et guides pratiques",
    heroSubtitle:
      "Trouvez rapidement une réponse par profil ou par forfait : inscription KYC, abonnements, commandes, Shopify/YouCan, entrepôt, livraisons et sécurité.",
    searchPlaceholder:
      "Rechercher un mot-clé (ex. KYC, passeport, 7 500 FCFA, Shopify, espèces)...",
    allCategoriesLabel: "Tous les thèmes",
    noResultText:
      "Aucune question ne correspond à cette recherche dans ce thème.",
    resetSearch: "Réinitialiser les filtres",
    guidesTitle: "Guides pratiques étape par étape",
    guidesSubtitle:
      "Parcours officiels adaptés à chaque étape sur la plateforme.",
    faqTitle: "Questions fréquentes par thème",
    faqSubtitle:
      "Cliquez sur une question pour afficher la réponse complète selon votre profil et votre forfait.",
    supportTitle: "Contacter le support LIVRET EXPRESS",
    supportSubtitle:
      "Assistance officielle pour les dossiers KYC, abonnements et incidents opérationnels.",
    supportConfiguredPhone: "Téléphone officiel (Appel)",
    supportConfiguredWhatsapp: "WhatsApp officiel",
    supportConfiguredEmail: "Adresse e-mail officielle",
    supportConfiguredFacebook: "Page Facebook officielle",
    supportConfiguredHours: "Horaires communiqués",
    supportUnconfiguredTitle: "Coordonnées de support en cours de publication",
    supportUnconfiguredBody:
      "Les coordonnées officielles du support (téléphone, WhatsApp, e-mail et horaires) ne sont pas encore configurées dans l'application. Elles seront communiquées officiellement par LIVRET EXPRESS.",
    trackingShortcutTitle: "Vous cherchez uniquement où en est votre colis ?",
    trackingShortcutBody:
      "Le suivi public de colis est séparé du centre d'aide : munissez-vous de votre code LE-XXXX-XXXX-XXXX.",
    trackingShortcutCta: "Ouvrir le suivi de colis →",
    categories: [
      { id: "all", label: "Tous les thèmes" },
      { id: "inscription", label: "Inscription & validation" },
      { id: "identite", label: "Pièces d'identité" },
      { id: "abonnements", label: "Abonnements" },
      { id: "paiements", label: "Paiements" },
      { id: "commandes", label: "Commandes" },
      { id: "integrations", label: "Shopify & YouCan" },
      { id: "confirmation", label: "Confirmation & Closer" },
      { id: "entrepot", label: "Entrepôt & stocks" },
      { id: "livraisons", label: "Livraisons" },
      { id: "retours", label: "Retours & échecs" },
      { id: "especes", label: "Espèces & caisse" },
      { id: "securite", label: "Sécurité du compte" },
    ],
    items: [
      {
        id: "faq-ins-1",
        category: "inscription",
        audience: "Tous les profils",
        question: "Quels profils peuvent s'inscrire depuis la page publique ?",
        answer:
          "Trois profils partenaires sont ouverts depuis l'inscription publique : Commerçant, Livreur et Closer (téléopérateur). Les comptes internes (Direction et Administrateur) ne peuvent jamais être créés depuis l'inscription publique : ils sont attribués uniquement par la Direction.",
      },
      {
        id: "faq-ins-2",
        category: "inscription",
        audience: "Tous les profils",
        question:
          "Pourquoi mon compte reste-t-il en attente après mon inscription ?",
        answer:
          "Chaque dossier partenaire est soumis à une validation manuelle (KYC) par la Direction ou un Administrateur habilité. Vous pouvez suivre l'état de votre demande sur la page « Statut du dossier » dès votre connexion.",
      },
      {
        id: "faq-id-1",
        category: "identite",
        audience: "Commerçant • Livreur • Closer",
        question:
          "Comment fournir ma pièce d'identité (NNI ou Passeport) et mon selfie ?",
        answer:
          "Les pièces et le selfie doivent être capturés en direct avec votre caméra (aucun fichier importé depuis la galerie pour le selfie). Pour le NNI, deux captures sont demandées (recto et verso). Pour le Passeport, une seule photo nette de la page d'identité suffit, accompagnée de votre selfie de vérification.",
      },
      {
        id: "faq-abo-1",
        category: "abonnements",
        audience: "Commerçant",
        question:
          "Quelles sont les formules d'abonnement Commerçant et leurs tarifs ?",
        answer:
          "LIVRET EXPRESS propose trois formules mensuelles : Standard à 7 500 FCFA/mois (1 boutique, saisie manuelle, notifications finales), PRO à 12 500 FCFA/mois (jusqu'à 3 boutiques, Shopify & YouCan, gestion de stock, toutes notifications) et PRO MAX à 17 500 FCFA/mois (boutiques illimitées, multi-entrepôts, emballages et rapports avancés).",
      },
      {
        id: "faq-abo-2",
        category: "abonnements",
        audience: "Commerçant",
        question:
          "À quel moment un Commerçant choisit-il et paie-t-il son abonnement ?",
        answer:
          "Pendant l'inscription, vous indiquez simplement la formule et le mode de paiement souhaités. Le choix définitif et le paiement ne sont débloqués qu'après approbation manuelle de votre dossier KYC.",
      },
      {
        id: "faq-pay-1",
        category: "paiements",
        audience: "Commerçant",
        question: "Quels moyens de paiement sont disponibles pour l'abonnement ?",
        answer:
          "Les paiements locaux acceptent Airtel Money, Moov Money et le paiement en espèces/agence (avec justificatif déposé dans votre espace privé pour validation administrative). Le paiement en ligne par carte (Stripe) est optionnel et n'apparaît actif que lorsqu'il est officiellement activé par la plateforme.",
      },
      {
        id: "faq-pay-2",
        category: "paiements",
        audience: "Commerçant",
        question:
          "Que se passe-t-il en cas d'échéance ou de retard de renouvellement ?",
        answer:
          "Avant l'échéance, vous pouvez soumettre un renouvellement depuis la page « Mon abonnement ». En cas de délai de grâce ou de verrouillage pour impayé, la création de nouvelles commandes et les imports sont suspendus tout en conservant vos historiques et vos livraisons déjà en cours.",
      },
      {
        id: "faq-cmd-1",
        category: "commandes",
        audience: "Commerçant (Standard, PRO, PRO MAX)",
        question:
          "Quelles notifications reçoit le Commerçant selon son forfait ?",
        answer:
          "Avec la formule Standard, les notifications portent uniquement sur les statuts finaux clés (Confirmée et Livrée). Avec les formules PRO et PRO MAX, vous recevez les notifications sur tous les mouvements de la commande (confirmation, préparation, remise livreur, livraison ou retour).",
      },
      {
        id: "faq-int-1",
        category: "integrations",
        audience: "Commerçant PRO & PRO MAX",
        question:
          "Comment sont gérées les commandes importées depuis Shopify ou YouCan ?",
        answer:
          "Les webhooks vérifient d'abord la signature officielle de la boutique. Toute commande confirmée par Shopify ou YouCan est importée même si le téléphone, la zone ou la devise doivent être vérifiés : dans ce cas, elle est placée en « Commandes à vérifier » pour correction par l'Administration avant préparation ou expédition.",
      },
      {
        id: "faq-conf-1",
        category: "confirmation",
        audience: "Commerçant & Closer",
        question:
          "Comment fonctionne la confirmation par le Commerçant ou par un Closer ?",
        answer:
          "À la création d'une commande (ou sur votre boutique), vous choisissez soit la confirmation directe par vous-même, soit la confirmation téléphonique par un Closer afin de valider les coordonnées du client avant l'expédition.",
      },
      {
        id: "faq-ent-1",
        category: "entrepot",
        audience: "Commerçant & Administrateur",
        question: "Qui gère l'entrepôt et la préparation des colis ?",
        answer:
          "Il n'y a pas de compte « Magasinier » séparé : les opérations d'entrepôt (réception de stock, préparation des commandes, emballages et remise au livreur) sont assurées dans l'espace Administrateur par les administrateurs ayant reçu la permission correspondante de la Direction.",
      },
      {
        id: "faq-liv-1",
        category: "livraisons",
        audience: "Livreur & Commerçant",
        question:
          "Qui peut consulter les photos de preuve prises par les Livreurs ?",
        answer:
          "Les photos de prise en charge, de livraison ou d'échec sont stockées dans un espace privé chiffré. Elles sont accessibles uniquement au Livreur concerné, aux Administrateurs habilités et à la Direction. Aucun forfait Commerçant (Standard, PRO ou PRO MAX) ne donne accès à ces photos.",
      },
      {
        id: "faq-ret-1",
        category: "retours",
        audience: "Commerçant • Livreur • Administrateur",
        question:
          "Que se passe-t-il lorsqu'une livraison échoue ou que le colis est retourné ?",
        answer:
          "Le Livreur enregistre obligatoirement le motif et une preuve photo privée d'échec, puis retourne le colis à l'entrepôt pour réintégration en stock ou retour vers la boutique commerçante avec traçabilité complète.",
      },
      {
        id: "faq-esp-1",
        category: "especes",
        audience: "Livreur • Administrateur • Direction",
        question:
          "Comment sont contrôlées les espèces encaissées (COD) et les litiges ?",
        answer:
          "Chaque encaissement en espèces est suivi sur la tournée du Livreur et rapproché en caisse par un Administrateur habilité. Tout écart de caisse ouvre automatiquement un litige tracé dans le grand livre, examiné et résolu par la Direction.",
      },
      {
        id: "faq-sec-1",
        category: "securite",
        audience: "Tous les profils",
        question: "Comment est sécurisé l'accès à mon espace ?",
        answer:
          "Chaque route vérifie votre authentification, le statut approuvé de votre dossier KYC, vos permissions granulaires (pour les Administrateurs) et l'état de votre abonnement (pour les Commerçants). Toute action sensible (KYC, paiements, écritures comptables) est horodatée dans un journal d'audit.",
      },
    ],
    guides: [
      {
        id: "guide-register",
        title: "1. S'inscrire sur LIVRET EXPRESS",
        audience: "Commerçant • Livreur • Closer",
        steps: [
          "Cliquez sur « S'inscrire » ou « Créer un compte » depuis l'accueil.",
          "Choisissez votre profil (Commerçant, Livreur ou Closer).",
          "Remplissez vos informations personnelles et définissez votre mot de passe.",
          "Lisez et acceptez les conditions légales en vigueur puis validez.",
        ],
        actionHref: "/inscription",
        actionLabel: "Ouvrir l'inscription",
      },
      {
        id: "guide-kyc",
        title: "2. Faire vérifier son dossier KYC",
        audience: "Nouveaux partenaires",
        steps: [
          "À l'étape d'identité, choisissez NNI (recto + verso) ou Passeport (page photo unique).",
          "Prenez un selfie clair directement avec votre caméra.",
          "Si vous êtes Commerçant, indiquez votre formule (Standard, PRO ou PRO MAX) et votre mode de paiement souhaité.",
          "Suivez l'avancement depuis « Statut du dossier » en attendant la validation manuelle.",
        ],
      },
      {
        id: "guide-order",
        title: "3. Créer une commande",
        audience: "Commerçant approuvé & actif",
        steps: [
          "Une fois votre dossier approuvé et votre abonnement actif, configurez votre boutique.",
          "Ouvrez « Mes commandes » et cliquez sur « Créer une commande » (ou connectez Shopify/YouCan en PRO / PRO MAX).",
          "Choisissez le mode de confirmation (Commerçant ou Closer), la zone, le client et les articles.",
          "Un code de suivi public unique (LE-XXXX-XXXX-XXXX) est généré automatiquement.",
        ],
      },
      {
        id: "guide-track",
        title: "4. Suivre un colis sans compte",
        audience: "Clients destinataires & partenaires",
        steps: [
          "Récupérez votre code de suivi public au format LE-XXXX-XXXX-XXXX.",
          "Ouvrez la page dédiée « Suivre un colis ».",
          "Saisissez votre code pour afficher l'avancement en temps réel sans exposer de données privées.",
        ],
      },
      {
        id: "guide-help",
        title: "5. Demander de l'aide",
        audience: "Tous les utilisateurs",
        steps: [
          "Consultez d'abord le thème correspondant ci-dessous dans la FAQ.",
          "Préparez votre numéro de dossier, nom de boutique ou code de suivi LE-... sans jamais partager votre mot de passe.",
          "Utilisez les coordonnées officielles du support affichées dans l'encadré Support ci-dessous dès qu'elles sont publiées par LIVRET EXPRESS.",
        ],
      },
    ],
  },
  en: {
    heroEyebrow: "Official Help Center • LIVRET EXPRESS",
    heroTitle: "Help, FAQ & Step-by-Step Guides",
    heroSubtitle:
      "Find clear answers by role and subscription plan: KYC registration, plans, payments, orders, Shopify/YouCan, warehouse, deliveries and account security.",
    searchPlaceholder:
      "Search a keyword (e.g. KYC, passport, 7 500 FCFA, Shopify, cash)...",
    allCategoriesLabel: "All topics",
    noResultText: "No questions match this search in the selected category.",
    resetSearch: "Reset filters",
    guidesTitle: "Practical step-by-step guides",
    guidesSubtitle: "Official workflows for the main actions on the platform.",
    faqTitle: "Frequently asked questions by topic",
    faqSubtitle:
      "Select a question to read the full answer tailored to your role and plan.",
    supportTitle: "Contact LIVRET EXPRESS Support",
    supportSubtitle:
      "Official assistance for KYC reviews, subscriptions and operational questions.",
    supportConfiguredPhone: "Official phone (Call)",
    supportConfiguredWhatsapp: "Official WhatsApp",
    supportConfiguredEmail: "Official email",
    supportConfiguredFacebook: "Official Facebook page",
    supportConfiguredHours: "Published hours",
    supportUnconfiguredTitle: "Official support contact details pending setup",
    supportUnconfiguredBody:
      "Official support contact details (phone, WhatsApp, email and hours) are not configured yet in the application. They will be shared officially by LIVRET EXPRESS.",
    trackingShortcutTitle: "Looking only for your parcel status?",
    trackingShortcutBody:
      "Public parcel tracking is separated from the help center: have your LE-XXXX-XXXX-XXXX tracking code ready.",
    trackingShortcutCta: "Open parcel tracking →",
    categories: [
      { id: "all", label: "All topics" },
      { id: "inscription", label: "Registration & approval" },
      { id: "identite", label: "Identity documents" },
      { id: "abonnements", label: "Subscriptions" },
      { id: "paiements", label: "Payments" },
      { id: "commandes", label: "Orders" },
      { id: "integrations", label: "Shopify & YouCan" },
      { id: "confirmation", label: "Confirmation & Closer" },
      { id: "entrepot", label: "Warehouse & stock" },
      { id: "livraisons", label: "Deliveries" },
      { id: "retours", label: "Returns & failures" },
      { id: "especes", label: "Cash & reconciliation" },
      { id: "securite", label: "Account security" },
    ],
    items: [
      {
        id: "faq-ins-1",
        category: "inscription",
        audience: "All users",
        question: "Which profiles can sign up from the public registration page?",
        answer:
          "Three partner profiles can register publicly: Merchant, Courier and Closer (call operator). Internal Direction and Administrator accounts can never be created via public registration and are provisioned strictly by Direction.",
      },
      {
        id: "faq-ins-2",
        category: "inscription",
        audience: "All partners",
        question: "Why is my account pending review after signing up?",
        answer:
          "Every partner application goes through manual KYC approval by Direction or an authorized Administrator. You can check your review state on the Account Status page once signed in.",
      },
      {
        id: "faq-id-1",
        category: "identite",
        audience: "Merchant • Courier • Closer",
        question: "How do I submit my ID (National ID / Passport) and selfie?",
        answer:
          "ID photos and selfies must be captured live using your camera. National ID (NNI) requires both front and back captures; Passport requires one clear identity page capture plus your live selfie.",
      },
      {
        id: "faq-abo-1",
        category: "abonnements",
        audience: "Merchant",
        question: "What are the Merchant subscription plans and monthly prices?",
        answer:
          "Standard is 7,500 FCFA/month (1 store, manual orders, final notifications), PRO is 12,500 FCFA/month (up to 3 stores, Shopify & YouCan, stock management, all notifications), and PRO MAX is 17,500 FCFA/month (unlimited stores, multi-warehouse, packaging and advanced reports).",
      },
      {
        id: "faq-abo-2",
        category: "abonnements",
        audience: "Merchant",
        question: "When does a Merchant choose and pay for a plan?",
        answer:
          "During sign-up you indicate your intended plan and payment method. Final selection and payment submission are unlocked only after your KYC application is approved.",
      },
      {
        id: "faq-pay-1",
        category: "paiements",
        audience: "Merchant",
        question: "Which payment methods are supported?",
        answer:
          "Local payment methods include Airtel Money, Moov Money and cash/agency deposit (with receipt uploaded to private storage for verification). Card payment via Stripe is optional and enabled only when officially configured.",
      },
      {
        id: "faq-pay-2",
        category: "paiements",
        audience: "Merchant",
        question: "What happens at renewal or when a subscription expires?",
        answer:
          "You can submit a monthly renewal payment from your Subscription page. During grace period or past-due lock, new orders and imports are paused while order history and active deliveries remain accessible.",
      },
      {
        id: "faq-cmd-1",
        category: "commandes",
        audience: "Merchant (Standard, PRO, PRO MAX)",
        question: "Which order notifications are sent for each plan?",
        answer:
          "Standard receives final milestone notifications (Confirmed and Delivered). PRO and PRO MAX receive notifications across every order step.",
      },
      {
        id: "faq-int-1",
        category: "integrations",
        audience: "Merchant PRO & PRO MAX",
        question: "How are Shopify and YouCan orders imported?",
        answer:
          "Incoming webhooks are verified using the store signature. Confirmed orders are always imported; if phone format, zone or currency requires review, the order is flagged for verification by an Administrator before preparation and dispatch.",
      },
      {
        id: "faq-conf-1",
        category: "confirmation",
        audience: "Merchant & Closer",
        question: "How does Merchant vs Closer confirmation work?",
        answer:
          "Each order can be confirmed directly by the Merchant or assigned to a Closer for phone confirmation to verify customer details before dispatch.",
      },
      {
        id: "faq-ent-1",
        category: "entrepot",
        audience: "Merchant & Administrator",
        question: "Who manages warehouse preparation and inventory?",
        answer:
          "There is no separate Warehouse Manager role at launch. Warehouse tasks are handled inside the Administrator workspace by admins granted the warehouse permission by Direction.",
      },
      {
        id: "faq-liv-1",
        category: "livraisons",
        audience: "Courier & Merchant",
        question: "Who can view Courier delivery proof photos?",
        answer:
          "Delivery proof photos are stored in a private encrypted bucket and are accessible only to the assigned Courier, authorized Administrators and Direction. No Merchant plan grants access to courier photos.",
      },
      {
        id: "faq-ret-1",
        category: "retours",
        audience: "Merchant • Courier • Administrator",
        question: "What happens if a delivery fails or is returned?",
        answer:
          "The Courier records the failure reason and private photo proof, then returns the parcel to the warehouse for stock re-entry or return to the merchant store.",
      },
      {
        id: "faq-esp-1",
        category: "especes",
        audience: "Courier • Administrator • Direction",
        question: "How are cash-on-delivery collections and disputes handled?",
        answer:
          "Collected cash is tracked per delivery and reconciled by an authorized Administrator. Any cash variance creates an audited dispute reviewed and resolved by Direction.",
      },
      {
        id: "faq-sec-1",
        category: "securite",
        audience: "All profiles",
        question: "How is my account protected?",
        answer:
          "Every route checks session authentication, KYC approval status, granular admin permissions and active subscription state. Sensitive actions are recorded in immutable audit logs.",
      },
    ],
    guides: [
      {
        id: "guide-register",
        title: "1. Sign up on LIVRET EXPRESS",
        audience: "Merchant • Courier • Closer",
        steps: [
          "Click « Sign up » or « Create an account » on the home page.",
          "Select your partner profile (Merchant, Courier or Closer).",
          "Enter your personal details and set your password.",
          "Read and accept the published legal terms before continuing.",
        ],
        actionHref: "/inscription",
        actionLabel: "Go to registration",
      },
      {
        id: "guide-kyc",
        title: "2. Complete KYC verification",
        audience: "New partners",
        steps: [
          "Capture your National ID (front and back) or Passport (single photo page) live.",
          "Take a live verification selfie with your camera.",
          "If registering as a Merchant, select your intended plan and payment method.",
          "Track review progress on the Account Status page.",
        ],
      },
      {
        id: "guide-order",
        title: "3. Create an order",
        audience: "Approved & active Merchant",
        steps: [
          "Configure your store once your KYC is approved and subscription is active.",
          "Open My Orders to create a manual order (or connect Shopify/YouCan on PRO / PRO MAX).",
          "Choose Merchant or Closer confirmation, delivery zone, customer info and items.",
          "Share the automatically generated LE-XXXX-XXXX-XXXX tracking code.",
        ],
      },
      {
        id: "guide-track",
        title: "4. Track a parcel without an account",
        audience: "Customers & partners",
        steps: [
          "Obtain your public tracking code (format LE-XXXX-XXXX-XXXX).",
          "Open the dedicated Parcel Tracking page.",
          "Enter the code to inspect live delivery milestones safely.",
        ],
      },
      {
        id: "guide-help",
        title: "5. Request support",
        audience: "All users",
        steps: [
          "Check the relevant FAQ category below first.",
          "Prepare your tracking code (LE-...) or store name (never share your password).",
          "Use the official support channels below once published by LIVRET EXPRESS.",
        ],
      },
    ],
  },
  ar: {
    heroEyebrow: "مركز المساعدة الرسمي • LIVRET EXPRESS",
    heroTitle: "المساعدة والأسئلة الشائعة والأدلة العملية",
    heroSubtitle:
      "اعثر بسهولة على الإجابات حسب نوع الحساب والباقة: التسجيل والتحقق، الاشتراكات، الدفع، الطلبات، Shopify و YouCan، المستودع والتوصيل.",
    searchPlaceholder:
      "ابحث بكلمة مفتاحية (مثال: KYC، جواز السفر، 7 500 FCFA، Shopify)...",
    allCategoriesLabel: "جميع المواضيع",
    noResultText: "لا توجد أسئلة مطابقة لبحثك ضمن هذا القسم.",
    resetSearch: "إعادة ضبط البحث",
    guidesTitle: "أدلة عملية خطوة بخطوة",
    guidesSubtitle: "المسارات الرسمية للعمليات الأساسية على المنصة.",
    faqTitle: "الأسئلة الشائعة حسب الموضوع",
    faqSubtitle: "اضغط على أي سؤال لعرض الإجابة الكاملة المناسبة لحسابك وباقتك.",
    supportTitle: "التواصل مع دعم LIVRET EXPRESS",
    supportSubtitle: "المساعدة الرسمية لملفات التحقق والاشتراكات ومتابعة العمليات.",
    supportConfiguredPhone: "الهاتف الرسمي (اتصال)",
    supportConfiguredWhatsapp: "واتساب الرسمي",
    supportConfiguredEmail: "البريد الإلكتروني الرسمي",
    supportConfiguredFacebook: "صفحة فيسبوك الرسمية",
    supportConfiguredHours: "أوقات العمل المعلنة",
    supportUnconfiguredTitle: "بيانات الدعم الرسمية قيد الإعداد",
    supportUnconfiguredBody:
      "لم يتم بعد تكوين بيانات التواصل الرسمية مع الدعم (الهاتف، واتساب، البريد الإلكتروني وساعات العمل) داخل التطبيق، وسيتم الإعلان عنها رسمياً من طرف LIVRET EXPRESS.",
    trackingShortcutTitle: "هل تريد تتبع طردك فقط؟",
    trackingShortcutBody:
      "صفحة تتبع الطرود منفصلة عن مركز المساعدة: استخدم رمز التتبع LE-XXXX-XXXX-XXXX.",
    trackingShortcutCta: "فتح صفحة تتبع الطرد ←",
    categories: [
      { id: "all", label: "جميع المواضيع" },
      { id: "inscription", label: "التسجيل والاعتماد" },
      { id: "identite", label: "وثائق الهوية" },
      { id: "abonnements", label: "الاشتراكات" },
      { id: "paiements", label: "المدفوعات" },
      { id: "commandes", label: "الطلبات" },
      { id: "integrations", label: "Shopify و YouCan" },
      { id: "confirmation", label: "التأكيد والمؤكِّد" },
      { id: "entrepot", label: "المستودع والمخزون" },
      { id: "livraisons", label: "التوصيل" },
      { id: "retours", label: "المرتجعات والفشل" },
      { id: "especes", label: "النقدية والصندوق" },
      { id: "securite", label: "أمان الحساب" },
    ],
    items: [
      {
        id: "faq-ins-1",
        category: "inscription",
        audience: "جميع المستخدمين",
        question: "ما هي الحسابات المتاحة للتسجيل العام؟",
        answer:
          "تتوفر ثلاثة حسابات للشركاء عبر التسجيل العام: تاجر، مندوب توصيل، ومؤكِّد طلبات (Closer). أما حسابات الإدارة والمدير العام فلا يمكن إنشاؤها من التسجيل العام وتُمنح حصراً من الإدارة العليا.",
      },
      {
        id: "faq-ins-2",
        category: "inscription",
        audience: "جميع الشركاء",
        question: "لماذا يبقى حسابي قيد المراجعة بعد التسجيل؟",
        answer:
          "يخضع كل ملف لمراجعة يدوية (KYC) من طرف الإدارة المخولة. يمكنك متابعة حالة ملفك عبر صفحة «حالة الحساب» بعد تسجيل الدخول.",
      },
      {
        id: "faq-id-1",
        category: "identite",
        audience: "تاجر • مندوب • مؤكِّد",
        question: "كيف أرفع بطاقة الهوية أو جواز السفر وصورة السيلفي؟",
        answer:
          "يجب التقاط الوثائق والسيلفي مباشرة بالكاميرا. تتطلب بطاقة الهوية الوطنية وجهين (أمامي وخلفي)، بينما يتطلب جواز السفر صورة واحدة واضحة لصفحة البيانات مع صورة سيلفي مباشرة.",
      },
      {
        id: "faq-abo-1",
        category: "abonnements",
        audience: "التاجر",
        question: "ما هي باقات التجار وأسعارها الشهرية؟",
        answer:
          "تتوفر ثلاث باقات شهرية: Standard بسعر 7 500 FCFA (متجر واحد)، PRO بسعر 12 500 FCFA (حتى 3 متاجر مع ربط Shopify و YouCan وإدارة المخزون)، و PRO MAX بسعر 17 500 FCFA (متاجر غير محدودة ومستودعات وتغليف وتقارير متقدمة).",
      },
      {
        id: "faq-abo-2",
        category: "abonnements",
        audience: "التاجر",
        question: "متى يتم اختيار الباقة ودفع الاشتراك نهائياً؟",
        answer:
          "أثناء التسجيل تحدد الباقة وطريقة الدفع المفضلة فقط. لا يُفتح الدفع وتفعيل الاشتراك إلا بعد الموافقة اليدوية على ملف التحقق KYC.",
      },
      {
        id: "faq-pay-1",
        category: "paiements",
        audience: "التاجر",
        question: "ما هي وسائل الدفع المتاحة للاشتراك؟",
        answer:
          "الوسائل المحلية المتاحة هي Airtel Money و Moov Money والدفع النقدي في الوكالة مع إرفاق إيصال الدفع للتحقق. أما الدفع بالبطاقة (Stripe) فهو اختياري عند تفعيله رسمياً.",
      },
      {
        id: "faq-pay-2",
        category: "paiements",
        audience: "التاجر",
        question: "ماذا يحدث عند قرب انتهاء الاشتراك أو تأخر التجديد؟",
        answer:
          "يمكنك تقديم طلب تجديد من صفحة الاشتراك. وفي حال انتهاء المهلة أو التعليق، يتوقف إنشاء الطلبات الجديدة مع بقاء سجل الطلبات السابقة والطلبات الجارية متاحاً.",
      },
      {
        id: "faq-cmd-1",
        category: "commandes",
        audience: "التاجر",
        question: "ما هي الإشعارات التي يتلقاها التاجر حسب باقته؟",
        answer:
          "في باقة Standard تصل إشعارات الحالات النهائية (مؤكد وتم التسليم). وفي باقتي PRO و PRO MAX تصل إشعارات جميع مراحل الطلب.",
      },
      {
        id: "faq-int-1",
        category: "integrations",
        audience: "التاجر PRO و PRO MAX",
        question: "كيف تتم معالجة طلبات Shopify و YouCan المستوردة؟",
        answer:
          "تُستقبل الطلبات المؤكدة بعد التحقق من التوقيع الأمني للمتجر. وإذا كانت هناك بيانات ناقصة أو عملة غير XAF، يُدرج الطلب في قائمة «الطلبات التي تحتاج مراجعة» لتصحيحها قبل التجهيز والشحن.",
      },
      {
        id: "faq-conf-1",
        category: "confirmation",
        audience: "التاجر والمؤكِّد",
        question: "كيف يعمل التأكيد المباشر أو عبر المؤكِّد (Closer)؟",
        answer:
          "يمكن للتاجر تأكيد الطلب بنفسه أو إسناده إلى مؤكِّد عبر الهاتف للتحقق من بيانات العميل قبل الشحن.",
      },
      {
        id: "faq-ent-1",
        category: "entrepot",
        audience: "التاجر والإدارة",
        question: "من يدير المستودع وتجهيز الطلبات؟",
        answer:
          "لا يوجد دور منفصل لأمين المستودع عند الإطلاق؛ تُدار عمليات المستودع داخل مساحة المدير من طرف الإداريين المخولين من الإدارة العليا.",
      },
      {
        id: "faq-liv-1",
        category: "livraisons",
        audience: "المندوب والتاجر",
        question: "من يحق له مشاهدة صور إثبات التسليم؟",
        answer:
          "تحفظ صور إثبات التسليم في مساحة خاصة مشفرة ولا يطلع عليها سوى المندوب المعني والإدارة المخولة والإدارة العليا. لا تمنح أي باقة تاجر صلاحية الوصول إلى هذه الصور.",
      },
      {
        id: "faq-ret-1",
        category: "retours",
        audience: "التاجر • المندوب • الإدارة",
        question: "ماذا يحدث عند فشل التسليم أو إرجاع الطرد؟",
        answer:
          "يسجل المندوب سبب الفشل وصورة الإثبات الخاصة ثم يعيد الطرد إلى المستودع لإعادته إلى المخزون أو إلى التاجر مع تتبع كامل.",
      },
      {
        id: "faq-esp-1",
        category: "especes",
        audience: "المندوب • الإدارة",
        question: "كيف يتم ضبط المبالغ النقدية المحصلة عند التسليم؟",
        answer:
          "تُسجل المبالغ النقدية لكل تسليم وتتم مطابقتها في الصندوق من طرف إداري مخول، وأي فرق يفتح نزاعاً موثقاً تتولى الإدارة العليا البت فيه.",
      },
      {
        id: "faq-sec-1",
        category: "securite",
        audience: "جميع المستخدمين",
        question: "كيف يتم تأمين الوصول إلى الحسابات؟",
        answer:
          "تتحقق كل صفحة من الجلسة، واعتماد ملف KYC، والصلاحيات المحددة للإداريين، وحالة الاشتراك للتجار، مع تسجيل العمليات الحساسة في سجل التدقيق.",
      },
    ],
    guides: [
      {
        id: "guide-register",
        title: "1. إنشاء حساب في LIVRET EXPRESS",
        audience: "تاجر • مندوب • مؤكِّد",
        steps: [
          "اضغط على «إنشاء حساب» من الصفحة الرئيسية.",
          "اختر نوع حسابك (تاجر، مندوب توصيل أو مؤكِّد).",
          "أدخل بياناتك الشخصية وأنشئ كلمة المرور.",
          "اقرأ ووافق على الشروط القانونية ثم تابع.",
        ],
        actionHref: "/inscription",
        actionLabel: "الانتقال إلى التسجيل",
      },
      {
        id: "guide-kyc",
        title: "2. التحقق من ملف الهوية (KYC)",
        audience: "الشركاء الجدد",
        steps: [
          "التقط صورة بطاقة الهوية (الوجهين) أو جواز السفر (صفحة واحدة) مباشرة بالكاميرا.",
          "التقط صورة سيلفي واضحة مباشرة.",
          "للتاجر: حدد الباقة ووسيلة الدفع المطلوبة.",
          "تابع حالة مراجعة ملفك من صفحة حالة الحساب.",
        ],
      },
      {
        id: "guide-order",
        title: "3. إنشاء طلب جديد",
        audience: "تاجر معتمد ومفعّل",
        steps: [
          "بعد اعتماد ملفك وتفعيل الاشتراك، أنشئ متجرك.",
          "افتح «طلباتي» لإنشاء طلب يدوي أو اربط Shopify/YouCan في باقة PRO و PRO MAX.",
          "حدد طريقة التأكيد والمنطقة والعميل والمنتجات.",
          "يُنشأ رمز تتبع عام فريد بصيغة LE-XXXX-XXXX-XXXX تلقائياً.",
        ],
      },
      {
        id: "guide-track",
        title: "4. تتبع طرد بدون حساب",
        audience: "العملاء والشركاء",
        steps: [
          "احصل على رمز التتبع العام LE-XXXX-XXXX-XXXX.",
          "افتح صفحة تتبع الطرد.",
          "أدخل الرمز لمتابعة مراحل التوصيل بأمان.",
        ],
      },
      {
        id: "guide-help",
        title: "5. طلب المساعدة",
        audience: "جميع المستخدمين",
        steps: [
          "راجع القسم المناسب في الأسئلة الشائعة أدناه.",
          "جهز رمز التتبع أو اسم المتجر دون مشاركة كلمة المرور أبداً.",
          "تواصل عبر القنوات الرسمية المنشورة في صندوق الدعم أدناه عند تفعيلها من LIVRET EXPRESS.",
        ],
      },
    ],
  },
};
