"use client";

import { useEffect } from "react";

/** Регистрирует service worker только в production (в dev может мешать HMR). */
export default function ServiceWorkerRegistration() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Офлайн-кэш опционален: ошибка регистрации не ломает приложение.
    });
  }, []);

  return null;
}
