import { describe, expect, it } from 'vitest';
import { EXERCISE_PRESETS } from './presets';
import { LEG_MUSCLE_GROUPS } from './ereps';

describe('EXERCISE_PRESETS', () => {
  it('содержит 4 обязательных пресета с уникальными id', () => {
    expect(EXERCISE_PRESETS.map((e) => e.name)).toEqual([
      'Подтягивания',
      'Отжимания от пола',
      'Брусья',
      'ФБР-приседания',
    ]);
    expect(new Set(EXERCISE_PRESETS.map((e) => e.id)).size).toBe(4);
  });

  it('ФБР-приседания нагружают ноги (для предупреждения о «пятёрках»)', () => {
    const squats = EXERCISE_PRESETS.find((e) => e.id === 'fbi-squats');
    expect(squats).toBeDefined();
    const legFactors = LEG_MUSCLE_GROUPS.map((g) => squats?.muscleFactors[g] ?? 0);
    expect(Math.max(...legFactors)).toBeGreaterThan(0);
  });

  it('все коэффициенты мышц в диапазоне (0, 1]', () => {
    for (const exercise of EXERCISE_PRESETS) {
      for (const factor of Object.values(exercise.muscleFactors)) {
        expect(factor).toBeGreaterThan(0);
        expect(factor).toBeLessThanOrEqual(1);
      }
    }
  });
});
