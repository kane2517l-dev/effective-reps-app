"use client";

import { useMemo, useState } from "react";
import type { SeriesCurve } from "@/lib/ereps";
import {
  CUSTOM_EXERCISES_STORAGE_KEY,
  HISTORY_STORAGE_KEY,
  PROGRAMS_STORAGE_KEY,
  SETTINGS_STORAGE_KEY,
  getDefaultStorage,
  parseSettings,
  saveSettings,
  type KeyValueStorage,
  type MuscleDetailPreset,
  type ThemePreference,
  type TrainingSettings,
} from "@/lib/storage";
import {
  notifyLocalStorageChanged,
  useLocalStorageRawValue,
} from "@/lib/useLocalStorageRawValue";

const ALL_STORAGE_KEYS = [
  HISTORY_STORAGE_KEY,
  SETTINGS_STORAGE_KEY,
  PROGRAMS_STORAGE_KEY,
  CUSTOM_EXERCISES_STORAGE_KEY,
] as const;

function removeKey(storage: KeyValueStorage, key: string) {
  if (typeof storage.removeItem === "function") {
    storage.removeItem(key);
  } else {
    storage.setItem(key, key === SETTINGS_STORAGE_KEY ? "{}" : "[]");
  }
}

function ToggleRow({
  id,
  label,
  description,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div>
        <label htmlFor={id} className="font-medium">
          {label}
        </label>
        <p className="mt-0.5 text-sm leading-6 text-zinc-500 dark:text-zinc-400">
          {description}
        </p>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-8 w-14 shrink-0 rounded-full transition ${
          checked ? "bg-emerald-600" : "bg-zinc-300 dark:bg-zinc-700"
        }`}
      >
        <span
          className={`absolute top-1 left-1 h-6 w-6 rounded-full bg-white shadow transition-transform ${
            checked ? "translate-x-6" : "translate-x-0"
          }`}
        />
      </button>
    </div>
  );
}

export default function SettingsScreen() {
  const settingsRaw = useLocalStorageRawValue(SETTINGS_STORAGE_KEY);
  const settings = useMemo(() => parseSettings(settingsRaw), [settingsRaw]);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [resetDone, setResetDone] = useState(false);

  function updateSettings(patch: Partial<TrainingSettings>) {
    const storage = getDefaultStorage();
    if (!storage) return;
    saveSettings(storage, { ...settings, ...patch });
    notifyLocalStorageChanged();
    setResetDone(false);
  }

  function resetAllData() {
    const storage = getDefaultStorage();
    if (!storage) return;
    for (const key of ALL_STORAGE_KEYS) {
      removeKey(storage, key);
    }
    notifyLocalStorageChanged();
    setConfirmingReset(false);
    setResetDone(true);
  }

  const curveOptions: { value: SeriesCurve; label: string }[] = [
    { value: "linear", label: "Линейная" },
    { value: "hyperbolic", label: "Гиперболическая" },
  ];

  const themeOptions: { value: ThemePreference; label: string }[] = [
    { value: "system", label: "Системная" },
    { value: "light", label: "Светлая" },
    { value: "dark", label: "Тёмная" },
  ];

  const musclePresetOptions: { value: MuscleDetailPreset; label: string }[] = [
    { value: "full", label: "Все мышцы" },
    { value: "main", label: "Только основные (фактор 1.0)" },
  ];

  return (
    <section className="space-y-6 py-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Настройки</h1>
        <p className="max-w-2xl text-sm leading-6 text-zinc-600 dark:text-zinc-400 sm:text-base">
          Значения по умолчанию для экрана «Тренировка» и «Матрицы прогресса». Всё
          хранится локально в браузере, без сервера.
        </p>
      </div>

      <div className="divide-y divide-zinc-200 rounded-2xl border border-zinc-200 bg-white px-5 dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
        <ToggleRow
          id="allow-fives-for-legs"
          label="Разрешить «пятёрки» для ног"
          description="Когда выключено, тренировки ног в режиме пятёрок показывают мягкое предупреждение с альтернативой."
          checked={settings.allowFivesForLegs}
          onChange={(value) => updateSettings({ allowFivesForLegs: value })}
        />
        <ToggleRow
          id="sound"
          label="Звук таймера"
          description="Короткие сигналы Web Audio за 3/2/1 секунды и на старте подхода."
          checked={settings.soundEnabled}
          onChange={(value) => updateSettings({ soundEnabled: value })}
        />
        <ToggleRow
          id="speech"
          label="Голосовые подсказки"
          description="Web Speech API произносит «3, 2, 1» и «Старт» на русском (если браузер поддерживает)."
          checked={settings.speechEnabled}
          onChange={(value) => updateSettings({ speechEnabled: value })}
        />
      </div>

      <details className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
        <summary className="cursor-pointer font-semibold">
          Экспериментально: модель расчёта очков
        </summary>
        <p className="mt-2 text-sm leading-6 text-zinc-500 dark:text-zinc-400">
          Почти всем подходит «Линейная» — она включена по умолчанию. «Гиперболическая»
          модель сильнее начисляет очки за ранние подходы; выбирайте её только если
          специально сравниваете модели. Настройка применяется на экране «Тренировка» и
          в «Матрице прогресса».
        </p>
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Профиль кривой">
          {curveOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={settings.curve === option.value}
              onClick={() => updateSettings({ curve: option.value })}
              className={`min-h-11 rounded-full px-4 text-sm font-medium transition ${
                settings.curve === option.value
                  ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                  : "bg-zinc-200 text-zinc-700 hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-200"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </details>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <label htmlFor="time-cap" className="font-semibold">
            Лимит времени тренировки, мин
          </label>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Лимит времени по умолчанию для подсказки на следующую тренировку.
            Значение из конструктора имеет приоритет.
          </p>
          <input
            id="time-cap"
            type="number"
            inputMode="numeric"
            min={1}
            max={240}
            value={settings.timeCapMinutes}
            onChange={(event) => {
              const value = Number.parseInt(event.target.value, 10);
              if (!Number.isNaN(value)) {
                updateSettings({
                  timeCapMinutes: Math.min(240, Math.max(1, value)),
                });
              }
            }}
            className="mt-3 min-h-12 w-32 rounded-xl border border-zinc-300 bg-white px-3 text-center text-base font-medium tabular-nums dark:border-zinc-700 dark:bg-zinc-950"
          />
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="font-semibold">Пресет детализации мышц</h2>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Какие группы показывает «Матрица прогресса».
          </p>
          <div className="mt-3 flex flex-col gap-2">
            {musclePresetOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={settings.muscleDetailPreset === option.value}
                onClick={() => updateSettings({ muscleDetailPreset: option.value })}
                className={`min-h-11 rounded-xl px-4 text-left text-sm font-medium transition ${
                  settings.muscleDetailPreset === option.value
                    ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                    : "bg-zinc-200 text-zinc-700 hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-200"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="font-semibold">Тема оформления</h2>
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Тема оформления">
          {themeOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={settings.theme === option.value}
              onClick={() => updateSettings({ theme: option.value })}
              className={`min-h-11 rounded-full px-4 text-sm font-medium transition ${
                settings.theme === option.value
                  ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                  : "bg-zinc-200 text-zinc-700 hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-200"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-red-200 bg-red-50 p-5 dark:border-red-900 dark:bg-red-950/40">
        <h2 className="font-semibold text-red-900 dark:text-red-100">Сброс локальных данных</h2>
        <p className="mt-1 text-sm leading-6 text-red-800/80 dark:text-red-200/80">
          Удаляет историю тренировок, программы, свои упражнения и настройки из
          localStorage этого браузера. Действие нельзя отменить — перед сбросом можно
          экспортировать данные на экране «Матрица прогресса».
        </p>
        {resetDone ? (
          <p className="mt-3 rounded-xl bg-white/70 p-3 text-sm font-medium text-red-900 dark:bg-zinc-950/50 dark:text-red-100">
            Данные сброшены. Настройки возвращены к значениям по умолчанию.
          </p>
        ) : confirmingReset ? (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-red-900 dark:text-red-100">
              Точно сбросить все локальные данные?
            </span>
            <button
              type="button"
              onClick={resetAllData}
              className="min-h-12 rounded-xl bg-red-600 px-5 text-base font-semibold text-white transition hover:bg-red-500"
            >
              Да, сбросить всё
            </button>
            <button
              type="button"
              onClick={() => setConfirmingReset(false)}
              className="min-h-12 rounded-xl bg-white px-5 text-base font-medium text-zinc-800 transition hover:bg-zinc-100 dark:bg-zinc-800 dark:text-zinc-100"
            >
              Отмена
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmingReset(true)}
            className="mt-4 min-h-12 rounded-xl bg-red-600 px-5 text-base font-semibold text-white transition hover:bg-red-500"
          >
            Сбросить локальные данные
          </button>
        )}
      </div>
    </section>
  );
}
