"use client";

import { useCallback, useSyncExternalStore } from "react";

/** То же имя события, что использует экран «Тренировка» для синхронизации вкладок. */
export const LOCAL_STORAGE_CHANGED_EVENT = "ereps-storage-changed";

export function notifyLocalStorageChanged() {
  window.dispatchEvent(new Event(LOCAL_STORAGE_CHANGED_EVENT));
}

/**
 * Значение ключа localStorage как внешний стор: обновляется при записи
 * в этой вкладке (notifyLocalStorageChanged) и в других вкладках ('storage').
 */
export function useLocalStorageRawValue(key: string): string | null {
  const subscribe = useCallback((onStoreChange: () => void) => {
    window.addEventListener("storage", onStoreChange);
    window.addEventListener(LOCAL_STORAGE_CHANGED_EVENT, onStoreChange);
    return () => {
      window.removeEventListener("storage", onStoreChange);
      window.removeEventListener(LOCAL_STORAGE_CHANGED_EVENT, onStoreChange);
    };
  }, []);

  const getSnapshot = useCallback(() => {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }, [key]);

  const getServerSnapshot = useCallback(() => null, []);

  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
