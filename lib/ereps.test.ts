import { describe, expect, it } from 'vitest';
import {
  BASE_EFFECTIVE_REPS_CAP,
  MIN_CADENCE_SEC,
  baseEReps,
  calculateEReps,
  collectWarnings,
  formatSetSeries,
  muscleEReps,
  parseSetSeries,
  seriesEReps,
  suggestNextStep,
  type Exercise,
  type SetSeries,
} from './ereps';

const pushUps: Exercise = {
  id: 'push-ups',
  name: 'Отжимания',
  type: 'bodyweight',
  muscleFactors: { chest: 1, triceps: 0.5, shoulders: 0.5 },
};

const squats: Exercise = {
  id: 'squats',
  name: 'Приседания',
  type: 'bodyweight',
  muscleFactors: { quads: 1, hamstrings: 0.5, glutes: 0.5 },
  nextVariation: 'Приседания на одной ноге',
};

const series120: SetSeries = {
  completedSets: 7,
  targetReps: 5,
  tailReps: 3,
  cadenceSec: 120,
};

describe('parseSetSeries / formatSetSeries', () => {
  it('разбирает компактную строку 7x5+3@120 (обратная совместимость)', () => {
    expect(parseSetSeries('7x5+3@120')).toEqual({
      completedSets: 7,
      targetReps: 5,
      tailReps: 3,
      cadenceSec: 120,
    });
  });

  it('принимает знак ×, пробелы и регистр', () => {
    expect(parseSetSeries(' 7 × 5 + 3 @ 120 ')).toEqual(series120);
    expect(parseSetSeries('4X6@90')).toEqual({
      completedSets: 4,
      targetReps: 6,
      tailReps: 0,
      cadenceSec: 90,
    });
  });

  it('разбирает новый человеческий формат с · и «сек»', () => {
    expect(parseSetSeries('7 × 5 + 3 · 120 сек')).toEqual(series120);
    expect(parseSetSeries('5 × 5 · 90 сек')).toEqual({
      completedSets: 5,
      targetReps: 5,
      tailReps: 0,
      cadenceSec: 90,
    });
    expect(() => parseSetSeries('7 × 5 + 3 · 120 сек назад')).toThrow();
  });

  it('допускает отсутствие хвоста и интервала (интервал по умолчанию 120)', () => {
    expect(parseSetSeries('5x5')).toEqual({
      completedSets: 5,
      targetReps: 5,
      tailReps: 0,
      cadenceSec: 120,
    });
    expect(parseSetSeries('5x5+2')).toEqual({
      completedSets: 5,
      targetReps: 5,
      tailReps: 2,
      cadenceSec: 120,
    });
  });

  it('форматирует обратно в канонический вид и сохраняет round-trip', () => {
    expect(formatSetSeries(series120)).toBe('7 × 5 + 3 · 120 сек');
    expect(formatSetSeries(parseSetSeries('7x5+3@120'))).toBe('7 × 5 + 3 · 120 сек');
    expect(formatSetSeries({ ...series120, tailReps: 0 })).toBe('7 × 5 · 120 сек');
    expect(formatSetSeries(parseSetSeries('7 × 5 + 3 @ 120'))).toBe('7 × 5 + 3 · 120 сек');
  });

  it('отбрасывает некорректные строки и значения', () => {
    expect(() => parseSetSeries('')).toThrow();
    expect(() => parseSetSeries('7x5+3')).not.toThrow();
    expect(() => parseSetSeries('7x5+3@120abc')).toThrow();
    expect(() => parseSetSeries('0x5@120')).toThrow();
    expect(() => parseSetSeries('7x0@120')).toThrow();
    expect(() => parseSetSeries('7x5.5@120')).toThrow();
    expect(() => formatSetSeries({ ...series120, completedSets: -1 })).toThrow();
  });
});

describe('уровень 1: baseEReps', () => {
  it('ограничивает вклад пятью повторениями', () => {
    expect(baseEReps(0)).toBe(0);
    expect(baseEReps(3)).toBe(3);
    expect(baseEReps(5)).toBe(BASE_EFFECTIVE_REPS_CAP);
    expect(baseEReps(8)).toBe(5);
    expect(baseEReps(-2)).toBe(0);
  });
});

describe('уровень 2: seriesEReps', () => {
  it('линейная кривая: серия 7×5+3 при 120 сек = 5*(1+..+7)/8 + 3*8/8 = 20.5', () => {
    expect(seriesEReps(series120, 'linear')).toBe(20.5);
  });

  it('гиперболическая кривая даёт больший вклад ранним подходам', () => {
    expect(seriesEReps(series120, 'hyperbolic')).toBeCloseTo(30.14, 2);
    expect(seriesEReps(series120, 'hyperbolic')).toBeGreaterThan(
      seriesEReps(series120, 'linear'),
    );
  });

  it('учитывает ограничение базовых повторений в полном подходе', () => {
    expect(
      seriesEReps({ completedSets: 3, targetReps: 8, tailReps: 0, cadenceSec: 120 }),
    ).toBe(10);
  });

  it('короткий интервал повышает оценку, длинный снижает, множитель ограничен', () => {
    expect(seriesEReps({ ...series120, cadenceSec: 20 })).toBe(25.63);
    expect(seriesEReps({ ...series120, cadenceSec: 220 })).toBe(15.38);
    expect(seriesEReps({ ...series120, cadenceSec: 600 })).toBe(
      seriesEReps({ ...series120, cadenceSec: 220 }),
    );
  });
});

describe('уровень 3: muscleEReps и расчёт calculateEReps', () => {
  it('применяет дробные коэффициенты к оценке серии', () => {
    expect(muscleEReps(20.5, { quads: 1, hamstrings: 0.5, glutes: 0.5 })).toEqual({
      quads: 20.5,
      hamstrings: 10.25,
      glutes: 10.25,
    });
  });

  it('собирает все три уровня вместе', () => {
    const result = calculateEReps(series120, { exercise: squats });
    expect(result.baseEReps).toBe(3);
    expect(result.seriesEReps).toBe(20.5);
    expect(result.muscleEReps).toEqual({
      quads: 20.5,
      hamstrings: 10.25,
      glutes: 10.25,
    });
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0].code).toBe('FIVES_FOR_LEGS_DISABLED');
  });

  it('использует последние повторения без хвоста для уровня 1', () => {
    const result = calculateEReps({ ...series120, tailReps: 0 });
    expect(result.baseEReps).toBe(5);
    expect(result.muscleEReps).toEqual({});
  });

  it('поддерживает переключатель гиперболической кривой', () => {
    const linear = calculateEReps(series120, { curve: 'linear' });
    const hyperbolic = calculateEReps(series120, { curve: 'hyperbolic' });
    expect(hyperbolic.seriesEReps).toBeGreaterThan(linear.seriesEReps);
  });
});

describe('неблокирующие предупреждения', () => {
  it('предупреждает при cadenceSec < 20', () => {
    const warnings = collectWarnings({ ...series120, cadenceSec: 15 }, pushUps);
    expect(warnings).toEqual([
      expect.objectContaining({ code: 'CADENCE_BELOW_MIN', severity: 'warning' }),
    ]);
  });

  it('не предупреждает при cadenceSec = 20 (граница коридора)', () => {
    expect(collectWarnings({ ...series120, cadenceSec: MIN_CADENCE_SEC }, pushUps)).toEqual(
      [],
    );
  });

  it('предупреждает о «пятёрках» для ног при allowFivesForLegs: false', () => {
    const warnings = collectWarnings(series120, squats, { allowFivesForLegs: false });
    expect(warnings.map((w) => w.code)).toContain('FIVES_FOR_LEGS_DISABLED');
  });

  it('не предупреждает при allowFivesForLegs: true, других повторениях или не-ногах', () => {
    expect(collectWarnings(series120, squats, { allowFivesForLegs: true })).toEqual([]);
    expect(collectWarnings({ ...series120, targetReps: 6 }, squats)).toEqual([]);
    expect(collectWarnings(series120, pushUps)).toEqual([]);
  });

  it('Возвращает оба предупреждения одновременно и не блокирует расчёт', () => {
    const result = calculateEReps(
      { ...series120, cadenceSec: 10 },
      { exercise: squats, settings: { allowFivesForLegs: false } },
    );
    expect(result.warnings.map((w) => w.code).sort()).toEqual([
      'CADENCE_BELOW_MIN',
      'FIVES_FOR_LEGS_DISABLED',
    ]);
    expect(result.seriesEReps).toBeGreaterThan(0);
  });
});

describe('лестница прогрессии suggestNextStep', () => {
  it('шаг 1: до лимита времени добавляет подходы, сохраняя интервал', () => {
    const suggestion = suggestNextStep({
      series: series120,
      elapsedMinutes: 10,
      timeCapMinutes: 20,
    });
    expect(suggestion.action).toBe('add-set');
    expect(suggestion.nextSeries).toEqual({ ...series120, completedSets: 8 });
    expect(suggestion.nextSeries.cadenceSec).toBe(120);
  });

  it('шаг 2: при достижении лимита времени снижает интервал на 15–30 сек', () => {
    const suggestion = suggestNextStep({
      series: series120,
      elapsedMinutes: 20,
      timeCapMinutes: 20,
      cadenceStepSec: 30,
    });
    expect(suggestion.action).toBe('reduce-cadence');
    expect(suggestion.nextSeries.cadenceSec).toBe(90);
    expect(suggestion.nextSeries.completedSets).toBe(7);

    expect(
      suggestNextStep({
        series: { ...series120, cadenceSec: 30 },
        elapsedMinutes: 25,
      }).nextSeries.cadenceSec,
    ).toBe(MIN_CADENCE_SEC);

    // Шаг ограничен диапазоном 15–30 сек
    expect(
      suggestNextStep({
        series: series120,
        elapsedMinutes: 25,
        cadenceStepSec: 5,
      }).nextSeries.cadenceSec,
    ).toBe(105);
    expect(
      suggestNextStep({
        series: series120,
        elapsedMinutes: 25,
        cadenceStepSec: 60,
      }).nextSeries.cadenceSec,
    ).toBe(90);
  });

  it('шаг 3: на минимальном интервале поднимает targetReps до 5', () => {
    const suggestion = suggestNextStep({
      series: { ...series120, cadenceSec: 20, targetReps: 4 },
      elapsedMinutes: 25,
    });
    expect(suggestion.action).toBe('increase-reps');
    expect(suggestion.nextSeries.targetReps).toBe(5);
    expect(suggestion.nextSeries.cadenceSec).toBe(20);
  });

  it('шаг 3: при targetReps = 5 предлагает усложнить упражнение/элемент', () => {
    const suggestion = suggestNextStep({
      series: { ...series120, cadenceSec: 20 },
      elapsedMinutes: 25,
      exercise: squats,
    });
    expect(suggestion.action).toBe('increase-difficulty');
    expect(suggestion.nextSeries).toEqual({ ...series120, cadenceSec: 20 });
    expect(suggestion.reason).toContain('Приседания на одной ноге');
  });

  it('учитывает мягкий лимит подходов maxSets', () => {
    const suggestion = suggestNextStep({
      series: { ...series120, completedSets: 10 },
      elapsedMinutes: 5,
      maxSets: 10,
    });
    expect(suggestion.action).toBe('reduce-cadence');
  });
});

describe('флаг isLegs у упражнения', () => {
  const customLegs: Exercise = {
    id: 'custom-legs',
    name: 'Кастомное ножное',
    type: 'bodyweight',
    muscleFactors: { core: 0.5 },
    isLegs: true,
  };

  it('предупреждает о «пятёрках» даже без ножных коэффициентов', () => {
    const warnings = collectWarnings(series120, customLegs, { allowFivesForLegs: false });
    expect(warnings.map((w) => w.code)).toContain('FIVES_FOR_LEGS_DISABLED');
  });

  it('не предупреждает при isLegs: false и разрешённых пятёрках', () => {
    expect(
      collectWarnings(series120, { ...customLegs, isLegs: false }, { allowFivesForLegs: false }),
    ).toEqual([]);
    expect(collectWarnings(series120, customLegs, { allowFivesForLegs: true })).toEqual([]);
  });
});

describe('целевой размер подхода targetReps >= 6', () => {
  it('парсер и форматтер корректны для 6×6+2 и 5×8 без коллизий ×', () => {
    expect(parseSetSeries('6×6+2')).toEqual({
      completedSets: 6,
      targetReps: 6,
      tailReps: 2,
      cadenceSec: 120,
    });
    expect(formatSetSeries(parseSetSeries('6×6+2'))).toBe('6 × 6 + 2 · 120 сек');
    expect(parseSetSeries('6 × 6 + 2 · 120 сек')).toEqual(parseSetSeries('6×6+2'));

    expect(parseSetSeries('5×8')).toEqual({
      completedSets: 5,
      targetReps: 8,
      tailReps: 0,
      cadenceSec: 120,
    });
    expect(formatSetSeries(parseSetSeries('5×8'))).toBe('5 × 8 · 120 сек');
    expect(parseSetSeries('5 × 8 · 120 сек')).toEqual(parseSetSeries('5×8'));
  });

  it('базовый eReps по-прежнему ограничен потолком min(reps, 5)', () => {
    const series: SetSeries = { completedSets: 3, targetReps: 8, tailReps: 0, cadenceSec: 120 };
    const result = calculateEReps(series);
    expect(result.baseEReps).toBe(5);
    // Линейная кривая: 5 * (1/3 + 2/3 + 1) = 10 — как при цели 5, объём не раздувает очки.
    expect(result.seriesEReps).toBe(10);
    expect(seriesEReps({ ...series, targetReps: 5 })).toBe(result.seriesEReps);
  });

  it('хвост при цели 6 учитывается по фактическим повторениям', () => {
    const result = calculateEReps({
      completedSets: 4,
      targetReps: 6,
      tailReps: 4,
      cadenceSec: 120,
    });
    // Полные: 5 * (1/5+2/5+3/5+4/5) = 10; хвост: 4 * 1 = 4.
    expect(result.baseEReps).toBe(4);
    expect(result.seriesEReps).toBe(14);
  });

  it('предупреждение о «пятёрках» для ног не срабатывает при цели 6+', () => {
    const warnings = collectWarnings(
      { completedSets: 4, targetReps: 6, tailReps: 0, cadenceSec: 120 },
      squats,
      { allowFivesForLegs: false },
    );
    expect(warnings).toEqual([]);
  });

  it('лестница прогрессии при цели 6+ сразу предлагает усложнение', () => {
    const suggestion = suggestNextStep({
      series: { completedSets: 5, targetReps: 6, tailReps: 0, cadenceSec: 20 },
      elapsedMinutes: 25,
    });
    expect(suggestion.action).toBe('increase-difficulty');
  });
});

describe('одиночный подход режима «Короткий минимум»', () => {
  it('серия из одного подхода считается как обычный целевой подход', () => {
    expect(calculateEReps({ completedSets: 1, targetReps: 4, tailReps: 0, cadenceSec: 120 })).toMatchObject({
      baseEReps: 4,
      seriesEReps: 4,
    });
    expect(calculateEReps({ completedSets: 1, targetReps: 8, tailReps: 0, cadenceSec: 120 })).toMatchObject({
      baseEReps: 5,
      seriesEReps: 5,
    });
  });
});
