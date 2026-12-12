"use client";

import { useEffect, useState } from "react";

export type AppLanguage = "fr" | "en" | "ar";

export const LANGUAGE_STORAGE_KEY = "livret_express_lang";

export function applyDocumentLanguage(lang: AppLanguage): void {
  if (typeof document === "undefined") return;
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
}

export function useAppLanguage(): AppLanguage {
  const [lang, setLang] = useState<AppLanguage>("fr");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(
        LANGUAGE_STORAGE_KEY
      ) as AppLanguage | null;
      if (saved === "fr" || saved === "en" || saved === "ar") {
        setLang(saved);
        applyDocumentLanguage(saved);
      }
    } catch {
      // Ignore storage access restrictions
    }

    const onSync = (event: Event) => {
      const detail = (event as CustomEvent<AppLanguage>).detail;
      if (detail === "fr" || detail === "en" || detail === "ar") {
        setLang(detail);
        applyDocumentLanguage(detail);
      }
    };

    window.addEventListener("livret-lang-change", onSync);
    return () => window.removeEventListener("livret-lang-change", onSync);
  }, []);

  return lang;
}

export interface HomeTranslations {
  nav: {
    home: string;
    features: string;
    pricing: string;
    about: string;
    tracking: string;
    help: string;
    signIn: string;
    signUp: string;
    interfaceLanguage: string;
    openMenu: string;
    closeMenu: string;
  };
  hero: {
    badge: string;
    subtitle: string;
    highlights: [string, string, string];
    createAccount: string;
    discoverPlatform: string;
    previewLabel: string;
    deliveredStatus: string;
  };
  features: Array<{ title: string; description: string }>;
  pricing: {
    titlePrefix: string;
    titleHighlight: string;
    titleSuffix: string;
    subtitle: string;
    perMonth: string;
    mostComplete: string;
    choosePlan: string;
    standardFeatures: {
      oneStore: string;
      upToStores: (n: number) => string;
      manualOrders: string;
      confirmation: string;
      finalNotif: string;
      allNotif: string;
    };
    proFeatures: {
      unlimitedStores: string;
      upToStores: (n: number) => string;
      integrations: string;
      manualOrders: string;
      detailedTracking: string;
      stockMgmt: string;
      shipTracking: string;
      allNotif: string;
      finalNotif: string;
    };
    proMaxFeatures: {
      unlimitedStores: string;
      upToStores: (n: number) => string;
      advancedStock: string;
      warehouses: string;
      warehouseTracking: string;
      packaging: string;
      standardPrep: string;
      advancedReports: string;
      teamAccess: string;
    };
  };
  howItWorks: {
    titlePrefix: string;
    titleHighlight: string;
    steps: Array<{ title: string; subtitle: string }>;
  };
  about: {
    titlePrefix: string;
    titleHighlight: string;
    description: string;
    missionTitle: string;
    missionDesc: string;
    visionTitle: string;
    visionDesc: string;
    objectivesTitle: string;
    objectivesDesc: string;
  };
  coverage: {
    title: string;
    subtitle: string;
    cities: Array<{ name: string; primary?: boolean }>;
  };
  testimonialsFaq: {
    testimonialsTitle: string;
    testimonialsBadge: string;
    testimonialsEmptyNote: string;
    testimonialsItems: Array<{ label: string; detail: string }>;
    faqTitle: string;
    faqMoreLabel: string;
    faqItems: Array<{ q: string; a: string }>;
  };
  needHelp: {
    title: string;
    subtitle: string;
    whatsappCta: string;
    emailCta: string;
    helpPageCta: string;
  };
  trackingSection: {
    title: string;
    openFullPage: string;
    descriptionBeforeCode: string;
    descriptionAfterCode: string;
    placeholder: string;
    button: string;
    emptyError: string;
  };
  footer: {
    tagline: string;
    helpLink: string;
    trackingLink: string;
    signUpLink: string;
    signInLink: string;
    privacyLink: string;
    termsLink: string;
  };
  shell: {
    helpLink: string;
    signOut: string;
    languageLabel: string;
    openMenu: string;
    closeMenu: string;
    soonBadge: string;
    footerTagline: string;
    partialTranslationNotice: string;
  };
}

export const HOME_TRANSLATIONS: Record<AppLanguage, HomeTranslations> = {
  fr: {
    nav: {
      home: "Accueil",
      features: "Fonctionnalités",
      pricing: "Tarifs",
      about: "À propos",
      tracking: "Suivre un colis",
      help: "Aide & FAQ",
      signIn: "Se connecter",
      signUp: "S'inscrire",
      interfaceLanguage: "Langue de l'interface",
      openMenu: "Ouvrir le menu",
      closeMenu: "Fermer le menu",
    },
    hero: {
      badge: "Plateforme logistique et de livraison au Tchad",
      subtitle:
        "La solution simple et professionnelle pour gérer vos commandes, stocks et livraisons partout au Tchad.",
      highlights: [
        "Gestion des commandes",
        "Livraison rapide et sécurisée",
        "Suivi et rapports (selon votre formule)",
      ],
      createAccount: "Créer un compte",
      discoverPlatform: "Découvrir la plateforme",
      previewLabel: "Aperçu du suivi mobile de commande livrée",
      deliveredStatus: "Commande livrée",
    },
    features: [
      {
        title: "Plus de ventes",
        description: "Gagnez du temps et développez votre activité.",
      },
      {
        title: "Livraison fiable",
        description: "Un réseau de livreurs professionnels.",
      },
      {
        title: "Gestion de stocks",
        description: "Suivez vos entrées, sorties et disponibilités.",
      },
      {
        title: "Multi-boutiques",
        description: "Gérez une ou plusieurs boutiques (selon la formule).",
      },
      {
        title: "Rapports détaillés",
        description: "Statistiques et performance de votre business.",
      },
      {
        title: "Couverture nationale",
        description: "N'Djamena, Moundou, Abéché, Sarh et autres villes.",
      },
    ],
    pricing: {
      titlePrefix: "Choisissez la ",
      titleHighlight: "formule",
      titleSuffix: " adaptée à votre activité",
      subtitle:
        "Trois formules flexibles pour accompagner tous les commerçants, de la petite boutique à la grande entreprise.",
      perMonth: "/ mois",
      mostComplete: "Le plus complet",
      choosePlan: "Choisir",
      standardFeatures: {
        oneStore: "1 seule boutique",
        upToStores: (n) => `Jusqu'à ${n} boutique`,
        manualOrders: "Saisie manuelle des commandes",
        confirmation: "Confirmation (Commerçant ou Closer)",
        finalNotif: "Notifications finales : Confirmée et Livrée",
        allNotif: "Notifications à toutes les étapes",
      },
      proFeatures: {
        unlimitedStores: "Boutiques illimitées",
        upToStores: (n) => `Jusqu'à ${n} boutiques`,
        integrations: "Intégration Shopify et YouCan",
        manualOrders: "Saisie manuelle des commandes",
        detailedTracking: "Suivi détaillé des commandes",
        stockMgmt: "Gestion des stocks",
        shipTracking: "Suivi des expéditions",
        allNotif: "Notifications à toutes les étapes",
        finalNotif: "Notifications finales : Confirmée et Livrée",
      },
      proMaxFeatures: {
        unlimitedStores: "Boutiques illimitées",
        upToStores: (n) => `Jusqu'à ${n} boutiques`,
        advancedStock: "Gestion avancée des stocks",
        warehouses: "Entrepôts et emplacements",
        warehouseTracking: "Suivi d'entrepôt",
        packaging: "Gestion des emballages",
        standardPrep: "Préparation standard",
        advancedReports: "Rapports et analyses avancés",
        teamAccess: "Gestion commerciale multi-boutiques",
      },
    },
    howItWorks: {
      titlePrefix: "Comment ça ",
      titleHighlight: "marche ?",
      steps: [
        { title: "Inscrivez-vous", subtitle: "et choisissez votre formule" },
        { title: "Configurez votre", subtitle: "boutique" },
        { title: "Enregistrez vos", subtitle: "commandes" },
        { title: "Nous gérons la logistique", subtitle: "et la livraison" },
      ],
    },
    about: {
      titlePrefix: "À propos de ",
      titleHighlight: "LIVRET EXPRESS",
      description:
        "LIVRET EXPRESS est une plateforme tchadienne de gestion logistique et de livraison, conçue pour aider les commerçants à mieux gérer leurs commandes, leurs stocks et l'expédition de leurs produits en toute transparence.",
      missionTitle: "Notre mission",
      missionDesc:
        "Simplifier et sécuriser la logistique des commerçants au Tchad.",
      visionTitle: "Notre vision",
      visionDesc:
        "Devenir la référence de la logistique e-commerce et urbaine au Tchad.",
      objectivesTitle: "Nos objectifs",
      objectivesDesc:
        "Soutenir la croissance des boutiques en ligne et fiabiliser chaque livraison.",
    },
    coverage: {
      title: "Zones de couverture",
      subtitle:
        "Nos services démarrent à N'Djamena et s'étendent progressivement vers :",
      cities: [
        { name: "N'Djamena", primary: true },
        { name: "Moundou" },
        { name: "Abéché" },
        { name: "Sarh" },
      ],
    },
    testimonialsFaq: {
      testimonialsTitle: "Témoignages clients",
      testimonialsBadge: "Retours vérifiés",
      testimonialsEmptyNote:
        "Les avis vérifiés de nos premiers commerçants et partenaires livreurs seront publiés ici au fur et à mesure de leurs livraisons réelles.",
      testimonialsItems: [
        {
          label: "Commerçants (Standard, PRO, PRO MAX)",
          detail:
            "Suivi des commandes, gestion des boutiques, contrôle des retours et rapports financiers.",
        },
        {
          label: "Livreurs & Closers partenaires",
          detail:
            "Missions encadrées avec vérification d'identité, confirmation téléphonique tracée et suivi clair des gains.",
        },
      ],
      faqTitle: "Questions fréquentes (FAQ)",
      faqMoreLabel: "Voir toute l'Aide & FAQ →",
      faqItems: [
        {
          q: "Comment s'inscrire sur LIVRET EXPRESS ?",
          a: "Choisissez votre profil (Commerçant, Livreur ou Closer), complétez vos informations, filmez votre pièce d'identité et votre selfie, puis attendez la validation manuelle de votre dossier avant l'activation.",
        },
        {
          q: "Quelles sont les formules commerçants ?",
          a: "Trois formules mensuelles sont proposées : Standard (7 500 FCFA), PRO (12 500 FCFA) et PRO MAX (17 500 FCFA), selon votre nombre de boutiques et vos besoins logistiques.",
        },
        {
          q: "Comment suivre un colis sans compte ?",
          a: "Utilisez le code de suivi public (format LE-XXXX-XXXX-XXXX) sur la page « Suivre un colis » ou dans l'encadré ci-dessous.",
        },
      ],
    },
    needHelp: {
      title: "Besoin d'aide ? Contactez-nous",
      subtitle:
        "Notre équipe vous accompagne pour l'inscription, le suivi et les abonnements.",
      whatsappCta: "Nous écrire sur WhatsApp",
      emailCta: "Envoyer un e-mail",
      helpPageCta: "Consulter Aide & FAQ",
    },
    trackingSection: {
      title: "Suivre un colis sans compte",
      openFullPage: "Ouvrir la page de suivi →",
      descriptionBeforeCode: "Entrez votre code de suivi public (format ",
      descriptionAfterCode:
        ") pour consulter la progression de votre livraison.",
      placeholder: "Code de suivi (ex. LE-7K9M-2P4X-8Q3N)",
      button: "Suivre mon colis",
      emptyError:
        "Veuillez saisir votre code de suivi (ex. LE-XXXX-XXXX-XXXX).",
    },
    footer: {
      tagline: "— Plateforme logistique et de livraison au Tchad",
      helpLink: "Aide & FAQ",
      trackingLink: "Suivre un colis",
      signUpLink: "S'inscrire",
      signInLink: "Se connecter",
      privacyLink: "Politique de confidentialité",
      termsLink: "Conditions d'utilisation",
    },
    shell: {
      helpLink: "Aide & FAQ",
      signOut: "Déconnexion",
      languageLabel: "Langue",
      openMenu: "Ouvrir le menu",
      closeMenu: "Fermer le menu",
      soonBadge: "Bientôt",
      footerTagline: "Logistique et livraison professionnelle au Tchad.",
      partialTranslationNotice:
        "La traduction EN/AR couvre l'accueil, l'authentification, l'aide et les espaces principaux.",
    },
  },
  en: {
    nav: {
      home: "Home",
      features: "Features",
      pricing: "Pricing",
      about: "About",
      tracking: "Track a parcel",
      help: "Help & FAQ",
      signIn: "Sign in",
      signUp: "Sign up",
      interfaceLanguage: "Interface language",
      openMenu: "Open menu",
      closeMenu: "Close menu",
    },
    hero: {
      badge: "Logistics and delivery platform in Chad",
      subtitle:
        "The simple, professional solution to manage your orders, inventory and deliveries anywhere in Chad.",
      highlights: [
        "Order management",
        "Fast and secure delivery",
        "Tracking and reports (depending on your plan)",
      ],
      createAccount: "Create an account",
      discoverPlatform: "Explore the platform",
      previewLabel: "Mobile preview of a delivered order",
      deliveredStatus: "Order delivered",
    },
    features: [
      {
        title: "More sales",
        description: "Save time and grow your business.",
      },
      {
        title: "Reliable delivery",
        description: "A network of vetted delivery couriers.",
      },
      {
        title: "Stock management",
        description: "Track inbound, outbound and available stock.",
      },
      {
        title: "Multi-store",
        description: "Manage one or several stores (depending on your plan).",
      },
      {
        title: "Detailed reports",
        description: "Statistics and performance overview of your business.",
      },
      {
        title: "National coverage",
        description: "N'Djamena, Moundou, Abéché, Sarh and other cities.",
      },
    ],
    pricing: {
      titlePrefix: "Choose the ",
      titleHighlight: "plan",
      titleSuffix: " built for your business",
      subtitle:
        "Three flexible monthly plans tailored to every merchant, from a single shop to multi-warehouse operations.",
      perMonth: "/ month",
      mostComplete: "Most complete",
      choosePlan: "Choose",
      standardFeatures: {
        oneStore: "1 single store",
        upToStores: (n) => `Up to ${n} store(s)`,
        manualOrders: "Manual order entry",
        confirmation: "Confirmation (Merchant or Closer)",
        finalNotif: "Final notifications: Confirmed & Delivered",
        allNotif: "Notifications at every step",
      },
      proFeatures: {
        unlimitedStores: "Unlimited stores",
        upToStores: (n) => `Up to ${n} stores`,
        integrations: "Shopify & YouCan integration",
        manualOrders: "Manual order entry",
        detailedTracking: "Detailed order tracking",
        stockMgmt: "Inventory management",
        shipTracking: "Shipment tracking",
        allNotif: "Notifications at every step",
        finalNotif: "Final notifications: Confirmed & Delivered",
      },
      proMaxFeatures: {
        unlimitedStores: "Unlimited stores",
        upToStores: (n) => `Up to ${n} stores`,
        advancedStock: "Advanced inventory management",
        warehouses: "Warehouses & locations",
        warehouseTracking: "Warehouse tracking",
        packaging: "Packaging management",
        standardPrep: "Standard preparation",
        advancedReports: "Advanced reports & analytics",
        teamAccess: "Multi-store commercial operations",
      },
    },
    howItWorks: {
      titlePrefix: "How does it ",
      titleHighlight: "work?",
      steps: [
        { title: "Sign up", subtitle: "and choose your plan" },
        { title: "Configure your", subtitle: "store" },
        { title: "Record your", subtitle: "orders" },
        { title: "We handle logistics", subtitle: "and delivery" },
      ],
    },
    about: {
      titlePrefix: "About ",
      titleHighlight: "LIVRET EXPRESS",
      description:
        "LIVRET EXPRESS is a Chadian logistics and delivery management platform built to help merchants manage orders, inventory, and product deliveries reliably and transparently.",
      missionTitle: "Our mission",
      missionDesc:
        "Simplify and secure everyday logistics for merchants across Chad.",
      visionTitle: "Our vision",
      visionDesc:
        "Become the trusted standard for e-commerce and urban delivery in Chad.",
      objectivesTitle: "Our objectives",
      objectivesDesc:
        "Support online stores' growth and keep every delivery verifiable.",
    },
    coverage: {
      title: "Coverage areas",
      subtitle:
        "Our services operate in N'Djamena and expand progressively toward:",
      cities: [
        { name: "N'Djamena", primary: true },
        { name: "Moundou" },
        { name: "Abéché" },
        { name: "Sarh" },
      ],
    },
    testimonialsFaq: {
      testimonialsTitle: "Customer testimonials",
      testimonialsBadge: "Verified feedback",
      testimonialsEmptyNote:
        "Verified feedback from our merchants and partner couriers will be published here as real deliveries are completed.",
      testimonialsItems: [
        {
          label: "Merchants (Standard, PRO, PRO MAX)",
          detail:
            "Order management, multi-store operations, return tracking, and financial reports.",
        },
        {
          label: "Partner Couriers & Closers",
          detail:
            "KYC-verified missions, traced phone confirmation, and clear earnings tracking.",
        },
      ],
      faqTitle: "Frequently asked questions (FAQ)",
      faqMoreLabel: "Open Help & FAQ →",
      faqItems: [
        {
          q: "How do I sign up on LIVRET EXPRESS?",
          a: "Select your profile (Merchant, Courier or Closer), fill in your details, capture your ID document and live selfie via camera, then await manual approval before activation.",
        },
        {
          q: "What merchant plans are available?",
          a: "Three monthly plans are offered: Standard (7,500 FCFA), PRO (12,500 FCFA), and PRO MAX (17,500 FCFA), tailored to store count and logistics tools.",
        },
        {
          q: "How can I track a parcel without an account?",
          a: "Enter your public tracking code (format LE-XXXX-XXXX-XXXX) on the Track a parcel page or in the search box below.",
        },
      ],
    },
    needHelp: {
      title: "Need help? Contact us",
      subtitle:
        "Our team assists you with registration, parcel tracking, and subscriptions.",
      whatsappCta: "Message us on WhatsApp",
      emailCta: "Send an email",
      helpPageCta: "Open Help & FAQ",
    },
    trackingSection: {
      title: "Track a parcel without an account",
      openFullPage: "Open tracking page →",
      descriptionBeforeCode: "Enter your public tracking code (format ",
      descriptionAfterCode: ") to check the progress of your delivery.",
      placeholder: "Tracking code (e.g. LE-7K9M-2P4X-8Q3N)",
      button: "Track parcel",
      emptyError: "Please enter your tracking code (e.g. LE-XXXX-XXXX-XXXX).",
    },
    footer: {
      tagline: "— Logistics and delivery platform in Chad",
      helpLink: "Help & FAQ",
      trackingLink: "Track a parcel",
      signUpLink: "Sign up",
      signInLink: "Sign in",
      privacyLink: "Privacy policy",
      termsLink: "Terms of service",
    },
    shell: {
      helpLink: "Help & FAQ",
      signOut: "Sign out",
      languageLabel: "Language",
      openMenu: "Open menu",
      closeMenu: "Close menu",
      soonBadge: "Soon",
      footerTagline: "Professional logistics and delivery in Chad.",
      partialTranslationNotice:
        "Note: official legal clauses and certain detailed internal operations/accounting tables remain shown in French reference wording.",
    },
  },
  ar: {
    nav: {
      home: "الرئيسية",
      features: "المزايا",
      pricing: "الباقات",
      about: "حول المنصة",
      tracking: "تتبع الطرد",
      help: "المساعدة والأسئلة",
      signIn: "تسجيل الدخول",
      signUp: "إنشاء حساب",
      interfaceLanguage: "لغة الواجهة",
      openMenu: "فتح القائمة",
      closeMenu: "إغلاق القائمة",
    },
    hero: {
      badge: "منصة اللوجستيك والتوصيل في تشاد",
      subtitle:
        "الحل البسيط والاحترافي لإدارة الطلبات والمخزون والتوصيل في جميع أنحاء تشاد.",
      highlights: [
        "إدارة الطلبات",
        "توصيل سريع وآمن",
        "تتبع وتقارير (حسب الباقة)",
      ],
      createAccount: "إنشاء حساب",
      discoverPlatform: "اكتشف المنصة",
      previewLabel: "معاينة تتبع الطلب على الهاتف",
      deliveredStatus: "تم تسليم الطلب",
    },
    features: [
      {
        title: "مبيعات أكثر",
        description: "وفّر الوقت وطوّر نشاطك التجاري.",
      },
      {
        title: "توصيل موثوق",
        description: "شبكة من المندوبين المعتمدين.",
      },
      {
        title: "إدارة المخزون",
        description: "تابع الوارد والصادر والكميات المتوفرة.",
      },
      {
        title: "تعدد المتاجر",
        description: "أدِر متجراً واحداً أو عدة متاجر (حسب الباقة).",
      },
      {
        title: "تقارير مفصلة",
        description: "إحصائيات وأداء نشاطك التجاري.",
      },
      {
        title: "تغطية وطنية",
        description: "نجامينا وموندو وأبيشي وسار ومدن أخرى.",
      },
    ],
    pricing: {
      titlePrefix: "اختر ",
      titleHighlight: "الباقة",
      titleSuffix: " المناسبة لنشاطك",
      subtitle:
        "ثلاث باقات شهرية مرنة لمواكبة جميع التجار، من المتجر الصغير إلى المؤسسة الكبرى.",
      perMonth: "/ شهرياً",
      mostComplete: "الأكثر اكتمالاً",
      choosePlan: "اختر",
      standardFeatures: {
        oneStore: "متجر واحد فقط",
        upToStores: (n) => `حتى ${n} متجر`,
        manualOrders: "إدخال يدوي للطلبات",
        confirmation: "التأكيد (التاجر أو المؤكِّد)",
        finalNotif: "إشعارات نهائية: مؤكد وتم التسليم",
        allNotif: "إشعارات في جميع المراحل",
      },
      proFeatures: {
        unlimitedStores: "متاجر غير محدودة",
        upToStores: (n) => `حتى ${n} متاجر`,
        integrations: "ربط Shopify و YouCan",
        manualOrders: "إدخال يدوي للطلبات",
        detailedTracking: "تتبع مفصل للطلبات",
        stockMgmt: "إدارة المخزون",
        shipTracking: "تتبع الشحنات",
        allNotif: "إشعارات في جميع المراحل",
        finalNotif: "إشعارات نهائية: مؤكد وتم التسليم",
      },
      proMaxFeatures: {
        unlimitedStores: "متاجر غير محدودة",
        upToStores: (n) => `حتى ${n} متاجر`,
        advancedStock: "إدارة متقدمة للمخزون",
        warehouses: "المستودعات والمواقع",
        warehouseTracking: "متابعة المستودع",
        packaging: "إدارة التغليف",
        standardPrep: "تجهيز قياسي",
        advancedReports: "تقارير وتحليلات متقدمة",
        teamAccess: "إدارة تجارية متعددة المتاجر",
      },
    },
    howItWorks: {
      titlePrefix: "كيف ",
      titleHighlight: "تعمل المنصة؟",
      steps: [
        { title: "سجّل حسابك", subtitle: "واختر باقتك المناسبة" },
        { title: "أعدّ", subtitle: "متجرك" },
        { title: "سجّل", subtitle: "طلباتك" },
        { title: "نتولى اللوجستيك", subtitle: "والتوصيل" },
      ],
    },
    about: {
      titlePrefix: "عن ",
      titleHighlight: "LIVRET EXPRESS",
      description:
        "LIVRET EXPRESS منصة تشادية لإدارة اللوجستيك والتوصيل، صُممت لمساعدة التجار على إدارة الطلبات والمخزون وشحن المنتجات بكل موثوقية ووضوح.",
      missionTitle: "مهمتنا",
      missionDesc: "تبسيط وتأمين الخدمات اللوجستية للتجار في تشاد.",
      visionTitle: "رؤيتنا",
      visionDesc: "أن نكون المرجع الأول للوجستيك التجارة الإلكترونية في تشاد.",
      objectivesTitle: "أهدافنا",
      objectivesDesc: "دعم نمو المتاجر الإلكترونية وتسهيل كل عملية توصيل.",
    },
    coverage: {
      title: "مناطق التغطية",
      subtitle: "خدماتنا متوفرة في نجامينا وتتوسع تدريجياً نحو:",
      cities: [
        { name: "نجامينا", primary: true },
        { name: "موندو" },
        { name: "أبيشي" },
        { name: "سار" },
      ],
    },
    testimonialsFaq: {
      testimonialsTitle: "آراء العملاء",
      testimonialsBadge: "مراجعات موثقة",
      testimonialsEmptyNote:
        "سيتم نشر تقييمات التجار وشركاء التوصيل المعتمدين هنا مع اكتمال عمليات التوصيل الفعلية.",
      testimonialsItems: [
        {
          label: "التجار (Standard و PRO و PRO MAX)",
          detail:
            "متابعة الطلبات، إدارة المتاجر، مراقبة المرتجعات والتقارير المالية.",
        },
        {
          label: "المندوبون والمؤكِّدون",
          detail:
            "مهام موثقة بالهوية، تأكيد هاتفي مسجل ومتابعة واضحة للأرباح.",
        },
      ],
      faqTitle: "الأسئلة الشائعة (FAQ)",
      faqMoreLabel: "عرض صفحة المساعدة والأسئلة ←",
      faqItems: [
        {
          q: "كيف أسجّل في LIVRET EXPRESS؟",
          a: "اختر ملفك (تاجر، مندوب توصيل أو مؤكِّد)، أكمل بياناتك وصوّر وثيقة الهوية والسيلفي بالكاميرا، ثم انتظر الموافقة الإدارية قبل التفعيل.",
        },
        {
          q: "ما هي الباقات المتوفرة للتجار؟",
          a: "تتوفر ثلاث باقات شهرية: Standard (7,500 فرنك)، PRO (12,500 فرنك) و PRO MAX (17,500 فرنك).",
        },
        {
          q: "كيف أتتبع طرداً بدون حساب؟",
          a: "أدخل رمز التتبع العام (LE-XXXX-XXXX-XXXX) في صفحة تتبع الطرد أو في المربع أدناه.",
        },
      ],
    },
    needHelp: {
      title: "هل تحتاج إلى مساعدة؟ تواصل معنا",
      subtitle:
        "فريقنا يرافقك في التسجيل وتتبع الطرود وإدارة الاشتراكات.",
      whatsappCta: "راسلنا عبر واتساب",
      emailCta: "إرسال بريد إلكتروني",
      helpPageCta: "صفحة المساعدة والأسئلة",
    },
    trackingSection: {
      title: "تتبع طرداً بدون حساب",
      openFullPage: "فتح صفحة التتبع ←",
      descriptionBeforeCode: "أدخل رمز التتبع العام (بصيغة ",
      descriptionAfterCode: ") لمعرفة حالة توصيل طلبك.",
      placeholder: "رمز التتبع (مثال: LE-7K9M-2P4X-8Q3N)",
      button: "تتبع الطرد",
      emptyError: "يرجى إدخال رمز التتبع (مثال: LE-XXXX-XXXX-XXXX).",
    },
    footer: {
      tagline: "— منصة اللوجستيك والتوصيل في تشاد",
      helpLink: "المساعدة والأسئلة",
      trackingLink: "تتبع طرداً",
      signUpLink: "إنشاء حساب",
      signInLink: "تسجيل الدخول",
      privacyLink: "سياسة الخصوصية",
      termsLink: "شروط الاستخدام",
    },
    shell: {
      helpLink: "المساعدة والأسئلة",
      signOut: "تسجيل الخروج",
      languageLabel: "اللغة",
      openMenu: "فتح القائمة",
      closeMenu: "إغلاق القائمة",
      soonBadge: "قريباً",
      footerTagline: "منصة اللوجستيك والتوصيل الاحترافي في تشاد.",
      partialTranslationNotice:
        "ملاحظة: تبقى البنود القانونية الرسمية وبعض جداول العمليات والمحاسبة التفصيلية معروضة بالصيغة المرجعية الفرنسية.",
    },
  },
};
