import { describe, expect, it } from 'vitest';
import {
  appendHistory,
  clearHistory,
  loadHistory,
  loadSettings,
  parseHistory,
  parseSettings,
  saveSettings,
  type KeyValueStorage,
  type WorkoutHistoryRecord,
} from './storage';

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
    });
    expect(loadSettings(storage)).toEqual({
      allowFivesForLegs: true,
      soundEnabled: false,
      speechEnabled: true,
      curve: 'hyperbolic',
    });
  });
});
