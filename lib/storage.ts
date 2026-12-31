import type {
  MuscleFactors,
  ProgressionSuggestion,
  SeriesCurve,
  SetSeries,
  Warning,
} from './ereps';

export const HISTORY_STORAGE_KEY = 'ereps:workout-history:v1';
export const SETTINGS_STORAGE_KEY = 'ereps:settings:v1';

/** Минимальный интерфейс хранилища (совместим с localStorage). */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

/** Один засчитанный подход внутри серии. */
export interface RecordedSet {
  reps: number;
  kind: 'full' | 'tail';
  cheating: boolean;
  /** ISO-дата и время засчитывания. */
  at: string;
}

/** Сохранённая серия в истории тренировок (localStorage). */
export interface WorkoutHistoryRecord {
  id: string;
  savedAt: string;
  exerciseId: string;
  exerciseName: string;
  series: SetSeries;
  sets: RecordedSet[];
  curve: SeriesCurve;
  result: {
    baseEReps: number;
    seriesEReps: number;
    muscleEReps: MuscleFactors;
  };
  warnings: Warning[];
  suggestion: ProgressionSuggestion | null;
}

export interface TrainingSettings {
  allowFivesForLegs: boolean;
  soundEnabled: boolean;
  speechEnabled: boolean;
  curve: SeriesCurve;
}

export const DEFAULT_TRAINING_SETTINGS: TrainingSettings = {
  allowFivesForLegs: false,
  soundEnabled: true,
  speechEnabled: false,
  curve: 'linear',
};

export function getDefaultStorage(): KeyValueStorage | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function isHistoryRecord(value: unknown): value is WorkoutHistoryRecord {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Partial<WorkoutHistoryRecord>;
  return (
    typeof record.id === 'string' &&
    typeof record.savedAt === 'string' &&
    typeof record.series === 'object' &&
    record.series !== null &&
    Array.isArray(record.sets)
  );
}

export function parseHistory(raw: string | null): WorkoutHistoryRecord[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isHistoryRecord);
  } catch {
    return [];
  }
}

export function loadHistory(storage: KeyValueStorage): WorkoutHistoryRecord[] {
  try {
    return parseHistory(storage.getItem(HISTORY_STORAGE_KEY));
  } catch {
    return [];
  }
}

/** Добавляет запись в начало истории и возвращает обновлённую историю. */
export function appendHistory(
  storage: KeyValueStorage,
  record: WorkoutHistoryRecord,
): WorkoutHistoryRecord[] {
  const next = [record, ...loadHistory(storage)];
  storage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
  return next;
}

export function clearHistory(storage: KeyValueStorage): void {
  if (typeof storage.removeItem === 'function') {
    storage.removeItem(HISTORY_STORAGE_KEY);
  } else {
    storage.setItem(HISTORY_STORAGE_KEY, '[]');
  }
}

export function parseSettings(raw: string | null): TrainingSettings {
  if (!raw) return { ...DEFAULT_TRAINING_SETTINGS };
  try {
    const parsed = JSON.parse(raw) as Partial<TrainingSettings>;
    return {
      allowFivesForLegs:
        typeof parsed.allowFivesForLegs === 'boolean'
          ? parsed.allowFivesForLegs
          : DEFAULT_TRAINING_SETTINGS.allowFivesForLegs,
      soundEnabled:
        typeof parsed.soundEnabled === 'boolean'
          ? parsed.soundEnabled
          : DEFAULT_TRAINING_SETTINGS.soundEnabled,
      speechEnabled:
        typeof parsed.speechEnabled === 'boolean'
          ? parsed.speechEnabled
          : DEFAULT_TRAINING_SETTINGS.speechEnabled,
      curve: parsed.curve === 'hyperbolic' ? 'hyperbolic' : 'linear',
    };
  } catch {
    return { ...DEFAULT_TRAINING_SETTINGS };
  }
}

export function loadSettings(storage: KeyValueStorage): TrainingSettings {
  try {
    return parseSettings(storage.getItem(SETTINGS_STORAGE_KEY));
  } catch {
    return { ...DEFAULT_TRAINING_SETTINGS };
  }
}

export function saveSettings(storage: KeyValueStorage, settings: TrainingSettings): void {
  storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
}
