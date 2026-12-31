import { describe, expect, it } from 'vitest';
import {
  buildExerciseProgress,
  buildProgressMatrix,
  isMainContribution,
  weekKeyOf,
} from './matrix';
import type { WorkoutHistoryRecord } from './storage';

function makeRecord(
  overrides: Partial<WorkoutHistoryRecord> & { id: string },
): WorkoutHistoryRecord {
  return {
    savedAt: '2026-12-07T10:00:00.000Z',
    exerciseId: 'push-ups',
    exerciseName: 'Отжимания от пола',
    series: { completedSets: 5, targetReps: 5, tailReps: 0, cadenceSec: 120 },
    sets: [],
    curve: 'linear',
    result: {
      baseEReps: 5,
      seriesEReps: 10,
      muscleEReps: { chest: 10, triceps: 5 },
    },
    warnings: [],
    suggestion: null,
    ...overrides,
  };
}

describe('weekKeyOf', () => {
  it('приводит дату к понедельнику недели', () => {
    // 2026-12-07 — понедельник, 2026-12-13 — воскресенье той же недели
    expect(weekKeyOf('2026-12-07T10:00:00.000Z')).toBe('2026-12-07');
    expect(weekKeyOf('2026-12-13T10:00:00.000Z')).toBe('2026-12-07');
    expect(weekKeyOf('2026-12-14T10:00:00.000Z')).toBe('2026-12-14');
  });
});

describe('buildProgressMatrix', () => {
  const records = [
    makeRecord({ id: 'a' }),
    makeRecord({
      id: 'b',
      savedAt: '2026-12-14T10:00:00.000Z',
      result: { baseEReps: 5, seriesEReps: 20, muscleEReps: { chest: 20, triceps: 10 } },
    }),
  ];

  it('агрегирует вклады по неделям и мышцам', () => {
    const matrix = buildProgressMatrix(records);
    expect(matrix.weeks.map((w) => w.key)).toEqual(['2026-12-07', '2026-12-14']);
    expect(matrix.muscles).toEqual(['chest', 'triceps']);
    expect(matrix.values['2026-12-07|chest']).toBe(10);
    expect(matrix.values['2026-12-14|triceps']).toBe(10);
    expect(matrix.maxValue).toBe(20);
  });

  it('пресет main оставляет только мышцы с фактором 1.0', () => {
    const matrix = buildProgressMatrix(records, { muscleDetailPreset: 'main' });
    expect(matrix.muscles).toEqual(['chest']);
    expect(matrix.values['2026-12-07|triceps']).toBeUndefined();
  });

  it('фильтр по профилю кривой отсекает чужие записи', () => {
    const all = buildProgressMatrix(records, { curve: 'all' });
    const hyperbolic = buildProgressMatrix(records, { curve: 'hyperbolic' });
    expect(all.maxValue).toBe(20);
    expect(hyperbolic.weeks).toEqual([]);
    expect(hyperbolic.maxValue).toBe(0);
  });

  it('isMainContribution отличает фактор 1.0 от 0.5', () => {
    const record = makeRecord({ id: 'x' });
    expect(isMainContribution(record, 'chest')).toBe(true);
    expect(isMainContribution(record, 'triceps')).toBe(false);
  });
});

describe('buildExerciseProgress', () => {
  it('сравнивает последние две записи одного упражнения и профиля', () => {
    const progress = buildExerciseProgress([
      makeRecord({ id: 'old' }),
      makeRecord({
        id: 'new',
        savedAt: '2026-12-14T10:00:00.000Z',
        result: { baseEReps: 5, seriesEReps: 12, muscleEReps: { chest: 12, triceps: 5 } },
      }),
    ]);
    expect(progress).toHaveLength(1);
    expect(progress[0].comparable).toBe(true);
    const chest = progress[0].deltas.find((d) => d.muscle === 'chest');
    const triceps = progress[0].deltas.find((d) => d.muscle === 'triceps');
    expect(chest).toEqual({ muscle: 'chest', current: 12, previous: 10, delta: 2, trend: 'up' });
    expect(triceps?.trend).toBe('flat');
  });

  it('не смешивает разные профили кривой и упражнения', () => {
    const progress = buildExerciseProgress([
      makeRecord({ id: 'linear-1' }),
      makeRecord({ id: 'hyper-1', curve: 'hyperbolic', savedAt: '2026-12-14T10:00:00.000Z' }),
      makeRecord({ id: 'squat-1', exerciseId: 'fbi-squats', exerciseName: 'ФБР-приседания' }),
    ]);
    expect(progress).toHaveLength(3);
    expect(progress.every((item) => !item.comparable)).toBe(true);
    expect(progress.every((item) => item.deltas.length === 0)).toBe(true);
  });

  it('учитывает интенсивность: помечает смену «32 см» -> «56 см»', () => {
    const progress = buildExerciseProgress([
      makeRecord({ id: 'old', intensityLabel: '32 см' }),
      makeRecord({
        id: 'new',
        savedAt: '2026-12-14T10:00:00.000Z',
        intensityLabel: '56 см',
      }),
    ]);
    expect(progress[0].currentIntensityLabel).toBe('56 см');
    expect(progress[0].previousIntensityLabel).toBe('32 см');
    expect(progress[0].intensityChanged).toBe(true);
    expect(progress[0].comparable).toBe(true);
  });

  it('интенсивность не меняется при одинаковых или пустых метках', () => {
    const same = buildExerciseProgress([
      makeRecord({ id: 'a', intensityLabel: '16 кг' }),
      makeRecord({ id: 'b', savedAt: '2026-12-14T10:00:00.000Z', intensityLabel: '16 кг' }),
    ]);
    expect(same[0].intensityChanged).toBe(false);
    const empty = buildExerciseProgress([
      makeRecord({ id: 'a' }),
      makeRecord({ id: 'b', savedAt: '2026-12-14T10:00:00.000Z' }),
    ]);
    expect(empty[0].intensityChanged).toBe(false);
    expect(empty[0].currentIntensityLabel).toBeUndefined();
  });

  it('помечает регресс как down', () => {
    const progress = buildExerciseProgress([
      makeRecord({ id: 'old' }),
      makeRecord({
        id: 'new',
        savedAt: '2026-12-14T10:00:00.000Z',
        result: { baseEReps: 5, seriesEReps: 8, muscleEReps: { chest: 8, triceps: 5 } },
      }),
    ]);
    const chest = progress[0].deltas.find((d) => d.muscle === 'chest');
    expect(chest?.trend).toBe('down');
    expect(chest?.delta).toBe(-2);
  });
});
