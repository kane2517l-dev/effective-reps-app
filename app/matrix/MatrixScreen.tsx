"use client";

import { useMemo, useState } from "react";
import { MUSCLE_GROUP_LABELS_RU, EXERCISE_PRESETS } from "@/lib/presets";
import {
  buildExerciseProgress,
  buildProgressMatrix,
} from "@/lib/matrix";
import {
  HISTORY_STORAGE_KEY,
  SETTINGS_STORAGE_KEY,
  clearHistory,
  getDefaultStorage,
  loadCustomExercises,
  loadHistory,
  loadPrograms,
  parseHistory,
  parseSettings,
  saveCustomExercises,
  saveHistory,
  savePrograms,
} from "@/lib/storage";
import {
  buildBackup,
  backupToJson,
  historyToCsv,
  mergeBackup,
  parseBackupJson,
  parseHistoryCsv,
  type BackupPayload,
} from "@/lib/backup";
import {
  notifyLocalStorageChanged,
  useLocalStorageRawValue,
} from "@/lib/useLocalStorageRawValue";


function downloadFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function heatmapCellClass(value: number, maxValue: number): string {
  if (value <= 0 || maxValue <= 0) {
    return "bg-zinc-100 text-zinc-400 dark:bg-zinc-900 dark:text-zinc-600";
  }
  const ratio = value / maxValue;
  if (ratio <= 0.33) return "bg-emerald-100 text-emerald-950 dark:bg-emerald-900 dark:text-emerald-50";
  if (ratio <= 0.66) return "bg-emerald-300 text-emerald-950 dark:bg-emerald-700 dark:text-emerald-50";
  if (ratio <= 0.9) return "bg-emerald-500 text-white dark:bg-emerald-600 dark:text-white";
  return "bg-emerald-700 text-white dark:bg-emerald-500 dark:text-white";
}

export default function MatrixScreen() {
  const historyRaw = useLocalStorageRawValue(HISTORY_STORAGE_KEY);
  const history = useMemo(() => parseHistory(historyRaw), [historyRaw]);
  const settingsRaw = useLocalStorageRawValue(SETTINGS_STORAGE_KEY);
  const settings = useMemo(() => parseSettings(settingsRaw), [settingsRaw]);

  // Профиль не выбирается здесь: используется значение по умолчанию из настроек
  // (обычно «Линейная») — без лишних фильтров на экране.
  const activeCurve = settings.curve;
  const recordsForProfile = useMemo(
    () => history.filter((record) => record.curve === activeCurve),
    [history, activeCurve],
  );
  const [importResult, setImportResult] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const matrix = useMemo(
    () =>
      buildProgressMatrix(recordsForProfile, {
        muscleDetailPreset: settings.muscleDetailPreset,
        curve: activeCurve,
      }),
    [recordsForProfile, settings.muscleDetailPreset, activeCurve],
  );

  const progress = useMemo(
    () =>
      buildExerciseProgress(recordsForProfile, {
        muscleDetailPreset: settings.muscleDetailPreset,
      }),
    [recordsForProfile, settings.muscleDetailPreset],
  );

  const hasHistory = history.length > 0;
  const muscleLabel = (muscle: string) =>
    MUSCLE_GROUP_LABELS_RU[muscle as keyof typeof MUSCLE_GROUP_LABELS_RU] ?? muscle;

  function currentPayload(): BackupPayload | null {
    const storage = getDefaultStorage();
    if (!storage) return null;
    return {
      history: loadHistory(storage),
      programs: loadPrograms(storage),
      customExercises: loadCustomExercises(storage),
    };
  }

  function handleClearHistory() {
    if (!window.confirm("Удалить всю историю тренировок? Матрица прогресса обнулится.")) {
      return;
    }
    const storage = getDefaultStorage();
    if (!storage) return;
    // Очищается только история; программы, упражнения и настройки не затрагиваются.
    clearHistory(storage);
    notifyLocalStorageChanged();
    setImportError(null);
    setImportResult(
      "История тренировок очищена. Программы, упражнения и настройки сохранены.",
    );
  }

  function handleExportJson() {
    const payload = currentPayload();
    if (!payload) return;
    const stamp = new Date().toISOString().slice(0, 10);
    downloadFile(
      `ereps-backup-${stamp}.json`,
      backupToJson(buildBackup(payload, new Date().toISOString())),
      "application/json",
    );
  }

  function handleExportCsv() {
    const payload = currentPayload();
    if (!payload) return;
    const stamp = new Date().toISOString().slice(0, 10);
    downloadFile(`ereps-history-${stamp}.csv`, historyToCsv(payload.history), "text/csv;charset=utf-8");
  }

  async function handleImportFile(file: File) {
    setImportResult(null);
    setImportError(null);
    const storage = getDefaultStorage();
    if (!storage) {
      setImportError("localStorage недоступен в этом браузере.");
      return;
    }
    try {
      const text = await file.text();
      const trimmed = text.trim();
      const isJson = trimmed.startsWith("{") || trimmed.startsWith("[");
      const existing: BackupPayload = {
        history: loadHistory(storage),
        programs: loadPrograms(storage),
        customExercises: loadCustomExercises(storage),
      };

      let imported: BackupPayload;
      let skippedInvalid = 0;
      const notes: string[] = [];

      if (isJson) {
        const parsed = parseBackupJson(text);
        imported = parsed.backup;
        skippedInvalid = parsed.skipped;
        notes.push(...parsed.errors);
      } else {
        const parsedCsv = parseHistoryCsv(text);
        imported = {
          history: parsedCsv.records,
          programs: [],
          customExercises: [],
        };
        skippedInvalid = parsedCsv.skipped;
      }

      const { merged, stats } = mergeBackup(existing, imported);
      saveHistory(storage, merged.history);
      savePrograms(storage, merged.programs);
      saveCustomExercises(storage, merged.customExercises);
      notifyLocalStorageChanged();

      const parts = [
        `Истории добавлено: ${stats.historyAdded}` +
          (stats.historySkippedExisting > 0
            ? ` (пропущено уже существующих: ${stats.historySkippedExisting})`
            : ""),
        `Программ: добавлено ${stats.programsAdded}, обновлено ${stats.programsUpdated}`,
        `Упражнений: добавлено ${stats.customAdded}, обновлено ${stats.customUpdated}`,
      ];
      if (skippedInvalid > 0) {
        parts.push(`Некорректных записей пропущено: ${skippedInvalid}`);
      }
      setImportResult(`Импорт завершён. ${parts.join(". ")}.`);
      for (const note of notes) {
        setImportResult((prev) => (prev ? `${prev} ${note}` : note));
      }
    } catch (error) {
      setImportError(
        error instanceof Error ? error.message : "Не удалось импортировать файл.",
      );
    }
  }

  return (
    <section className="space-y-6 py-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Матрица прогресса</h1>
        <p className="max-w-2xl text-sm leading-6 text-zinc-600 dark:text-zinc-400 sm:text-base">
          Теплокарта eReps по неделям и мышечным группам из истории тренировок
          (localStorage). Тёмные оттенки — больше вклада за неделю.
        </p>
      </div>

      {!hasHistory ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-6 dark:border-zinc-700 dark:bg-zinc-900">
          <p className="font-medium">Пока нет данных</p>
          <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-300">
            Завершите и сохраните первую серию на экране «Тренировка» — здесь появится
            теплокарта по неделям, а динамика сравнит последние две записи каждого
            упражнения.
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 flex-1 text-sm leading-6 text-zinc-500 dark:text-zinc-400">
            Показаны записи с профилем «
            {activeCurve === "linear" ? "Линейная" : "Гиперболическая"}» — по умолчанию
            используется линейный. Детализация мышц:{" "}
            {settings.muscleDetailPreset === "main"
              ? "только основные (фактор 1.0)"
              : "все группы"}{" "}
            (меняется в «Настройках»); записей в истории: {history.length}.
          </p>
          <button
            type="button"
            onClick={handleClearHistory}
            className="min-h-11 shrink-0 rounded-xl border border-red-300 bg-white px-4 text-sm font-medium text-red-700 transition hover:bg-red-50 dark:border-red-900 dark:bg-zinc-900 dark:text-red-300 dark:hover:bg-red-950/50"
          >
            Очистить историю
          </button>
          </div>

          {recordsForProfile.length === 0 ? (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm leading-6 text-amber-900 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-100">
              Нет сохранённых серий с этим профилем расчёта. Новые тренировки
              сохраняются с профилем из настроек (по умолчанию — «Линейная»).
            </div>
          ) : null}

          {recordsForProfile.length > 0 ? (
          <div className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
            <table className="w-full border-collapse text-sm">
              <caption className="sr-only">
                Суммарный вклад eReps по неделям и мышечным группам
              </caption>
              <thead>
                <tr>
                  <th
                    scope="col"
                    className="border-b border-zinc-200 px-3 py-2 text-left font-medium dark:border-zinc-800"
                  >
                    Неделя
                  </th>
                  {matrix.muscles.map((muscle) => (
                    <th
                      key={muscle}
                      scope="col"
                      className="border-b border-zinc-200 px-3 py-2 text-center font-medium whitespace-nowrap dark:border-zinc-800"
                    >
                      {muscleLabel(muscle)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {matrix.weeks.map((week) => (
                  <tr key={week.key}>
                    <th
                      scope="row"
                      className="border-b border-zinc-100 px-3 py-2 text-left font-medium whitespace-nowrap dark:border-zinc-800/60"
                    >
                      с {week.label}
                    </th>
                    {matrix.muscles.map((muscle) => {
                      const value = matrix.values[`${week.key}|${muscle}`] ?? 0;
                      return (
                        <td
                          key={muscle}
                          className={`border-b border-zinc-100 px-3 py-2 text-center tabular-nums dark:border-zinc-800/60 ${heatmapCellClass(value, matrix.maxValue)}`}
                        >
                          {value > 0 ? value : "—"}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          ) : null}
          <p className="-mt-3 text-sm text-zinc-500 dark:text-zinc-400">
            Значения в ячейках — суммарный eReps по мышцам за неделю. Пустые ячейки («—»)
            означают отсутствие вклада.
          </p>

          <div>
            <h2 className="text-lg font-semibold">Динамика по упражнениям</h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">
              Последняя запись сравнивается с предыдущей только при совпадении упражнения
              и профиля кривой. Зелёный — рост, коричневый — спад, нейтральный — без
              изменений; стрелка и число дублируют цвет для доступности.
            </p>
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              {progress.map((item) => (
                <article
                  key={`${item.exerciseId}|${item.curve}`}
                  className="flex h-full flex-col rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <h3 className="font-semibold">
                    {item.exerciseName}{" "}
                    <span className="ml-1 rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                      {item.curve === "linear" ? "Линейная" : "Гиперболическая"}
                    </span>
                  </h3>
                  {item.currentIntensityLabel || item.previousIntensityLabel ? (
                    <p className="mt-1 text-sm tabular-nums text-zinc-600 dark:text-zinc-300">
                      {item.previousIntensityLabel && item.currentIntensityLabel ? (
                        <>
                          Интенсивность: {item.previousIntensityLabel} →{" "}
                          {item.currentIntensityLabel}
                          {item.intensityChanged ? (
                            <span className="ml-1 font-medium text-emerald-700 dark:text-emerald-300">
                              изменилась
                            </span>
                          ) : null}
                        </>
                      ) : (
                        <>Интенсивность: {item.currentIntensityLabel ?? item.previousIntensityLabel}</>
                      )}
                    </p>
                  ) : null}
                  {!item.comparable ? (
                    <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
                      Для сравнения нужны минимум две записи с этим упражнением и профилем
                      {EXERCISE_PRESETS.some((preset) => preset.id === item.exerciseId)
                        ? ""
                        : " (своё упражнение)"}
                      .
                    </p>
                  ) : (
                    <ul className="mt-3 space-y-2">
                      {item.deltas.map((delta) => (
                        <li
                          key={delta.muscle}
                          className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-sm tabular-nums ${
                            delta.trend === "up"
                              ? "bg-emerald-100 text-emerald-950 dark:bg-emerald-900 dark:text-emerald-50"
                              : delta.trend === "down"
                                ? "bg-amber-800 text-white dark:bg-amber-700 dark:text-white"
                                : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                          }`}
                        >
                          <span className="font-medium">{muscleLabel(delta.muscle)}</span>
                          <span>
                            {delta.previous} → {delta.current}{" "}
                            <span className="font-semibold">
                              {delta.trend === "up"
                                ? `▲ +${delta.delta}`
                                : delta.trend === "down"
                                  ? `▼ ${delta.delta}`
                                  : `→ ${delta.delta}`}
                            </span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </article>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Экспорт / импорт */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="text-lg font-semibold">Экспорт и импорт данных</h2>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">
          JSON содержит историю, программы и свои упражнения. CSV — историю тренировок
          плоской таблицей (при импорте из CSV флаг «читинг» не восстанавливается).
          Импорт сливается с текущими данными: битые записи пропускаются и не ломают
          хранилище.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExportJson}
            className="min-h-12 rounded-xl px-5 text-base font-medium border border-zinc-300 bg-white text-zinc-800 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
          >
            Экспорт JSON
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!hasHistory}
            className="min-h-12 rounded-xl bg-zinc-200 px-5 text-base font-semibold text-zinc-800 transition hover:bg-zinc-300 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
          >
            Экспорт CSV (история)
          </button>
          <label className="inline-flex min-h-12 cursor-pointer items-center rounded-xl bg-emerald-600 px-5 text-base font-semibold text-white transition hover:bg-emerald-500">
            Импорт JSON/CSV
            <input
              type="file"
              accept=".json,.csv,application/json,text/csv"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void handleImportFile(file);
              }}
            />
          </label>
        </div>
        {importResult ? (
          <p className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm leading-6 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-100">
            {importResult}
          </p>
        ) : null}
        {importError ? (
          <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm leading-6 text-red-800 dark:bg-red-950/60 dark:text-red-200">
            {importError}
          </p>
        ) : null}
      </div>
    </section>
  );
}
