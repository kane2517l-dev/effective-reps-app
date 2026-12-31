import {
  formatSetSeries,
  type Exercise,
  type MuscleGroup,
  type SeriesCurve,
  type WorkoutProgram,
} from './ereps';
import {
  parseCustomExercises,
  parseHistory,
  parsePrograms,
  type WorkoutHistoryRecord,
  type RecordedSet,
} from './storage';
import { MUSCLE_ORDER } from './matrix';

/**
 * Экспорт/импорт локальных данных (история, программы, упражнения).
 * Импорт валидирует каждую запись существующими парсерами из lib/storage.ts
 * и сливается с хранилищем без затирания валидных данных битыми.
 */

export interface BackupData {
  version: 1;
  exportedAt: string;
  history: WorkoutHistoryRecord[];
  programs: WorkoutProgram[];
  customExercises: Exercise[];
}

export interface BackupPayload {
  history: WorkoutHistoryRecord[];
  programs: WorkoutProgram[];
  customExercises: Exercise[];
}

export interface ParsedBackup {
  backup: BackupData;
  errors: string[];
  /** Сколько записей отброшено валидацией. */
  skipped: number;
}

export interface MergeStats {
  historyAdded: number;
  historySkippedExisting: number;
  programsAdded: number;
  programsUpdated: number;
  customAdded: number;
  customUpdated: number;
}

function createId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function buildBackup(payload: BackupPayload, exportedAt: string): BackupData {
  return {
    version: 1,
    exportedAt,
    history: payload.history,
    programs: payload.programs,
    customExercises: payload.customExercises,
  };
}

export function backupToJson(backup: BackupData): string {
  return JSON.stringify(backup, null, 2);
}

/**
 * Разбор JSON-резервной копии. Поддерживается также простой массив записей
 * истории (текст, начинающийся с '['). Битые записи отбрасываются парсерами
 * из storage.ts и учитываются в skipped.
 */
export function parseBackupJson(text: string): ParsedBackup {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('Некорректный JSON: не удалось прочитать файл резервной копии.');
  }

  const errors: string[] = [];
  let skipped = 0;

  const validateArray = <T,>(
    value: unknown,
    parser: (raw: string | null) => T[],
    fieldLabel: string,
  ): T[] => {
    if (value === undefined) return [];
    if (!Array.isArray(value)) {
      errors.push(`Поле «${fieldLabel}» не является массивом и было пропущено.`);
      return [];
    }
    const parsed = parser(JSON.stringify(value));
    skipped += value.length - parsed.length;
    return parsed;
  };

  if (Array.isArray(raw)) {
    const history = parseHistory(JSON.stringify(raw));
    return {
      backup: {
        version: 1,
        exportedAt: new Date(0).toISOString(),
        history,
        programs: [],
        customExercises: [],
      },
      errors,
      skipped: raw.length - history.length,
    };
  }

  if (typeof raw !== 'object' || raw === null) {
    throw new Error('Резервная копия должна быть объектом или массивом записей истории.');
  }

  const source = raw as Record<string, unknown>;
  const history = validateArray(source.history, parseHistory, 'history');
  const programs = validateArray(source.programs, parsePrograms, 'programs');
  const customExercises = validateArray(
    source.customExercises,
    parseCustomExercises,
    'customExercises',
  );

  return {
    backup: {
      version: 1,
      exportedAt:
        typeof source.exportedAt === 'string'
          ? source.exportedAt
          : new Date(0).toISOString(),
      history,
      programs,
      customExercises,
    },
    errors,
    skipped,
  };
}

/**
 * Слияние импорта с существующими данными:
 * история — только новые id; программы и упражнения — по id (импорт обновляет).
 */
export function mergeBackup(
  existing: BackupPayload,
  imported: BackupPayload,
): { merged: BackupPayload; stats: MergeStats } {
  const historyIds = new Set(existing.history.map((record) => record.id));
  const historyAddedRecords = imported.history.filter(
    (record) => !historyIds.has(record.id),
  );
  const mergedHistory = [...existing.history, ...historyAddedRecords];

  const programsById = new Map(existing.programs.map((p) => [p.id, p]));
  let programsAdded = 0;
  let programsUpdated = 0;
  for (const program of imported.programs) {
    if (programsById.has(program.id)) programsUpdated += 1;
    else programsAdded += 1;
    programsById.set(program.id, program);
  }

  const customById = new Map(existing.customExercises.map((e) => [e.id, e]));
  let customAdded = 0;
  let customUpdated = 0;
  for (const exercise of imported.customExercises) {
    if (customById.has(exercise.id)) customUpdated += 1;
    else customAdded += 1;
    customById.set(exercise.id, exercise);
  }

  return {
    merged: {
      history: mergedHistory,
      programs: [...programsById.values()],
      customExercises: [...customById.values()],
    },
    stats: {
      historyAdded: historyAddedRecords.length,
      historySkippedExisting: imported.history.length - historyAddedRecords.length,
      programsAdded,
      programsUpdated,
      customAdded,
      customUpdated,
    },
  };
}

// ---------------------------------------------------------------------------
// CSV (история тренировок — плоская таблица)

function csvEscape(value: string | number): string {
  const text = String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Разбор CSV с поддержкой кавычек, удвоенных кавычек и переносов в полях. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n') {
      row.push(field);
      field = '';
      rows.push(row);
      row = [];
    } else if (char !== '\r') {
      field += char;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

export function historyToCsv(records: readonly WorkoutHistoryRecord[]): string {
  const muscles = MUSCLE_ORDER.filter((muscle) =>
    records.some((record) => (record.result.muscleEReps[muscle] ?? 0) > 0),
  );
  const headers = [
    'id',
    'savedAt',
    'exerciseId',
    'exerciseName',
    'completedSets',
    'targetReps',
    'tailReps',
    'cadenceSec',
    'curve',
    'series',
    'baseEReps',
    'seriesEReps',
    ...muscles.map((muscle) => `muscle_${muscle}`),
  ];

  const lines = [headers.map(csvEscape).join(',')];
  for (const record of records) {
    const values: (string | number)[] = [
      record.id,
      record.savedAt,
      record.exerciseId,
      record.exerciseName,
      record.series.completedSets,
      record.series.targetReps,
      record.series.tailReps,
      record.series.cadenceSec,
      record.curve,
      formatSetSeries(record.series),
      record.result.baseEReps,
      record.result.seriesEReps,
      ...muscles.map((muscle) => record.result.muscleEReps[muscle] ?? 0),
    ];
    lines.push(values.map(csvEscape).join(','));
  }
  return lines.join('\n');
}

export interface ParsedHistoryCsv {
  records: WorkoutHistoryRecord[];
  skipped: number;
}

function parseIntCell(value: string | undefined): number {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isNaN(parsed) ? -1 : parsed;
}

function parseFloatCell(value: string | undefined): number {
  const parsed = Number.parseFloat(value ?? '');
  return Number.isNaN(parsed) ? 0 : parsed;
}

/**
 * Импорт истории из CSV (формат historyToCsv). Строки с некорректными
 * обязательными полями пропускаются и учитываются в skipped.
 * Восстанавливаются серия и вклады мышц; флаг «читинг» не восстанавливается.
 */
export function parseHistoryCsv(text: string): ParsedHistoryCsv {
  const rows = parseCsv(text);
  if (rows.length === 0) {
    throw new Error('CSV-файл пуст.');
  }
  const headers = rows[0].map((header) => header.trim());
  const required = [
    'savedAt',
    'exerciseId',
    'completedSets',
    'targetReps',
    'tailReps',
    'cadenceSec',
  ];
  for (const name of required) {
    if (!headers.includes(name)) {
      throw new Error(`В CSV нет обязательной колонки «${name}».`);
    }
  }
  const columnIndex = new Map(headers.map((header, index) => [header, index]));
  const cell = (row: string[], name: string) => {
    const index = columnIndex.get(name);
    return index === undefined ? undefined : row[index];
  };

  const records: WorkoutHistoryRecord[] = [];
  let skipped = 0;

  for (const row of rows.slice(1)) {
    const savedAt = cell(row, 'savedAt')?.trim() ?? '';
    const exerciseId = cell(row, 'exerciseId')?.trim() ?? '';
    const completedSets = parseIntCell(cell(row, 'completedSets'));
    const targetReps = parseIntCell(cell(row, 'targetReps'));
    const tailReps = parseIntCell(cell(row, 'tailReps'));
    const cadenceSec = parseIntCell(cell(row, 'cadenceSec'));
    const savedTime = Date.parse(savedAt);

    if (
      !exerciseId ||
      Number.isNaN(savedTime) ||
      completedSets < 1 ||
      targetReps < 1 ||
      tailReps < 0 ||
      cadenceSec < 0
    ) {
      skipped += 1;
      continue;
    }

    const isoSavedAt = new Date(savedTime).toISOString();
    const sets: RecordedSet[] = [];
    for (let i = 0; i < completedSets; i += 1) {
      sets.push({ reps: targetReps, kind: 'full', cheating: false, at: isoSavedAt });
    }
    if (tailReps > 0) {
      sets.push({ reps: tailReps, kind: 'tail', cheating: false, at: isoSavedAt });
    }

    const muscleEReps: WorkoutHistoryRecord['result']['muscleEReps'] = {};
    for (const muscle of MUSCLE_ORDER) {
      const rawValue = cell(row, `muscle_${muscle}`);
      if (rawValue !== undefined) {
        const value = parseFloatCell(rawValue);
        if (value > 0) muscleEReps[muscle as MuscleGroup] = value;
      }
    }

    const curve: SeriesCurve =
      cell(row, 'curve')?.trim() === 'hyperbolic' ? 'hyperbolic' : 'linear';

    records.push({
      id: cell(row, 'id')?.trim() || createId(),
      savedAt: isoSavedAt,
      exerciseId,
      exerciseName: cell(row, 'exerciseName')?.trim() || exerciseId,
      series: { completedSets, targetReps, tailReps, cadenceSec },
      sets,
      curve,
      result: {
        baseEReps: parseFloatCell(cell(row, 'baseEReps')),
        seriesEReps: parseFloatCell(cell(row, 'seriesEReps')),
        muscleEReps,
      },
      warnings: [],
      suggestion: null,
    });
  }

  return { records, skipped };
}
