import { describe, expect, it } from 'vitest';
import {
  buildBackup,
  historyToCsv,
  mergeBackup,
  parseBackupJson,
  parseCsv,
  parseHistoryCsv,
} from './backup';
import type { WorkoutHistoryRecord } from './storage';

function makeRecord(id: string): WorkoutHistoryRecord {
  return {
    id,
    savedAt: '2026-12-07T10:00:00.000Z',
    exerciseId: 'push-ups',
    exerciseName: 'Отжимания, от пола',
    intensityLabel: '56 см',
    series: { completedSets: 7, targetReps: 5, tailReps: 3, cadenceSec: 120 },
    sets: [
      { reps: 5, kind: 'full', cheating: false, at: '2026-12-07T10:00:00.000Z' },
      { reps: 3, kind: 'tail', cheating: true, at: '2026-12-07T10:00:00.000Z' },
    ],
    curve: 'linear',
    result: { baseEReps: 3, seriesEReps: 20.5, muscleEReps: { chest: 20.5, triceps: 10.25 } },
    warnings: [],
    suggestion: null,
  };
}

describe('JSON резервная копия', () => {
  it('round-trip: build -> parse сохраняет все секции', () => {
    const backup = buildBackup(
      { history: [makeRecord('a')], programs: [], customExercises: [] },
      '2026-12-31T00:00:00.000Z',
    );
    const parsed = parseBackupJson(JSON.stringify(backup));
    expect(parsed.backup.history).toHaveLength(1);
    expect(parsed.backup.history[0].id).toBe('a');
    expect(parsed.backup.history[0].intensityLabel).toBe('56 см');
    expect(parsed.skipped).toBe(0);
    expect(parsed.errors).toEqual([]);
  });

  it('отбрасывает битые записи и считает skipped', () => {
    const text = JSON.stringify({
      exportedAt: '2026-12-31T00:00:00.000Z',
      history: [makeRecord('ok'), { id: 42 }, null],
      programs: 'not-an-array',
      customExercises: [{ id: 'bad' }],
    });
    const parsed = parseBackupJson(text);
    expect(parsed.backup.history.map((r) => r.id)).toEqual(['ok']);
    expect(parsed.backup.programs).toEqual([]);
    expect(parsed.skipped).toBe(3);
    expect(parsed.errors.length).toBe(1);
  });

  it('принимает простой массив записей истории', () => {
    const parsed = parseBackupJson(JSON.stringify([makeRecord('x'), { nope: true }]));
    expect(parsed.backup.history.map((r) => r.id)).toEqual(['x']);
    expect(parsed.skipped).toBe(1);
  });

  it('бросает ошибку на некорректном JSON', () => {
    expect(() => parseBackupJson('{broken')).toThrow();
    expect(() => parseBackupJson('42')).toThrow();
  });
});

describe('mergeBackup', () => {
  it('история добавляется только по новым id, программы обновляются по id', () => {
    const existing = {
      history: [makeRecord('old')],
      programs: [{ id: 'p1', name: 'Старая', blocks: [] }],
      customExercises: [],
    };
    const imported = {
      history: [makeRecord('old'), makeRecord('new')],
      programs: [
        { id: 'p1', name: 'Новая', blocks: [] },
        { id: 'p2', name: 'Вторая', blocks: [] },
      ],
      customExercises: [],
    };
    const { merged, stats } = mergeBackup(existing, imported);
    expect(merged.history.map((r) => r.id)).toEqual(['old', 'new']);
    expect(merged.programs.map((p) => p.name)).toEqual(['Новая', 'Вторая']);
    expect(stats.historyAdded).toBe(1);
    expect(stats.historySkippedExisting).toBe(1);
    expect(stats.programsUpdated).toBe(1);
    expect(stats.programsAdded).toBe(1);
  });
});

describe('CSV', () => {
  it('parseCsv обрабатывает кавычки, запятые и удвоенные кавычки', () => {
    const rows = parseCsv('a,"b,c","d""e"\n1,2,3');
    expect(rows).toEqual([
      ['a', 'b,c', 'd"e'],
      ['1', '2', '3'],
    ]);
  });

  it('historyToCsv -> parseHistoryCsv восстанавливает запись', () => {
    const csv = historyToCsv([makeRecord('a')]);
    expect(csv).toContain('"Отжимания, от пола"');
    const { records, skipped } = parseHistoryCsv(csv);
    expect(skipped).toBe(0);
    expect(records).toHaveLength(1);
    expect(records[0].id).toBe('a');
    expect(records[0].series).toEqual({
      completedSets: 7,
      targetReps: 5,
      tailReps: 3,
      cadenceSec: 120,
    });
    expect(records[0].result.muscleEReps).toEqual({ chest: 20.5, triceps: 10.25 });
    expect(records[0].sets).toHaveLength(8);
    expect(records[0].sets[7]).toMatchObject({ kind: 'tail', reps: 3 });
  });

  it('пропускает строки с некорректными полями и требует заголовки', () => {
    const csv = [
      'savedAt,exerciseId,completedSets,targetReps,tailReps,cadenceSec',
      '2026-12-07T10:00:00.000Z,push-ups,5,5,0,120',
      'bad-date,push-ups,5,5,0,120',
      '2026-12-07T10:00:00.000Z,,5,5,0,120',
    ].join('\n');
    const { records, skipped } = parseHistoryCsv(csv);
    expect(records).toHaveLength(1);
    expect(skipped).toBe(2);
    expect(() => parseHistoryCsv('a,b\n1,2')).toThrow();
  });
});
