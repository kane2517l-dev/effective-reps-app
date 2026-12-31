import type { MuscleGroup, SeriesCurve } from './ereps';
import type { MuscleDetailPreset, WorkoutHistoryRecord } from './storage';

/**
 * Агрегации истории для экрана «Матрица прогресса».
 * Используются готовые результаты расчётов из lib/ereps.ts (muscleEReps),
 * сохранённые в записях истории, — формулы здесь не повторяются.
 */

export const MUSCLE_ORDER: readonly MuscleGroup[] = [
  'chest',
  'back',
  'shoulders',
  'biceps',
  'triceps',
  'forearms',
  'traps',
  'core',
  'quads',
  'hamstrings',
  'glutes',
  'calves',
];

export interface MatrixWeek {
  key: string;
  label: string;
}

export interface ProgressMatrix {
  weeks: MatrixWeek[];
  muscles: MuscleGroup[];
  /** Значение по ключу `${weekKey}|${muscle}` (0, если записей нет). */
  values: Record<string, number>;
  maxValue: number;
}

export interface MatrixOptions {
  muscleDetailPreset?: MuscleDetailPreset;
  /** Фильтр по профилю кривой; 'all' — все записи. */
  curve?: SeriesCurve | 'all';
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Понедельник недели для даты (ISO-строка) в формате YYYY-MM-DD. */
export function weekKeyOf(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return 'unknown';
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const shift = (monday.getDay() + 6) % 7;
  monday.setDate(monday.getDate() - shift);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${monday.getFullYear()}-${pad(monday.getMonth() + 1)}-${pad(monday.getDate())}`;
}

export function weekLabelOf(weekKey: string): string {
  if (weekKey === 'unknown') return 'Без даты';
  const [year, month, day] = weekKey.split('-').map(Number);
  const date = new Date(year, (month ?? 1) - 1, day ?? 1);
  return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
}

/**
 * Основная мышца записи: фактор 1.0 (вклад целиком равен seriesEReps).
 * Так пресет «только основные» отделяется от дробных вкладов (например, 0.5)
 * без пересчёта формул — по сохранённому результату lib/ereps.ts.
 */
export function isMainContribution(
  record: WorkoutHistoryRecord,
  muscle: MuscleGroup,
): boolean {
  const value = record.result.muscleEReps[muscle];
  return (
    value !== undefined &&
    record.result.seriesEReps > 0 &&
    Math.abs(value - record.result.seriesEReps) < 0.011
  );
}

function countedValue(
  record: WorkoutHistoryRecord,
  muscle: MuscleGroup,
  preset: MuscleDetailPreset,
): number {
  const value = record.result.muscleEReps[muscle] ?? 0;
  if (preset === 'main') {
    return isMainContribution(record, muscle) ? value : 0;
  }
  return value;
}

/** Теплокарта: сумма вкладов по неделям × мышечным группам. */
export function buildProgressMatrix(
  records: readonly WorkoutHistoryRecord[],
  options: MatrixOptions = {},
): ProgressMatrix {
  const preset = options.muscleDetailPreset ?? 'full';
  const filtered =
    options.curve && options.curve !== 'all'
      ? records.filter((record) => record.curve === options.curve)
      : [...records];

  const weekKeys = [...new Set(filtered.map((record) => weekKeyOf(record.savedAt)))].sort();

  const muscles = MUSCLE_ORDER.filter((muscle) =>
    filtered.some((record) => countedValue(record, muscle, preset) > 0),
  );

  const values: Record<string, number> = {};
  for (const record of filtered) {
    const weekKey = weekKeyOf(record.savedAt);
    for (const muscle of muscles) {
      const value = countedValue(record, muscle, preset);
      if (value <= 0) continue;
      const cellKey = `${weekKey}|${muscle}`;
      values[cellKey] = round2((values[cellKey] ?? 0) + value);
    }
  }

  const maxValue = Math.max(0, ...Object.values(values));

  return {
    weeks: weekKeys.map((key) => ({ key, label: weekLabelOf(key) })),
    muscles,
    values,
    maxValue,
  };
}

export type MuscleTrend = 'up' | 'down' | 'flat';

export interface MuscleDelta {
  muscle: MuscleGroup;
  current: number;
  previous: number;
  delta: number;
  trend: MuscleTrend;
}

export interface ExerciseProgress {
  exerciseId: string;
  exerciseName: string;
  curve: SeriesCurve;
  /** Сравниваем только записи с одинаковыми упражнением и профилем кривой. */
  comparable: boolean;
  currentSavedAt: string | null;
  /** Интенсивность текущей и предыдущей записи (числовой метод), если задана. */
  currentIntensityLabel?: string;
  previousIntensityLabel?: string;
  /** Интенсивность изменилась между записями (например, «32 см» -> «56 см»). */
  intensityChanged: boolean;
  deltas: MuscleDelta[];
}

/**
 * Динамика по упражнениям: последняя запись группы сравнивается
 * с предыдущей записью с тем же exerciseId и тем же профилем (curve).
 * Записи с другим упражнением или профилем никогда не смешиваются.
 */
export function buildExerciseProgress(
  records: readonly WorkoutHistoryRecord[],
  options: Pick<MatrixOptions, 'muscleDetailPreset'> = {},
): ExerciseProgress[] {
  const preset = options.muscleDetailPreset ?? 'full';
  const groups = new Map<string, WorkoutHistoryRecord[]>();
  for (const record of records) {
    const key = `${record.exerciseId}|${record.curve}`;
    const list = groups.get(key) ?? [];
    list.push(record);
    groups.set(key, list);
  }

  const result: ExerciseProgress[] = [];
  for (const list of groups.values()) {
    const sorted = [...list].sort(
      (a, b) => Date.parse(a.savedAt) - Date.parse(b.savedAt),
    );
    const current = sorted[sorted.length - 1];
    const base: ExerciseProgress = {
      exerciseId: current.exerciseId,
      exerciseName: current.exerciseName,
      curve: current.curve,
      comparable: sorted.length >= 2,
      currentSavedAt: current.savedAt,
      currentIntensityLabel: current.intensityLabel,
      previousIntensityLabel:
        sorted.length >= 2 ? sorted[sorted.length - 2].intensityLabel : undefined,
      intensityChanged: false,
      deltas: [],
    };
    if (sorted.length < 2) {
      result.push(base);
      continue;
    }
    const previous = sorted[sorted.length - 2];
    base.intensityChanged =
      (previous.intensityLabel ?? null) !== (current.intensityLabel ?? null);
    const muscles = MUSCLE_ORDER.filter(
      (muscle) =>
        countedValue(current, muscle, preset) > 0 ||
        countedValue(previous, muscle, preset) > 0,
    );
    base.deltas = muscles.map((muscle) => {
      const currentValue = countedValue(current, muscle, preset);
      const previousValue = countedValue(previous, muscle, preset);
      const delta = round2(currentValue - previousValue);
      return {
        muscle,
        current: currentValue,
        previous: previousValue,
        delta,
        trend: delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat',
      };
    });
    result.push(base);
  }

  return result.sort(
    (a, b) =>
      a.exerciseName.localeCompare(b.exerciseName, 'ru') ||
      a.curve.localeCompare(b.curve),
  );
}
