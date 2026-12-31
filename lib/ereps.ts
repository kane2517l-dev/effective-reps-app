/**
 * Чистая логика метода эффективных повторений («пятёрок»).
 * Документация: docs/spec.md, docs/formulas.md.
 * Никакого доступа к DOM, сети или хранилищу — только данные и функции.
 */

export const MIN_CADENCE_SEC = 20;
export const BASE_EFFECTIVE_REPS_CAP = 5;
export const DEFAULT_CADENCE_SEC = 120;
export const DEFAULT_TIME_CAP_MINUTES = 20;
export const DEFAULT_CADENCE_STEP_SEC = 30;
export const MIN_CADENCE_STEP_SEC = 15;
export const MAX_CADENCE_STEP_SEC = 30;

export type MuscleGroup =
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'traps'
  | 'core'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'calves';

export type LegMuscleGroup = Extract<
  MuscleGroup,
  'quads' | 'hamstrings' | 'glutes' | 'calves'
>;

export const LEG_MUSCLE_GROUPS: readonly LegMuscleGroup[] = [
  'quads',
  'hamstrings',
  'glutes',
  'calves',
];

export type ExerciseType = 'bodyweight' | 'external-load' | 'element';

/** Доля вклада мышцы; допускаются дробные коэффициенты (например, 0.5). */
export type MuscleFactors = Partial<Record<MuscleGroup, number>>;

export interface Exercise {
  id: string;
  name: string;
  type: ExerciseType;
  muscleFactors: MuscleFactors;
  /** Явный флаг «ноги» (для кастомных упражнений без ножных коэффициентов). */
  isLegs?: boolean;
  /** Более сложный вариант/элемент для шага прогрессии. */
  nextVariation?: string;
}

/**
 * Серия: `completedSets × targetReps + tailReps @ cadenceSec`.
 * Интервал `cadenceSec` считается start-to-start (от старта подхода к старту следующего).
 * `rir`, `failure`, `cheating` — метаданные журнала, не участвующие в формуле eReps.
 */
export interface SetSeries {
  completedSets: number;
  targetReps: number;
  tailReps: number;
  cadenceSec: number;
  rir?: number;
  failure?: boolean;
  cheating?: boolean;
}

export interface WorkoutBlock {
  id: string;
  exercise: Exercise;
  series: SetSeries;
  /** Лимит времени блока в минутах (лестница прогрессии), по умолчанию 20. */
  timeCapMinutes?: number;
  /**
   * Числовая сложность (числовой метод): высота скамьи, вес и т.п.,
   * например «56 см» или «16 кг». Необязательное поле, только для отображения.
   */
  intensityLabel?: string;
  notes?: string;
}

export interface WorkoutProgram {
  id: string;
  name: string;
  template?: 'bodyweight' | 'gym' | 'numeric-method';
  blocks: WorkoutBlock[];
  /** Опциональная текстовая строка серии (например, «7 × 5 + 3 · 120 сек»). */
  dsl?: string;
}

export interface DailyMetric {
  /** Дата в формате YYYY-MM-DD. */
  date: string;
  weightKg?: number;
  /** Талия до десятых, см. */
  waistCm?: number;
  steps?: number;
  /** Баллы приверженности (adherence). */
  adherenceScore?: number;
}

export type SeriesCurve = 'linear' | 'hyperbolic';

export interface WarningSettings {
  /** По умолчанию false для мужских пресетов (docs/spec.md). */
  allowFivesForLegs?: boolean;
  /** Минимальный интервал базового коридора, по умолчанию 20 сек. */
  minCadenceSec?: number;
}

export type WarningCode = 'CADENCE_BELOW_MIN' | 'FIVES_FOR_LEGS_DISABLED';

/** Неблокирующее предупреждение: тренировка может продолжиться. */
export interface Warning {
  code: WarningCode;
  message: string;
  severity: 'warning';
}

export interface ERepsResult {
  /** Уровень 1: базовый вклад подхода вблизи отказа — min(reps, 5). */
  baseEReps: number;
  /** Уровень 2: вклад всей серии с учётом кривой и интервала. */
  seriesEReps: number;
  /** Уровень 3: серия × дробные коэффициенты мышц. */
  muscleEReps: MuscleFactors;
  warnings: Warning[];
}

export interface CalculateERepsOptions {
  curve?: SeriesCurve;
  exercise?: Exercise;
  settings?: WarningSettings;
}

export type ProgressionAction =
  | 'add-set'
  | 'reduce-cadence'
  | 'increase-reps'
  | 'increase-difficulty';

export interface ProgressionState {
  series: SetSeries;
  elapsedMinutes: number;
  timeCapMinutes?: number;
  minCadenceSec?: number;
  /** Шаг сокращения интервала, 15–30 сек (docs/formulas.md). */
  cadenceStepSec?: number;
  /** Верхняя граница targetReps перед переходом к сложности элемента. */
  maxTargetReps?: number;
  /** Необязательный мягкий лимит подходов на шаге 1. */
  maxSets?: number;
  exercise?: Exercise;
}

export interface ProgressionSuggestion {
  action: ProgressionAction;
  nextSeries: SetSeries;
  reason: string;
}

const SERIES_PATTERN =
  /^\s*(\d+)\s*[x×]\s*(\d+)\s*(?:\+\s*(\d+))?\s*(?:(?:@|·|•)\s*(\d+)\s*(?:сек\.?|с\.?|sec)?)?\s*$/i;

function assertNonNegativeInt(value: number, name: string): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${name} must be a non-negative integer, got ${value}`);
  }
}

function assertValidSeries(series: SetSeries): void {
  assertNonNegativeInt(series.completedSets, 'completedSets');
  assertNonNegativeInt(series.targetReps, 'targetReps');
  assertNonNegativeInt(series.tailReps, 'tailReps');
  assertNonNegativeInt(series.cadenceSec, 'cadenceSec');
  if (series.completedSets < 1 || series.targetReps < 1) {
    throw new Error('completedSets and targetReps must be at least 1');
  }
}

function round(value: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Разбор строки серии. Основной отображаемый формат: `7 × 5 + 3 · 120 сек`.
 * Для обратной совместимости парсер также понимает компактный `7x5+3@120`,
 * знак `×` или `x`, пробелы и отсутствующие `+tailReps` / интервал.
 */
export function parseSetSeries(input: string): SetSeries {
  const match = SERIES_PATTERN.exec(input);
  if (!match) {
    throw new Error(
      `Invalid series format: "${input}". Expected "completedSets × targetReps [+ tailReps] [· cadenceSec сек]", e.g. "7 × 5 + 3 · 120 сек" (also accepted: "7x5+3@120").`,
    );
  }
  const series: SetSeries = {
    completedSets: Number(match[1]),
    targetReps: Number(match[2]),
    tailReps: match[3] === undefined ? 0 : Number(match[3]),
    cadenceSec: match[4] === undefined ? DEFAULT_CADENCE_SEC : Number(match[4]),
  };
  assertValidSeries(series);
  return series;
}

/** Человекочитаемая строка серии: `7 × 5 + 3 · 120 сек` (без хвоста `7 × 5 · 120 сек`). */
export function formatSetSeries(series: SetSeries): string {
  assertValidSeries(series);
  const tail = series.tailReps > 0 ? ` + ${series.tailReps}` : '';
  return `${series.completedSets} × ${series.targetReps}${tail} · ${series.cadenceSec} сек`;
}

/** Уровень 1: базовый eReps одного подхода — min(reps, 5). */
export function baseEReps(reps: number): number {
  return Math.min(Math.max(0, reps), BASE_EFFECTIVE_REPS_CAP);
}

/**
 * Вес подхода в кривой серии: i — номер подхода (1..totalSets),
 * последний подход всегда имеет вес 1.
 * - linear: линейный рост w = i / N.
 * - hyperbolic: насыщающаяся гипербола w = (i/(i+2)) / (N/(N+2)).
 */
function setWeight(index: number, totalSets: number, curve: SeriesCurve): number {
  if (curve === 'hyperbolic') {
    const shape = 2;
    return (
      (index / (index + shape)) / (totalSets / (totalSets + shape))
    );
  }
  return index / totalSets;
}

/**
 * Уровень 2: суммарный eReps серии.
 * Короткий интервал (start-to-start) повышает накопленную усталость,
 * длинный — снижает; множитель ограничен диапазоном [0.75, 1.25] относительно 120 сек.
 */
export function seriesEReps(series: SetSeries, curve: SeriesCurve = 'linear'): number {
  assertValidSeries(series);
  const fullSets = series.completedSets;
  const hasTail = series.tailReps > 0;
  const totalSets = fullSets + (hasTail ? 1 : 0);
  const cadenceMultiplier = clamp(
    1 + (DEFAULT_CADENCE_SEC - series.cadenceSec) / 400,
    0.75,
    1.25,
  );

  let total = 0;
  for (let index = 1; index <= totalSets; index += 1) {
    const reps = index <= fullSets ? series.targetReps : series.tailReps;
    total += baseEReps(reps) * setWeight(index, totalSets, curve);
  }
  return round(total * cadenceMultiplier);
}

/** Уровень 3: дробная матрица вклада по мышцам. */
export function muscleEReps(seriesValue: number, factors: MuscleFactors): MuscleFactors {
  const result: MuscleFactors = {};
  for (const [group, factor] of Object.entries(factors)) {
    if (factor === undefined) continue;
    result[group as MuscleGroup] = round(seriesValue * factor);
  }
  return result;
}

/** Неблокирующие предупреждения по интервалу и режиму «пятёрок» для ног. */
export function collectWarnings(
  series: SetSeries,
  exercise?: Pick<Exercise, 'muscleFactors' | 'isLegs'>,
  settings: WarningSettings = {},
): Warning[] {
  const {
    allowFivesForLegs = false,
    minCadenceSec = MIN_CADENCE_SEC,
  } = settings;
  const warnings: Warning[] = [];

  if (series.cadenceSec < minCadenceSec) {
    warnings.push({
      code: 'CADENCE_BELOW_MIN',
      message: `Интервал ${series.cadenceSec} сек меньше минимального коридора ${minCadenceSec} сек (от старта подхода до старта следующего).`,
      severity: 'warning',
    });
  }

  const involvesLegs =
    exercise !== undefined &&
    (exercise.isLegs === true ||
      Object.entries(exercise.muscleFactors).some(
        ([group, factor]) =>
          LEG_MUSCLE_GROUPS.includes(group as LegMuscleGroup) && (factor ?? 0) > 0,
      ));

  if (involvesLegs && series.targetReps === BASE_EFFECTIVE_REPS_CAP && !allowFivesForLegs) {
    warnings.push({
      code: 'FIVES_FOR_LEGS_DISABLED',
      message:
        'Ноги в режиме «пятёрок», а настройка «Разрешить „пятёрки“ для ног» выключена: рассмотрите альтернативу (другой элемент или больше повторений) либо включите её в настройках.',
      severity: 'warning',
    });
  }

  return warnings;
}

/** Полный расчёт eReps по трём уровням + предупреждения. */
export function calculateEReps(
  series: SetSeries,
  options: CalculateERepsOptions = {},
): ERepsResult {
  const { curve = 'linear', exercise, settings = {} } = options;
  const lastSetReps = series.tailReps > 0 ? series.tailReps : series.targetReps;
  const seriesValue = seriesEReps(series, curve);

  return {
    baseEReps: baseEReps(lastSetReps),
    seriesEReps: seriesValue,
    muscleEReps: exercise
      ? muscleEReps(seriesValue, exercise.muscleFactors)
      : {},
    warnings: collectWarnings(series, exercise, settings),
  };
}

/**
 * Авто-подсказка следующего шага лестницы прогрессии (docs/formulas.md):
 * 1. elapsedMinutes < timeCapMinutes → добавить подход, интервал не менять.
 * 2. elapsedMinutes >= timeCapMinutes и cadenceSec > minCadenceSec → снизить интервал на 15–30 сек.
 * 3. cadenceSec <= minCadenceSec → поднять targetReps или сложность упражнения/элемента.
 */
export function suggestNextStep(state: ProgressionState): ProgressionSuggestion {
  const {
    series,
    elapsedMinutes,
    timeCapMinutes = DEFAULT_TIME_CAP_MINUTES,
    minCadenceSec = MIN_CADENCE_SEC,
    cadenceStepSec = DEFAULT_CADENCE_STEP_SEC,
    maxTargetReps = BASE_EFFECTIVE_REPS_CAP,
    maxSets = Number.POSITIVE_INFINITY,
    exercise,
  } = state;
  assertValidSeries(series);

  if (elapsedMinutes < timeCapMinutes && series.completedSets < maxSets) {
    return {
      action: 'add-set',
      nextSeries: { ...series, completedSets: series.completedSets + 1 },
      reason: `Время ${elapsedMinutes} мин < лимита ${timeCapMinutes} мин: добавить подход, сохранив интервал ${series.cadenceSec} сек.`,
    };
  }

  if (series.cadenceSec > minCadenceSec) {
    const step = clamp(cadenceStepSec, MIN_CADENCE_STEP_SEC, MAX_CADENCE_STEP_SEC);
    const nextCadenceSec = Math.max(minCadenceSec, series.cadenceSec - step);
    return {
      action: 'reduce-cadence',
      nextSeries: { ...series, cadenceSec: nextCadenceSec },
      reason: `Лимит времени ${timeCapMinutes} мин достигнут: снизить интервал до ${nextCadenceSec} сек.`,
    };
  }

  if (series.targetReps < maxTargetReps) {
    const nextTargetReps = series.targetReps + 1;
    return {
      action: 'increase-reps',
      nextSeries: { ...series, targetReps: nextTargetReps },
      reason: `Интервал на минимуме (${minCadenceSec} сек): поднять targetReps до ${nextTargetReps}.`,
    };
  }

  return {
    action: 'increase-difficulty',
    nextSeries: { ...series },
    reason: `Интервал на минимуме и targetReps = ${maxTargetReps}: повысить сложность упражнения/элемента${
      exercise?.nextVariation ? ` (${exercise.nextVariation})` : ''
    }.`,
  };
}
