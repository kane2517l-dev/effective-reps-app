"use client";

import { useEffect, useSyncExternalStore } from "react";
import { SETTINGS_STORAGE_KEY, parseSettings } from "@/lib/storage";

function subscribeToSettings(onStoreChange: () => void): () => void {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener("ereps-storage-changed", onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener("ereps-storage-changed", onStoreChange);
  };
}

function getSettingsRaw(): string | null {
  try {
    return window.localStorage.getItem(SETTINGS_STORAGE_KEY);
  } catch {
    return null;
  }
}

function getServerRaw(): string | null {
  return null;
}

/**
 * Применяет тему из настроек (system/light/dark): переключает класс `dark`
 * на <html>, под который в globals.css настроен вариант тёмной темы Tailwind.
 */
export default function ThemeApplier() {
  const raw = useSyncExternalStore(subscribeToSettings, getSettingsRaw, getServerRaw);
  const theme = parseSettings(raw).theme;

  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const isDark = theme === "dark" || (theme === "system" && media.matches);
      root.classList.toggle("dark", isDark);
      root.style.colorScheme = isDark ? "dark" : "light";
    };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [theme]);

  return null;
}
