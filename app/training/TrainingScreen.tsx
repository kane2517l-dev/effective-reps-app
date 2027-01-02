"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  BASE_EFFECTIVE_REPS_CAP,
  DEFAULT_CADENCE_SEC,
  DEFAULT_TIME_CAP_MINUTES,
  calculateEReps,
  collectWarnings,
  formatSetSeries,
  suggestNextStep,
  type MuscleGroup,
  type ProgressionAction,
  type SetSeries,
} from "@/lib/ereps";
import { EXERCISE_PRESETS } from "@/lib/presets";
import {
  CUSTOM_EXERCISES_STORAGE_KEY,
  HISTORY_STORAGE_KEY,
  SETTINGS_STORAGE_KEY,
  appendHistory,
  clearHistory,
  getDefaultStorage,
  parseCustomExercises,
  parseHistory,
  parseSettings,
  saveSettings,
  type RecordedSet,
  type TrainingSettings,
  type WorkoutHistoryRecord,
} from "@/lib/storage";

const TARGET_REPS = BASE_EFFECTIVE_REPS_CAP;
const MIN_CADENCE_INPUT_SEC = 5;
const MAX_CADENCE_INPUT_SEC = 600;
const TIME_CAP_MINUTES = DEFAULT_TIME_CAP_MINUTES;

const MUSCLE_NAMES_RU: Record<MuscleGroup, string> = {
  chest: "грудь",
  back: "спина",
  shoulders: "плечи",
  biceps: "бицепс",
  triceps: "трицепс",
  forearms: "предплечья",
  traps: "трапеции",
  core: "кор",
  quads: "квадрицепс",
  hamstrings: "задняя поверхность бедра",
  glutes: "ягодицы",
  calves: "голени",
};

const ACTION_LABELS_RU: Record<ProgressionAction, string> = {
  "add-set": "Добавить подход",
  "reduce-cadence": "Снизить интервал",
  "increase-reps": "Поднять повторения",
  "increase-difficulty": "Усложнить упражнение",
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function formatClock(totalSec: number): string {
  const minutes = Math.floor(totalSec / 60);
  const seconds = totalSec % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function SoundIcon({ enabled }: { enabled: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5"
    >
      <path
        d="M11 5 6 9H2v6h4l5 4V5z"
        fill="currentColor"
        stroke="none"
      />
      {enabled ? (
        <>
          <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
          <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
        </>
      ) : (
        <>
          <line x1="23" y1="9" x2="17" y2="15" />
          <line x1="17" y1="9" x2="23" y2="15" />
        </>
      )}
    </svg>
  );
}

function VoiceIcon({ enabled }: { enabled: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5"
    >
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
      {enabled ? null : <line x1="3" y1="3" x2="21" y2="21" />}
    </svg>
  );
}

function createRecordId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

const STORAGE_CHANGED_EVENT = "ereps-storage-changed";

function subscribeToStorage(onStoreChange: () => void): () => void {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(STORAGE_CHANGED_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(STORAGE_CHANGED_EVENT, onStoreChange);
  };
}

function notifyStorageChanged() {
  window.dispatchEvent(new Event(STORAGE_CHANGED_EVENT));
}

function getSettingsRaw(): string | null {
  try {
    return window.localStorage.getItem(SETTINGS_STORAGE_KEY);
  } catch {
    return null;
  }
}

function getHistoryRaw(): string | null {
  try {
    return window.localStorage.getItem(HISTORY_STORAGE_KEY);
  } catch {
    return null;
  }
}

function getServerRaw(): string | null {
  return null;
}

function getCustomExercisesRaw(): string | null {
  try {
    return window.localStorage.getItem(CUSTOM_EXERCISES_STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Целое число из query-параметра с границами, иначе fallback. */
function parseBoundedIntParam(
  value: string | undefined,
  min: number,
  max: number,
  fallback: number,
): number {
  if (value === undefined) return fallback;
  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

export interface TrainingScreenProps {
  initialExerciseId?: string;
  initialCadenceSec?: string;
  initialTargetReps?: string;
  initialTimeCapMinutes?: string;
  /** Очередь блоков программы из конструктора: "id.cadence.target.tail.timeCap,..." */
  initialBlocks?: string;
  initialBlockIndex?: string;
  initialIntensityLabel?: string;
}

interface ProgramBlockRef {
  exerciseId: string;
  cadenceSec: number;
  targetReps: number;
  tailReps: number;
  timeCapMinutes: number;
  intensityLabel?: string;
}

function decodeParamPart(raw: string | undefined): string {
  if (!raw) return "";
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function parseProgramBlocksParam(value: string | undefined): ProgramBlockRef[] {
  if (!value) return [];
  const blocks: ProgramBlockRef[] = [];
  for (const part of value.split(",")) {
    const [rawId, cadenceRaw, targetRaw, tailRaw, timeCapRaw, rawIntensity] =
      part.split("|");
    const exerciseId = decodeParamPart(rawId);
    if (!exerciseId) continue;
    const intensityLabel = decodeParamPart(rawIntensity).trim();
    blocks.push({
      exerciseId,
      cadenceSec: parseBoundedIntParam(cadenceRaw, 5, 600, DEFAULT_CADENCE_SEC),
      targetReps: parseBoundedIntParam(targetRaw, 1, 20, TARGET_REPS),
      tailReps: parseBoundedIntParam(tailRaw, 0, 20, 0),
      timeCapMinutes: parseBoundedIntParam(timeCapRaw, 1, 240, TIME_CAP_MINUTES),
      intensityLabel: intensityLabel || undefined,
    });
  }
  return blocks;
}

export default function TrainingScreen({
  initialExerciseId,
  initialCadenceSec,
  initialTargetReps,
  initialTimeCapMinutes,
  initialBlocks,
  initialBlockIndex,
  initialIntensityLabel,
}: TrainingScreenProps = {}) {
  const [exerciseSelection, setExerciseSelection] = useState<string | null>(null);
  const [cadenceSec, setCadenceSec] = useState(() =>
    parseBoundedIntParam(initialCadenceSec, 5, 600, DEFAULT_CADENCE_SEC),
  );
  const [targetReps, setTargetReps] = useState(() =>
    parseBoundedIntParam(initialTargetReps, 1, 20, TARGET_REPS),
  );
  const programQueue = parseProgramBlocksParam(initialBlocks);
  const [blockIndex, setBlockIndex] = useState(() =>
    parseBoundedIntParam(
      initialBlockIndex,
      0,
      Math.max(0, programQueue.length - 1),
      0,
    ),
  );
  const [intensityLabel, setIntensityLabel] = useState(
    () =>
      initialIntensityLabel ??
      programQueue[blockIndex]?.intensityLabel ??
      "",
  );
  const [sets, setSets] = useState<RecordedSet[]>([]);
  const [showTailPicker, setShowTailPicker] = useState(false);
  const [showShortPicker, setShowShortPicker] = useState(false);
  const [finished, setFinished] = useState(false);
  const [finishedElapsedMinutes, setFinishedElapsedMinutes] = useState(0);
  const [sessionStartedAt, setSessionStartedAt] = useState<number | null>(null);
  const [intervalStartedAt, setIntervalStartedAt] = useState<number | null>(null);
  const [pausedRemainingSec, setPausedRemainingSec] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const settingsRaw = useSyncExternalStore(
    subscribeToStorage,
    getSettingsRaw,
    getServerRaw,
  );
  const historyRaw = useSyncExternalStore(subscribeToStorage, getHistoryRaw, getServerRaw);
  const settings = useMemo(() => parseSettings(settingsRaw), [settingsRaw]);
  const { allowFivesForLegs, soundEnabled, speechEnabled, curve } = settings;
  // Лимит времени: query-параметр из конструктора важнее настройки по умолчанию.
  const timeCapMinutes =
    programQueue[blockIndex]?.timeCapMinutes ??
    (initialTimeCapMinutes !== undefined
      ? parseBoundedIntParam(initialTimeCapMinutes, 1, 240, TIME_CAP_MINUTES)
      : settings.timeCapMinutes);
  const history = useMemo(() => parseHistory(historyRaw), [historyRaw]);
  const customExercisesRaw = useSyncExternalStore(
    subscribeToStorage,
    getCustomExercisesRaw,
    getServerRaw,
  );
  const customExercises = useMemo(
    () => parseCustomExercises(customExercisesRaw),
    [customExercisesRaw],
  );
  const allExercises = useMemo(
    () => [...EXERCISE_PRESETS, ...customExercises],
    [customExercises],
  );
  const [savedRecord, setSavedRecord] = useState<WorkoutHistoryRecord | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const audioContextRef = useRef<AudioContext | null>(null);
  const announcedSecondRef = useRef<number | null>(null);
  const preAnnouncedRef = useRef(false);
  const startAnnouncedRef = useRef(false);

  const exerciseId =
    exerciseSelection !== null &&
    allExercises.some((item) => item.id === exerciseSelection)
      ? exerciseSelection
      : initialExerciseId !== undefined &&
          allExercises.some((item) => item.id === initialExerciseId)
        ? initialExerciseId
        : EXERCISE_PRESETS[1].id;
  const exercise =
    allExercises.find((item) => item.id === exerciseId) ?? EXERCISE_PRESETS[0];
  const nextBlockRef = programQueue[blockIndex + 1];
  const nextBlockExercise = nextBlockRef
    ? allExercises.find((item) => item.id === nextBlockRef.exerciseId)
    : undefined;
  const fullSets = sets.filter((set) => set.kind === "full").length;
  const tailReps = sets.find((set) => set.kind === "tail")?.reps ?? 0;
  const lastSet = sets[sets.length - 1];

  const shortSet = sets.find((set) => set.kind === "short");
  const draftSeries: SetSeries = shortSet
    ? { completedSets: 1, targetReps: shortSet.reps, tailReps: 0, cadenceSec }
    : {
        completedSets: fullSets,
        targetReps,
        tailReps,
        cadenceSec,
      };

  const result = useMemo(
    () =>
      fullSets >= 1 || shortSet
        ? calculateEReps(draftSeries, {
            curve,
            exercise,
            settings: { allowFivesForLegs },
          })
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- draftSeries собирается из примитивов ниже
    [fullSets, shortSet, tailReps, targetReps, cadenceSec, curve, exercise, allowFivesForLegs],
  );

  const previewWarnings = useMemo(
    () =>
      result?.warnings ??
      collectWarnings(draftSeries, exercise, { allowFivesForLegs }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- draftSeries собирается из примитивов ниже
    [result, exercise, allowFivesForLegs, fullSets, shortSet, tailReps, targetReps, cadenceSec],
  );

  const suggestion =
    finished && (fullSets >= 1 || shortSet)
      ? suggestNextStep({
          series: draftSeries,
          elapsedMinutes: finishedElapsedMinutes,
          timeCapMinutes,
          exercise,
        })
      : null;

  const remainingSec = useMemo(() => {
    if (intervalStartedAt === null) {
      return pausedRemainingSec === null
        ? cadenceSec
        : clamp(pausedRemainingSec, 0, cadenceSec);
    }
    const elapsedSec = Math.floor((now - intervalStartedAt) / 1000);
    return clamp(cadenceSec - elapsedSec, 0, cadenceSec);
  }, [intervalStartedAt, now, cadenceSec, pausedRemainingSec]);

  const timerRunning = intervalStartedAt !== null;
  const timerPaused = intervalStartedAt === null && pausedRemainingSec !== null;
  const timerFinished = timerRunning && remainingSec === 0;
  const progressPercent =
    cadenceSec > 0 ? Math.round((remainingSec / cadenceSec) * 100) : 0;
  const isPreSignal = timerRunning && remainingSec <= 5 && remainingSec > 0;

  function updateSettings(patch: Partial<TrainingSettings>) {
    const storage = getDefaultStorage();
    if (!storage) return;
    saveSettings(storage, { ...settings, ...patch });
    notifyStorageChanged();
  }

  // Тик таймера: отсчёт идёт от intervalStartedAt (старт подхода / последнее засчитывание).
  useEffect(() => {
    if (intervalStartedAt === null) return;
    const timer = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(timer);
  }, [intervalStartedAt]);

  function ensureAudioContext(): AudioContext | null {
    try {
      if (!audioContextRef.current) {
        const AudioContextCtor =
          window.AudioContext ??
          (window as Window & { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioContextCtor) return null;
        audioContextRef.current = new AudioContextCtor();
      }
      if (audioContextRef.current.state === "suspended") {
        void audioContextRef.current.resume();
      }
      return audioContextRef.current;
    } catch {
      return null;
    }
  }

  function beep(frequencyHz: number, durationSec: number) {
    const context = ensureAudioContext();
    if (!context) return;
    try {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequencyHz;
      gain.gain.setValueAtTime(0.0001, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.25, context.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        context.currentTime + durationSec,
      );
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + durationSec + 0.05);
    } catch {
      // Звук — опциональная подсказка: отказ браузера не должен ломать тренировку.
    }
  }

  function speak(text: string) {
    try {
      if (!("speechSynthesis" in window)) return;
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "ru-RU";
      utterance.rate = 1;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Web Speech API опционален и может быть недоступен.
    }
  }

  // Beep за 3/2/1 сек до старта и на самом старте подхода.
  useEffect(() => {
    if (intervalStartedAt === null) return;
    if (remainingSec === 5 && !preAnnouncedRef.current) {
      preAnnouncedRef.current = true;
      if (soundEnabled) beep(720, 0.08);
      if (speechEnabled) speak("Приготовьтесь");
    }
    if (remainingSec >= 1 && remainingSec <= 3 && announcedSecondRef.current !== remainingSec) {
      announcedSecondRef.current = remainingSec;
      if (soundEnabled) beep(660, 0.12);
      if (speechEnabled) speak(String(remainingSec));
    }
    if (remainingSec === 0 && !startAnnouncedRef.current) {
      startAnnouncedRef.current = true;
      if (soundEnabled) beep(880, 0.35);
      if (speechEnabled) speak("Старт");
    }
    // beep/speak намеренно вне зависимостей: эффект срабатывает по remainingSec.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remainingSec, intervalStartedAt, soundEnabled, speechEnabled]);

  function resetAnnouncer() {
    announcedSecondRef.current = null;
    preAnnouncedRef.current = false;
    startAnnouncedRef.current = false;
  }

  function startInterval(at: number) {
    resetAnnouncer();
    setPausedRemainingSec(null);
    setNow(at);
    setIntervalStartedAt(at);
    setSessionStartedAt((prev) => prev ?? at);
  }

  function stopInterval() {
    resetAnnouncer();
    setPausedRemainingSec(null);
    setIntervalStartedAt(null);
  }

  function toggleTimer() {
    ensureAudioContext();
    if (timerRunning) {
      setPausedRemainingSec(clamp(remainingSec, 0, cadenceSec));
      resetAnnouncer();
      setIntervalStartedAt(null);
      return;
    }
    // eslint-disable-next-line react-hooks/purity -- обработчик события, не рендер
    const nowMs = Date.now();
    const resumeAt =
      nowMs -
      Math.max(0, cadenceSec - (pausedRemainingSec ?? cadenceSec)) * 1000;
    resetAnnouncer();
    setNow(resumeAt);
    setIntervalStartedAt(resumeAt);
    setPausedRemainingSec(null);
    setSessionStartedAt((prev) => prev ?? nowMs);
  }

  function adjustCadence(nextCadenceSec: number) {
    const clampedCadence = clamp(
      nextCadenceSec,
      MIN_CADENCE_INPUT_SEC,
      MAX_CADENCE_INPUT_SEC,
    );
    setCadenceSec(clampedCadence);
    setPausedRemainingSec((prev) =>
      prev === null ? null : clamp(prev, 0, clampedCadence),
    );
    resetAnnouncer();
  }

  function recordFullSet() {
    ensureAudioContext();
    // eslint-disable-next-line react-hooks/purity -- обработчик события, не рендер
    const at = Date.now();
    setSavedRecord(null);
    setSaveError(null);
    setSets((prev) => [
      ...prev,
      { reps: targetReps, kind: "full", cheating: false, at: new Date(at).toISOString() },
    ]);
    setFinished(false);
    setFinishedElapsedMinutes(0);
    startInterval(at);
  }

  function finishSeries(extraSet?: RecordedSet) {
    // eslint-disable-next-line react-hooks/purity -- обработчик события, не рендер
    const at = Date.now();
    if (extraSet) {
      setSets((prev) => [...prev, extraSet]);
    }
    setShowTailPicker(false);
    setFinished(true);
    setFinishedElapsedMinutes(
      sessionStartedAt === null ? 0 : Math.max(0, (at - sessionStartedAt) / 60000),
    );
    stopInterval();
    ensureAudioContext();
    if (soundEnabled) beep(520, 0.15);
  }

  function recordTailSet(reps: number) {
    if (fullSets < 1) return;
    ensureAudioContext();
    finishSeries({
      reps,
      kind: "tail",
      cheating: false,
      at: new Date().toISOString(),
    });
    if (speechEnabled) speak("Серия завершена");
  }

  function finishWithoutTail() {
    if (fullSets < 1) return;
    ensureAudioContext();
    finishSeries();
  }

  function toggleCheatingForLastSet() {
    if (!lastSet) return;
    setSets((prev) =>
      prev.map((set, index) =>
        index === prev.length - 1 ? { ...set, cheating: !set.cheating } : set,
      ),
    );
  }

  function undoLastSet() {
    if (sets.length === 0) return;
    const nextSets = sets.slice(0, -1);
    setSets(nextSets);
    setFinished(false);
    setFinishedElapsedMinutes(0);
    setShowTailPicker(false);
    setSaveError(null);
    stopInterval();
    if (nextSets.length === 0) {
      setSessionStartedAt(null);
    }
  }

  function goToNextBlock() {
    const next = programQueue[blockIndex + 1];
    if (!next) return;
    ensureAudioContext();
    setBlockIndex(blockIndex + 1);
    setExerciseSelection(next.exerciseId);
    setTargetReps(next.targetReps);
    setCadenceSec(next.cadenceSec);
    setPausedRemainingSec((prev) =>
      prev === null ? null : clamp(prev, 0, next.cadenceSec),
    );
    setIntensityLabel(next.intensityLabel ?? "");
    setSets([]);
    setFinished(false);
    setFinishedElapsedMinutes(0);
    setShowTailPicker(false);
    setSavedRecord(null);
    setSaveError(null);
    resetAnnouncer();
    // Таймер (intervalStartedAt) и старт сессии не трогаем: отсчёт продолжается
    // с новым интервалом, настройки звука/голоса сохраняются как есть.
  }

  function toggleShortAmplitudeForLastSet() {
    if (!lastSet) return;
    setSets((prev) =>
      prev.map((set, index) =>
        index === prev.length - 1
          ? { ...set, shortAmplitude: !set.shortAmplitude }
          : set,
      ),
    );
  }

  function recordShortSet(reps: number) {
    if (sets.length > 0 || finished) return;
    ensureAudioContext();
    // eslint-disable-next-line react-hooks/purity -- обработчик события, не рендер
    const at = Date.now();
    const short: RecordedSet = {
      reps,
      kind: "short",
      cheating: false,
      at: new Date(at).toISOString(),
    };
    setSavedRecord(null);
    setSaveError(null);
    setSets([short]);
    setShowShortPicker(false);
    setShowTailPicker(false);
    setFinished(true);
    setFinishedElapsedMinutes(
      sessionStartedAt === null ? 0 : Math.max(0, (at - sessionStartedAt) / 60000),
    );
    if (sessionStartedAt === null) {
      setSessionStartedAt(at);
    }
    stopInterval();
    ensureAudioContext();
    if (soundEnabled) beep(520, 0.15);
    if (speechEnabled) speak("Серия завершена");
  }

  function saveSeries() {
    if (!result || !finished) return;
    const storage = getDefaultStorage();
    if (!storage) {
      setSaveError("localStorage недоступен в этом браузере — серия не сохранена.");
      return;
    }
    try {
      const record: WorkoutHistoryRecord = {
        id: createRecordId(),
        savedAt: new Date().toISOString(),
        exerciseId: exercise.id,
        exerciseName: exercise.name,
        intensityLabel: intensityLabel || undefined,
        series: draftSeries,
        sets,
        curve,
        result: {
          baseEReps: result.baseEReps,
          seriesEReps: result.seriesEReps,
          muscleEReps: result.muscleEReps,
        },
        warnings: result.warnings,
        suggestion,
      };
      appendHistory(storage, record);
      notifyStorageChanged();
      setSavedRecord(record);
      setSaveError(null);
      setSets([]);
      setFinished(false);
      setFinishedElapsedMinutes(0);
      setShowTailPicker(false);
      setSessionStartedAt(null);
      stopInterval();
    } catch {
      setSaveError("Не удалось сохранить серию в localStorage (возможно, переполнено хранилище).");
    }
  }

  function clearStoredHistory() {
    const storage = getDefaultStorage();
    if (!storage) return;
    if (!window.confirm("Очистить всю историю тренировок в localStorage?")) return;
    clearHistory(storage);
    notifyStorageChanged();
    setSavedRecord(null);
  }

  const muscleEntries = result ? Object.entries(result.muscleEReps) : [];

  return (
    <section aria-label="Тренировка" className="space-y-4 py-4 sm:space-y-5 sm:py-6">

      {/* Таймер */}
      <div className="rounded-3xl border border-zinc-200 bg-white p-5 text-zinc-950 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 dark:text-white sm:p-6">
        <p className="flex flex-wrap items-baseline gap-x-1.5 text-sm leading-snug">
          <span className="font-semibold">{exercise.name}</span>
          <span className="text-zinc-500 tabular-nums dark:text-zinc-400">
            цель {targetReps} · {cadenceSec} сек
            {intensityLabel ? ` · ${intensityLabel}` : ""}
          </span>
        </p>

        <p className="mt-3 text-[11px] font-medium tracking-widest text-zinc-500 uppercase dark:text-zinc-400">
          До старта следующего подхода
          <Link
            href="/help#timer"
            aria-label="Что значит «от старта до старта»? Открыть справку"
            className="ml-2 inline-flex h-5 w-5 translate-y-[-1px] items-center justify-center rounded-full bg-zinc-100 align-middle text-[11px] font-semibold text-zinc-600 normal-case transition hover:bg-zinc-200 hover:text-zinc-900 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700 dark:hover:text-white"
          >
            ?
          </Link>
        </p>

        <div className="mt-1 flex items-start justify-between gap-3">
          <p
            className={`font-mono text-6xl font-semibold tabular-nums sm:text-7xl ${isPreSignal ? "text-amber-600 dark:text-amber-400" : "text-zinc-950 dark:text-white"}`}
            aria-live="off"
          >
            {formatClock(remainingSec)}
          </p>
          <div className="flex shrink-0 flex-col items-end gap-2">
            <span
              aria-label={`Подходов засчитано: ${fullSets}`}
              className="inline-flex min-h-9 items-center rounded-full bg-zinc-100 px-3 text-sm font-medium text-zinc-700 tabular-nums dark:bg-zinc-800 dark:text-zinc-200"
            >
              Подходов: {fullSets}
            </span>
            <div className="flex gap-1.5" role="group" aria-label="Звуковые подсказки">
              <button
                type="button"
                aria-pressed={soundEnabled}
                aria-label={
                  soundEnabled
                    ? "Звук включён — нажмите, чтобы выключить"
                    : "Звук выключен — нажмите, чтобы включить"
                }
                title={soundEnabled ? "Звук: вкл" : "Звук: выкл"}
                onClick={() => {
                  ensureAudioContext();
                  updateSettings({ soundEnabled: !soundEnabled });
                }}
                className={`inline-flex h-10 w-10 items-center justify-center rounded-full border transition ${
                  soundEnabled
                    ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : "border-zinc-200 bg-zinc-50 text-zinc-400 dark:border-zinc-800 dark:bg-zinc-800/60 dark:text-zinc-500"
                }`}
              >
                <SoundIcon enabled={soundEnabled} />
              </button>
              <button
                type="button"
                aria-pressed={speechEnabled}
                aria-label={
                  speechEnabled
                    ? "Голос включён — нажмите, чтобы выключить"
                    : "Голос выключен — нажмите, чтобы включить"
                }
                title={speechEnabled ? "Голос: вкл" : "Голос: выкл"}
                onClick={() => {
                  ensureAudioContext();
                  updateSettings({ speechEnabled: !speechEnabled });
                }}
                className={`inline-flex h-10 w-10 items-center justify-center rounded-full border transition ${
                  speechEnabled
                    ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : "border-zinc-200 bg-zinc-50 text-zinc-400 dark:border-zinc-800 dark:bg-zinc-800/60 dark:text-zinc-500"
                }`}
              >
                <VoiceIcon enabled={speechEnabled} />
              </button>
            </div>
          </div>
        </div>

        <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
          {timerFinished
            ? "Пора начинать подход"
            : timerRunning
              ? isPreSignal
                ? `Приготовьтесь — старт через ${remainingSec} сек`
                : `Интервал ${cadenceSec} сек · лимит ${timeCapMinutes} мин · идёт отсчёт`
              : timerPaused
                ? `Пауза · осталось ${formatClock(remainingSec)}`
                : `Интервал ${cadenceSec} сек · лимит ${timeCapMinutes} мин · таймер остановлен`}
        </p>

        <div className="mt-5 h-2 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
          <div
            className={`h-full rounded-full transition-[width] duration-200 ${isPreSignal ? "bg-amber-500" : "bg-emerald-500"}`}
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        <button
          type="button"
          onClick={toggleTimer}
          aria-label={
            timerRunning
              ? "Пауза таймера"
              : timerPaused
                ? "Продолжить таймер"
                : "Старт таймера"
          }
          className={`mt-5 min-h-14 w-full rounded-2xl text-lg font-semibold transition ${
            timerRunning
              ? "bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
              : "bg-emerald-600 text-white hover:bg-emerald-500"
          }`}
        >
          {timerRunning ? "Пауза" : "Старт"}
        </button>

        {showTailPicker && !finished ? (
          <div className="mt-4 rounded-2xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium text-zinc-800 dark:text-zinc-100">
                Сколько повторений в хвосте? Серия завершится.
              </p>
              <button
                type="button"
                onClick={() => setShowTailPicker(false)}
                className="min-h-9 shrink-0 rounded-full px-2.5 text-sm font-medium text-zinc-500 transition hover:bg-zinc-200 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              >
                Отмена
              </button>
            </div>
            <div className="mt-3 grid grid-cols-4 gap-2">
              {Array.from({ length: targetReps - 1 }, (_, i) => i + 1).map((reps) => (
                <button
                  key={reps}
                  type="button"
                  onClick={() => recordTailSet(reps)}
                  className="min-h-14 rounded-xl border border-zinc-200 bg-white text-lg font-semibold text-zinc-900 transition hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-800 dark:text-white dark:hover:bg-zinc-700"
                >
                  {reps}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={toggleCheatingForLastSet}
            disabled={!lastSet}
            aria-pressed={lastSet?.cheating ?? false}
            className={`inline-flex min-h-10 items-center rounded-full border px-3 text-sm font-medium transition disabled:cursor-not-allowed ${
              lastSet?.cheating
                ? "border-red-600 bg-red-600 text-white hover:bg-red-500"
                : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-800/60 dark:text-zinc-200 dark:hover:bg-zinc-800"
            }`}
          >
            Читинг
          </button>
          <button
            type="button"
            onClick={toggleShortAmplitudeForLastSet}
            disabled={!lastSet}
            aria-pressed={lastSet?.shortAmplitude ?? false}
            className={`inline-flex min-h-10 items-center rounded-full border px-3 text-sm font-medium transition disabled:cursor-not-allowed ${
              lastSet?.shortAmplitude
                ? "border-amber-600 bg-amber-600 text-white hover:bg-amber-500"
                : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-800/60 dark:text-zinc-200 dark:hover:bg-zinc-800"
            }`}
          >
            Короткая амплитуда
          </button>
          <button
            type="button"
            onClick={() => {
              setShowShortPicker((prev) => !prev);
              setShowTailPicker(false);
            }}
            disabled={finished || sets.length > 0}
            aria-expanded={showShortPicker}
            className="inline-flex min-h-10 items-center rounded-full border border-dashed border-zinc-300 px-3 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:cursor-not-allowed dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            Короткий минимум (1 подход)
          </button>
        </div>

        {showShortPicker && !finished && sets.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
            <p className="text-sm font-medium text-zinc-800 dark:text-zinc-100">
              Один подход почти до отказа: сколько повторений удалось?
            </p>
            <div className="mt-3 grid grid-cols-5 gap-2">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((reps) => (
                <button
                  key={reps}
                  type="button"
                  onClick={() => recordShortSet(reps)}
                  className="min-h-12 rounded-xl border border-zinc-200 bg-white text-base font-semibold text-zinc-900 transition hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-800 dark:text-white dark:hover:bg-zinc-700"
                >
                  {reps}
                </button>
              ))}
            </div>
            <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
              Для дней с низкой готовностью: зафиксируйте добивку без длинной серии.
            </p>
          </div>
        ) : null}
      </div>

      {/* Предупреждения (неблокирующие): видны сразу при настройке серии */}
      {previewWarnings.length > 0 ? (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-950/60">
          <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
            Предупреждения (не блокируют тренировку)
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-amber-800 dark:text-amber-300">
            {previewWarnings.map((warning) => (
              <li key={warning.code}>{warning.message}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* Карточка текущего подхода */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
        <details className="rounded-xl">
          <summary className="cursor-pointer text-sm font-medium text-zinc-500 dark:text-zinc-400">
            Настройки подхода
          </summary>
          <div className="mt-4 space-y-4">
        <label
          htmlFor="exercise-select"
          className="text-sm font-medium text-zinc-600 dark:text-zinc-300"
        >
          Упражнение
        </label>
        <select
          id="exercise-select"
          value={exerciseId}
          disabled={sets.length > 0}
          onChange={(event) => setExerciseSelection(event.target.value)}
          className="mt-2 min-h-12 w-full rounded-xl border border-zinc-300 bg-white px-3 text-base font-medium disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-950"
        >
          {allExercises.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
        {initialExerciseId ? (
          <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
            Параметры из конструктора: интервал {cadenceSec} сек · цель {targetReps}{" "}
            повторений · лимит времени {timeCapMinutes} мин.
          </p>
        ) : null}
        {sets.length > 0 ? (
          <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
            Упражнение зафиксировано до завершения серии (отмените или сохраните серию).
          </p>
        ) : null}

        {intensityLabel ? (
          <p className="mt-2">
            <span className="inline-flex rounded-full bg-emerald-50 px-3 py-1 text-sm font-medium text-emerald-800 tabular-nums dark:bg-emerald-950/60 dark:text-emerald-200">
              Интенсивность: {intensityLabel}
            </span>
          </p>
        ) : null}

        {nextBlockRef ? (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={goToNextBlock}
              disabled={sets.length > 0}
              className="min-h-11 rounded-xl border border-emerald-300 bg-emerald-50 px-4 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200 dark:hover:bg-emerald-900"
            >
              Следующий блок программы
            </button>
            <span className="text-sm text-zinc-500 dark:text-zinc-400">
              далее: {nextBlockExercise?.name ?? nextBlockRef.exerciseId}
              {sets.length > 0 ? " · сначала завершите и сохраните серию" : ""}
            </span>
          </div>
        ) : programQueue.length > 1 ? (
          <p className="mt-3 text-sm text-zinc-500 dark:text-zinc-400">
            Это последний блок программы.
          </p>
        ) : null}

        <div className="mt-4 flex flex-wrap items-end gap-3">
          <div>
            <label
              htmlFor="target-reps-input"
              className="block text-xs font-medium tracking-wide text-zinc-500 uppercase dark:text-zinc-400"
            >
              Цель подхода, повторений
            </label>
            <input
              id="target-reps-input"
              type="number"
              inputMode="numeric"
              min={1}
              max={20}
              value={targetReps}
              disabled={sets.length > 0}
              onChange={(event) => {
                const value = Number.parseInt(event.target.value, 10);
                if (!Number.isNaN(value)) {
                  setTargetReps(Math.min(20, Math.max(1, value)));
                }
              }}
              className="mt-1 min-h-11 w-24 rounded-xl border border-zinc-300 bg-white px-3 text-center text-base font-medium tabular-nums disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-950"
            />
          </div>
          <div className="flex gap-1" role="group" aria-label="Быстрый выбор цели подхода">
            {[5, 6, 8, 10].map((preset) => (
              <button
                key={preset}
                type="button"
                aria-pressed={targetReps === preset}
                disabled={sets.length > 0}
                onClick={() => setTargetReps(preset)}
                className={`min-h-11 rounded-xl px-3 text-sm font-medium tabular-nums transition disabled:cursor-not-allowed disabled:opacity-40 ${
                  targetReps === preset
                    ? "bg-emerald-600 text-white"
                    : "bg-zinc-200 text-zinc-700 hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            По умолчанию 5. Больше — когда «пятёрки» стали слишком лёгкими.
          </p>
        </div>

        {targetReps > 5 ? (
          <p className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm leading-6 text-amber-900 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-100">
            Цель больше 5 — это целевой объём и прогрессия: очки тренировки
            по-прежнему начисляются с потолком 5 повторений за подход (min(reps, 5)).
            Дальше расти будут вес или сложность упражнения.
          </p>
        ) : null}

        {sets.length > 0 ? (
          <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
            Цель зафиксирована до конца серии: сначала завершите серию или отмените последнее действие.
          </p>
        ) : null}

        <details className="mt-4 text-sm">
          <summary className="cursor-pointer font-medium text-zinc-500 dark:text-zinc-400">
            Ещё настройки подхода
          </summary>
          <label className="mt-3 flex cursor-pointer items-center gap-2 text-zinc-700 dark:text-zinc-200">
            <input
              id="allow-fives-for-legs"
              type="checkbox"
              checked={allowFivesForLegs}
              onChange={(event) =>
                updateSettings({ allowFivesForLegs: event.target.checked })
              }
              className="h-5 w-5 accent-emerald-600"
            />
            Разрешить «пятёрки» для ног
          </label>
          <p className="mt-1 pl-7 leading-6 text-zinc-500 dark:text-zinc-400">
            По умолчанию выключено: для ног «пятёрки» обычно не подходят, и приложение
            мягко напомнит об альтернативе.{" "}
            <Link href="/help#glossary" className="font-medium underline">
              Подробнее
            </Link>
          </p>
        </details>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-zinc-600 dark:text-zinc-300">Интервал:</span>
          <button
            type="button"
            onClick={() => adjustCadence(cadenceSec - 15)}
            className="min-h-11 rounded-xl bg-zinc-200 px-4 text-sm font-medium transition hover:bg-zinc-300 dark:bg-zinc-800 dark:hover:bg-zinc-700"
          >
            −15 сек
          </button>
          <input
            type="number"
            inputMode="numeric"
            min={MIN_CADENCE_INPUT_SEC}
            max={MAX_CADENCE_INPUT_SEC}
            step={5}
            value={cadenceSec}
            onChange={(event) => {
              const value = Number.parseInt(event.target.value, 10);
              if (!Number.isNaN(value)) adjustCadence(value);
            }}
            aria-label="Интервал в секундах"
            className="min-h-11 w-24 rounded-xl border border-zinc-300 bg-white px-3 text-center text-base font-medium tabular-nums dark:border-zinc-700 dark:bg-zinc-950"
          />
          <span className="text-sm text-zinc-500 dark:text-zinc-400">сек</span>
          <button
            type="button"
            onClick={() => adjustCadence(cadenceSec + 15)}
            className="min-h-11 rounded-xl bg-zinc-200 px-4 text-sm font-medium transition hover:bg-zinc-300 dark:bg-zinc-800 dark:hover:bg-zinc-700"
          >
            +15 сек
          </button>
        </div>
          </div>
        </details>

        <div className="mt-5">
          <p className="text-sm font-medium text-zinc-600 dark:text-zinc-300">
            Подходов засчитано: {fullSets}
            {tailReps > 0 ? ` · хвост: ${tailReps}` : ""}
          </p>
          {sets.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-2">
              {sets.map((set, index) => (
                <span
                  key={`${set.at}-${index}`}
                  className="rounded-full bg-zinc-100 px-3 py-1 text-sm text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                >
                  {index + 1}.{" "}
                  {set.kind === "tail"
                    ? `хвост ${set.reps}`
                    : set.kind === "short"
                      ? `короткий минимум: ${set.reps} повторений`
                      : `${set.reps} повторений`}
                  {set.cheating ? " · читинг" : ""}
                  {set.shortAmplitude ? " · короткая амплитуда" : ""}
                </span>
              ))}
            </div>
          ) : (
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              Серия ещё не начата — нажмите «+{targetReps}» в нижнем баре после подхода.
            </p>
          )}
        </div>

        {!finished && fullSets >= 1 ? (
          <button
            type="button"
            onClick={finishWithoutTail}
            className="mt-3 min-h-12 w-full rounded-2xl border border-zinc-300 px-5 text-base font-medium transition hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            Завершить серию без хвоста
          </button>
        ) : null}

        {/* Разбор расчёта eReps */}
        <details className="mt-5 rounded-2xl border border-zinc-200 dark:border-zinc-800">
          <summary className="cursor-pointer px-4 py-3 text-base font-medium">
            Откуда берутся очки тренировки?
          </summary>
          <div className="space-y-3 border-t border-zinc-200 px-4 py-4 text-sm leading-6 dark:border-zinc-800">
            <p>
              <span className="font-medium">Серия:</span>{" "}
              {result ? formatSetSeries(draftSeries) : "— (засчитайте первый подход)"}
            </p>
            {sets.some((set) => set.shortAmplitude) ? (
              <p className="text-zinc-600 dark:text-zinc-300">
                Есть подходы с укороченной амплитудой — они отмечены в истории;
                очки считаются как обычно.
              </p>
            ) : null}
            <p className="text-zinc-600 dark:text-zinc-300">
              Очки складываются из полных подходов и хвоста: чем ближе повторения к
              отказу и чем короче отдых, тем больше очков. Итог распределяется по
              мышцам — так тренировки удобно сравнивать между собой. Подробнее —{" "}
              <Link href="/help#glossary" className="font-medium underline">
                в Справке
              </Link>
              .
            </p>
            {result ? (
              <>
                <p>
                  <span className="font-medium">Очки за последний подход (не больше 5):</span>{" "}
                  {result.baseEReps}
                </p>
                <p>
                  <span className="font-medium">Эффективных повторений за серию:</span>{" "}
                  {result.seriesEReps}
                </p>
                <div>
                  <p className="font-medium">Вклад по мышцам:</p>
                  {muscleEntries.length > 0 ? (
                    <ul className="mt-1 list-disc space-y-1 pl-5 text-zinc-700 dark:text-zinc-200">
                      {muscleEntries.map(([group, value]) => (
                        <li key={group}>
                          {MUSCLE_NAMES_RU[group as MuscleGroup]}: {value}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-zinc-500">Нет данных по мышцам.</p>
                  )}
                </div>
              </>
            ) : (
              <p className="text-zinc-500">
                Расчёт появится после первого засчитанного подхода.
              </p>
            )}
          </div>
        </details>
      </div>

      {/* Завершение серии */}
      {finished && result ? (
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-5 dark:border-emerald-900 dark:bg-emerald-950/50">
          <h2 className="text-lg font-semibold">Серия завершена: {formatSetSeries(draftSeries)}</h2>
          <p className="mt-1 text-sm text-zinc-700 dark:text-zinc-200">
            {exercise.name} · эффективных повторений за серию: {result.seriesEReps}
          </p>

          {result.warnings.length > 0 ? (
            <div className="mt-3">
              <p className="text-sm font-semibold text-amber-800 dark:text-amber-200">
                Предупреждения (не блокируют сохранение):
              </p>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-sm leading-6 text-amber-800 dark:text-amber-200">
                {result.warnings.map((warning) => (
                  <li key={warning.code}>{warning.message}</li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="mt-2 text-sm text-zinc-700 dark:text-zinc-200">Предупреждений нет.</p>
          )}

          {suggestion ? (
            <div className="mt-3 rounded-xl bg-white/70 p-3 dark:bg-zinc-950/50">
              <p className="text-sm font-semibold">
                Подсказка на следующую тренировку: {ACTION_LABELS_RU[suggestion.action]}
              </p>
              <p className="mt-1 text-sm leading-6 text-zinc-700 dark:text-zinc-200">
                {suggestion.reason}
              </p>
              <p className="mt-1 font-mono text-sm tabular-nums">
                {formatSetSeries(suggestion.nextSeries)}
              </p>
            </div>
          ) : null}

          {saveError ? (
            <p className="mt-3 text-sm font-medium text-red-700 dark:text-red-300">{saveError}</p>
          ) : null}

          <button
            type="button"
            onClick={saveSeries}
            className="mt-4 min-h-14 w-full rounded-2xl bg-emerald-600 px-5 text-lg font-semibold text-white transition hover:bg-emerald-500"
          >
            Сохранить серию в историю
          </button>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">
            До сохранения серию можно поправить кнопкой «Отменить» в нижнем баре.
          </p>
        </div>
      ) : null}

      {savedRecord ? (
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950/60">
          <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-100">
            Серия сохранена в localStorage: {formatSetSeries(savedRecord.series)}
          </p>
          {savedRecord.suggestion ? (
            <p className="mt-1 text-sm leading-6 text-emerald-800 dark:text-emerald-200">
              Подсказка на следующую тренировку ({ACTION_LABELS_RU[savedRecord.suggestion.action]}):{" "}
              {savedRecord.suggestion.reason}
            </p>
          ) : null}
          {savedRecord.warnings.length > 0 ? (
            <ul className="mt-1 list-disc space-y-1 pl-5 text-sm leading-6 text-emerald-800 dark:text-emerald-200">
              {savedRecord.warnings.map((warning) => (
                <li key={warning.code}>{warning.message}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {/* История (localStorage) */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold">История тренировок (localStorage)</h2>
          {history.length > 0 ? (
            <button
              type="button"
              onClick={clearStoredHistory}
              className="min-h-10 rounded-xl bg-zinc-200 px-3 text-sm font-medium hover:bg-zinc-300 dark:bg-zinc-800 dark:hover:bg-zinc-700"
            >
              Очистить
            </button>
          ) : null}
        </div>
        {history.length > 0 ? (
          <ul className="mt-3 divide-y divide-zinc-200 dark:divide-zinc-800">
            {history.slice(0, 5).map((record) => (
              <li key={record.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2 text-sm">
                <span className="font-medium">{record.exerciseName}</span>
                <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 font-mono text-xs whitespace-nowrap tabular-nums dark:bg-zinc-800">{formatSetSeries(record.series)}</span>
                <span className="text-zinc-500">
                  eReps {record.result.seriesEReps} ·{" "}
                  {new Date(record.savedAt).toLocaleString("ru-RU")}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
            Пока пусто — завершите и сохраните первую серию.
          </p>
        )}
      </div>

      <div aria-hidden="true" className="h-24" />

      {!showTailPicker && !showShortPicker ? (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200 bg-white/95 shadow-[0_-8px_30px_rgba(0,0,0,0.08)] backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95">
          <div
            role="group"
            aria-label="Запись подходов"
            className="mx-auto grid w-full max-w-5xl grid-cols-3 gap-2 px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-6"
          >
            <button
              type="button"
              onClick={recordFullSet}
              disabled={finished}
              className="min-h-14 rounded-2xl bg-emerald-600 px-2 text-base font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-500 dark:disabled:bg-zinc-800 dark:disabled:text-zinc-400"
            >
              +{targetReps}
            </button>
            <button
              type="button"
              onClick={() => setShowTailPicker(true)}
              disabled={finished || fullSets < 1 || targetReps < 2}
              className="min-h-14 rounded-2xl bg-amber-500 px-2 text-base font-semibold text-white transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-500 dark:disabled:bg-zinc-800 dark:disabled:text-zinc-400"
            >
              Хвост
            </button>
            <button
              type="button"
              onClick={undoLastSet}
              disabled={sets.length === 0}
              aria-label="Отменить последнее действие"
              className="min-h-14 rounded-2xl bg-zinc-900 px-2 text-base font-semibold text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-500 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200 dark:disabled:bg-zinc-800 dark:disabled:text-zinc-400"
            >
              <span aria-hidden="true" className="mr-1">
                ↶
              </span>
              Отменить
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
