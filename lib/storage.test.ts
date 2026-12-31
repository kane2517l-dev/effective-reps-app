import { describe, expect, it } from 'vitest';
import {
  appendHistory,
  clearHistory,
  loadCustomExercises,
  loadHistory,
  loadPrograms,
  loadSettings,
  parseCustomExercises,
  parseHistory,
  parsePrograms,
  parseSettings,
  saveCustomExercises,
  savePrograms,
  saveSettings,
  type KeyValueStorage,
  type WorkoutHistoryRecord,
} from './storage';
import type { Exercise, WorkoutProgram } from './ereps';

function fakeStorage(initial: Record<string, string> = {}): KeyValueStorage & {
  data: Map<string, string>;
} {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

const record = (id: string): WorkoutHistoryRecord => ({
  id,
  savedAt: '2026-12-31T10:00:00.000Z',
  exerciseId: 'push-ups',
  exerciseName: 'Отжимания от пола',
  series: { completedSets: 7, targetReps: 5, tailReps: 3, cadenceSec: 120 },
  sets: [],
  curve: 'linear',
  result: { baseEReps: 3, seriesEReps: 20.5, muscleEReps: { chest: 20.5 } },
  warnings: [],
  suggestion: null,
});

describe('история тренировок', () => {
  it('добавляет записи начиная с самой свежей и читает обратно', () => {
    const storage = fakeStorage();
    appendHistory(storage, record('old'));
    const history = appendHistory(storage, record('new'));
    expect(history.map((r) => r.id)).toEqual(['new', 'old']);
    expect(loadHistory(storage).map((r) => r.id)).toEqual(['new', 'old']);
  });

  it('битый JSON и не-массив дают пустую историю', () => {
    expect(parseHistory('{broken')).toEqual([]);
    expect(parseHistory('{"a":1}')).toEqual([]);
    expect(parseHistory(null)).toEqual([]);
    expect(parseHistory('[]')).toEqual([]);
  });

  it('отфильтровывает невалидные записи', () => {
    const raw = JSON.stringify([record('ok'), { id: 42 }, null, 'x']);
    expect(parseHistory(raw).map((r) => r.id)).toEqual(['ok']);
  });

  it('очищает историю', () => {
    const storage = fakeStorage();
    appendHistory(storage, record('a'));
    clearHistory(storage);
    expect(loadHistory(storage)).toEqual([]);
  });
});

describe('настройки тренировки', () => {
  it('возвращает дефолты при отсутствии данных и битом JSON', () => {
    expect(parseSettings(null)).toEqual({
      allowFivesForLegs: false,
      soundEnabled: true,
      speechEnabled: false,
      curve: 'linear',
      timeCapMinutes: 20,
      theme: 'system',
      muscleDetailPreset: 'full',
    });
    expect(parseSettings('broken')).toEqual(parseSettings(null));
  });

  it('сохраняет и загружает настройки', () => {
    const storage = fakeStorage();
    saveSettings(storage, {
      allowFivesForLegs: true,
      soundEnabled: false,
      speechEnabled: true,
      curve: 'hyperbolic',
      timeCapMinutes: 30,
      theme: 'dark',
      muscleDetailPreset: 'main',
    });
    expect(loadSettings(storage)).toEqual({
      allowFivesForLegs: true,
      soundEnabled: false,
      speechEnabled: true,
      curve: 'hyperbolic',
      timeCapMinutes: 30,
      theme: 'dark',
      muscleDetailPreset: 'main',
    });
  });
});

describe('программы конструктора', () => {
  const program: WorkoutProgram = {
    id: 'p1',
    name: 'Моя программа',
    template: 'bodyweight',
    blocks: [
      {
        id: 'b1',
        exercise: {
          id: 'push-ups',
          name: 'Отжимания от пола',
          type: 'bodyweight',
          muscleFactors: { chest: 1 },
        },
        series: { completedSets: 5, targetReps: 5, tailReps: 0, cadenceSec: 120 },
        timeCapMinutes: 20,
      },
    ],
  };

  it('сохраняет и загружает программы', () => {
    const storage = fakeStorage();
    savePrograms(storage, [program]);
    expect(loadPrograms(storage)).toEqual([program]);
  });

  it('битый JSON и невалидные записи дают пустой список', () => {
    expect(parsePrograms('{broken')).toEqual([]);
    expect(parsePrograms('{"x":1}')).toEqual([]);
    expect(parsePrograms(JSON.stringify([{ id: 1 }, null, program])).map((p) => p.id)).toEqual(['p1']);
  });
});

describe('кастомные упражнения', () => {
  const exercise: Exercise = {
    id: 'c1',
    name: 'Моё упражнение',
    type: 'element',
    muscleFactors: { quads: 1 },
    isLegs: true,
  };

  it('сохраняет и загружает кастомные упражнения', () => {
    const storage = fakeStorage();
    saveCustomExercises(storage, [exercise]);
    expect(loadCustomExercises(storage)).toEqual([exercise]);
  });

  it('отфильтровывает невалидные записи', () => {
    expect(parseCustomExercises(JSON.stringify([{ id: 'x' }, exercise])).map((e) => e.id)).toEqual(['c1']);
    expect(parseCustomExercises('broken')).toEqual([]);
  });
});

describe('новые поля настроек', () => {
  it('ограничивает timeCapMinutes диапазоном 1..240', () => {
    expect(parseSettings(JSON.stringify({ timeCapMinutes: 999 })).timeCapMinutes).toBe(240);
    expect(parseSettings(JSON.stringify({ timeCapMinutes: 0 })).timeCapMinutes).toBe(1);
    expect(parseSettings(JSON.stringify({ timeCapMinutes: 'x' })).timeCapMinutes).toBe(20);
  });

  it('отбрасывает невалидные тему и пресет мышц', () => {
    const parsed = parseSettings(JSON.stringify({ theme: 'rainbow', muscleDetailPreset: 'all' }));
    expect(parsed.theme).toBe('system');
    expect(parsed.muscleDetailPreset).toBe('full');
  });
});
