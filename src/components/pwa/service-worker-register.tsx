"use client";

import { useEffect } from "react";

/**
 * Enregistre le Service Worker PWA côté navigateur en production ou sur localhost.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }

    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Échec silencieux tant que le socle est en mode préparation locale
    });
  }, []);

  return null;
}
