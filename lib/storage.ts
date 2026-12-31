import type {
  Exercise,
  MuscleFactors,
  ProgressionSuggestion,
  SeriesCurve,
  SetSeries,
  Warning,
  WorkoutProgram,
} from './ereps';

export const HISTORY_STORAGE_KEY = 'ereps:workout-history:v1';
export const SETTINGS_STORAGE_KEY = 'ereps:settings:v1';
export const PROGRAMS_STORAGE_KEY = 'ereps:programs:v1';
export const CUSTOM_EXERCISES_STORAGE_KEY = 'ereps:custom-exercises:v1';

/** Минимальный интерфейс хранилища (совместим с localStorage). */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

/** Один засчитанный подход внутри серии. */
export interface RecordedSet {
  reps: number;
  /** 'short' — одиночный подход режима «Короткий минимум» (серия из одного подхода). */
  kind: 'full' | 'tail' | 'short';
  cheating: boolean;
  /**
   * Укороченная амплитуда: влияет только на текстовую пометку в истории и разборе,
   * базовая формула eReps не меняется.
   */
  shortAmplitude?: boolean;
  /** ISO-дата и время засчитывания. */
  at: string;
}

/** Сохранённая серия в истории тренировок (localStorage). */
export interface WorkoutHistoryRecord {
  id: string;
  savedAt: string;
  exerciseId: string;
  exerciseName: string;
  /** Интенсивность блока на момент тренировки («56 см», «16 кг»), если задана. */
  intensityLabel?: string;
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

export type ThemePreference = 'system' | 'light' | 'dark';

/** Пресет детализации мышц: все группы или только основные (фактор 1.0). */
export type MuscleDetailPreset = 'full' | 'main';

export interface TrainingSettings {
  allowFivesForLegs: boolean;
  soundEnabled: boolean;
  speechEnabled: boolean;
  curve: SeriesCurve;
  timeCapMinutes: number;
  theme: ThemePreference;
  muscleDetailPreset: MuscleDetailPreset;
}

export const DEFAULT_TRAINING_SETTINGS: TrainingSettings = {
  allowFivesForLegs: false,
  soundEnabled: true,
  speechEnabled: false,
  curve: 'linear',
  timeCapMinutes: 20,
  theme: 'system',
  muscleDetailPreset: 'full',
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

export function saveHistory(
  storage: KeyValueStorage,
  records: WorkoutHistoryRecord[],
): void {
  storage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(records));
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
      timeCapMinutes:
        typeof parsed.timeCapMinutes === 'number' &&
        Number.isFinite(parsed.timeCapMinutes)
          ? Math.min(240, Math.max(1, Math.round(parsed.timeCapMinutes)))
          : DEFAULT_TRAINING_SETTINGS.timeCapMinutes,
      theme:
        parsed.theme === 'light' || parsed.theme === 'dark'
          ? parsed.theme
          : 'system',
      muscleDetailPreset:
        parsed.muscleDetailPreset === 'main' ? 'main' : 'full',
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

function isProgram(value: unknown): value is WorkoutProgram {
  if (typeof value !== 'object' || value === null) return false;
  const program = value as Partial<WorkoutProgram>;
  return (
    typeof program.id === 'string' &&
    typeof program.name === 'string' &&
    Array.isArray(program.blocks)
  );
}

export function parsePrograms(raw: string | null): WorkoutProgram[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isProgram);
  } catch {
    return [];
  }
}

export function loadPrograms(storage: KeyValueStorage): WorkoutProgram[] {
  try {
    return parsePrograms(storage.getItem(PROGRAMS_STORAGE_KEY));
  } catch {
    return [];
  }
}

export function savePrograms(storage: KeyValueStorage, programs: WorkoutProgram[]): void {
  storage.setItem(PROGRAMS_STORAGE_KEY, JSON.stringify(programs));
}

function isExercise(value: unknown): value is Exercise {
  if (typeof value !== 'object' || value === null) return false;
  const exercise = value as Partial<Exercise>;
  return (
    typeof exercise.id === 'string' &&
    typeof exercise.name === 'string' &&
    typeof exercise.type === 'string' &&
    typeof exercise.muscleFactors === 'object' &&
    exercise.muscleFactors !== null
  );
}

export function parseCustomExercises(raw: string | null): Exercise[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isExercise);
  } catch {
    return [];
  }
}

export function loadCustomExercises(storage: KeyValueStorage): Exercise[] {
  try {
    return parseCustomExercises(storage.getItem(CUSTOM_EXERCISES_STORAGE_KEY));
  } catch {
    return [];
  }
}

export function saveCustomExercises(storage: KeyValueStorage, exercises: Exercise[]): void {
  storage.setItem(CUSTOM_EXERCISES_STORAGE_KEY, JSON.stringify(exercises));
}
