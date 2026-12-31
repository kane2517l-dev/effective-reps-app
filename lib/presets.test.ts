import { describe, expect, it } from 'vitest';
import { EXERCISE_PRESETS, PROGRAM_TEMPLATES, cloneWorkoutProgram } from './presets';
import { LEG_MUSCLE_GROUPS } from './ereps';

describe('EXERCISE_PRESETS', () => {
  it('содержит обязательные пресеты с уникальными id', () => {
    expect(EXERCISE_PRESETS.map((e) => e.name)).toEqual([
      'Подтягивания',
      'Отжимания от пола',
      'Брусья',
      'ФБР-приседания',
      'Обратные скандинавские',
      'Тяга верхнего блока',
    ]);
    expect(new Set(EXERCISE_PRESETS.map((e) => e.id)).size).toBe(EXERCISE_PRESETS.length);
  });

  it('ФБР-приседания нагружают ноги и помечены isLegs', () => {
    const squats = EXERCISE_PRESETS.find((e) => e.id === 'fbi-squats');
    expect(squats).toBeDefined();
    expect(squats?.isLegs).toBe(true);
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

describe('PROGRAM_TEMPLATES', () => {
  it('содержит именованные шаблоны включая новые v2', () => {
    expect(PROGRAM_TEMPLATES.map((t) => t.name)).toEqual([
      'База верх (подтягивания + отжимания)',
      'Зал (брусья + тяга)',
      'Ноги: баланс (присед + обратные скандинавские)',
      'Верх: сплит (тяга / жим)',
      'ФБР-минимализм (20 мин)',
    ]);
  });

  it('шаблон «Ноги: баланс» покрывает квадрицепс, бицепс бедра и ягодицы', () => {
    const legs = PROGRAM_TEMPLATES.find((t) => t.id === 'template-legs-balance');
    expect(legs?.blocks.map((b) => b.exercise.id)).toEqual(['fbi-squats', 'reverse-nordic']);
    const muscles = new Set(
      legs?.blocks.flatMap((b) => Object.keys(b.exercise.muscleFactors)) ?? [],
    );
    expect(muscles.has('quads')).toBe(true);
    expect(muscles.has('hamstrings')).toBe(true);
    expect(muscles.has('glutes')).toBe(true);
    expect(legs?.blocks[0].intensityLabel).toBe('56 см');
  });

  it('у каждого шаблона есть блоки с сериями и лимитом времени 20 мин', () => {
    for (const template of PROGRAM_TEMPLATES) {
      expect(template.blocks.length).toBeGreaterThan(0);
      for (const block of template.blocks) {
        expect(block.series.targetReps).toBeGreaterThan(0);
        expect(block.series.cadenceSec).toBeGreaterThan(0);
        expect(block.timeCapMinutes).toBe(20);
      }
    }
  });

  it('cloneWorkoutProgram создаёт копию с новыми id программы и блоков', () => {
    const template = PROGRAM_TEMPLATES[0];
    const copy = cloneWorkoutProgram(template);
    expect(copy.id).not.toBe(template.id);
    expect(copy.name).toBe(template.name);
    expect(copy.blocks.map((b) => b.id)).not.toEqual(template.blocks.map((b) => b.id));
    expect(copy.blocks[0].exercise.id).toBe(template.blocks[0].exercise.id);
    copy.blocks[0].series.cadenceSec = 999;
    expect(template.blocks[0].series.cadenceSec).not.toBe(999);
  });
});
