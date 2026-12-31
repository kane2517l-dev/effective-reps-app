import type { Exercise, MuscleGroup, SetSeries, WorkoutProgram } from './ereps';

/** Дефолтные пресеты упражнений для экранов «Тренировка» и «Конструктор». */
export const EXERCISE_PRESETS: readonly Exercise[] = [
  {
    id: 'pull-ups',
    name: 'Подтягивания',
    type: 'bodyweight',
    muscleFactors: { back: 1, biceps: 0.5, forearms: 0.5 },
    nextVariation: 'Подтягивания с дополнительным весом',
  },
  {
    id: 'push-ups',
    name: 'Отжимания от пола',
    type: 'bodyweight',
    muscleFactors: { chest: 1, triceps: 0.5, shoulders: 0.5 },
    nextVariation: 'Отжимания с хлопком',
  },
  {
    id: 'dips',
    name: 'Брусья',
    type: 'bodyweight',
    muscleFactors: { triceps: 1, chest: 0.5, shoulders: 0.5 },
    nextVariation: 'Брусья с отягощением',
  },
  {
    id: 'fbi-squats',
    name: 'ФБР-приседания',
    type: 'bodyweight',
    muscleFactors: { quads: 1, glutes: 0.5, hamstrings: 0.5 },
    isLegs: true,
    nextVariation: 'ФБР-приседания на одной ноге',
  },
  {
    id: 'reverse-nordic',
    name: 'Обратные скандинавские',
    type: 'bodyweight',
    muscleFactors: { quads: 1, hamstrings: 0.5, glutes: 0.5 },
    isLegs: true,
    nextVariation: 'Обратные скандинавские с отягощением',
  },
  {
    id: 'top-row',
    name: 'Тяга верхнего блока',
    type: 'external-load',
    muscleFactors: { back: 1, biceps: 0.5, traps: 0.5 },
    nextVariation: 'Тяга штанги в наклоне',
  },
] as const;

export const MUSCLE_GROUP_LABELS_RU: Record<MuscleGroup, string> = {
  chest: 'Грудь',
  back: 'Спина',
  shoulders: 'Плечи',
  biceps: 'Бицепс',
  triceps: 'Трицепс',
  forearms: 'Предплечья',
  traps: 'Трапеции',
  core: 'Кор',
  quads: 'Квадрицепс',
  hamstrings: 'Задняя поверхность бедра',
  glutes: 'Ягодицы',
  calves: 'Голени',
};

function presetById(id: string): Exercise {
  const exercise = EXERCISE_PRESETS.find((item) => item.id === id);
  if (!exercise) {
    throw new Error(`Unknown exercise preset: ${id}`);
  }
  return exercise;
}

function templateBlock(
  templateId: string,
  index: number,
  exerciseId: string,
  series: SetSeries,
  timeCapMinutes = 20,
): WorkoutProgram['blocks'][number] {
  return {
    id: `${templateId}-block-${index + 1}`,
    exercise: presetById(exerciseId),
    series,
    timeCapMinutes,
  };
}

/** Готовые шаблоны программ для экрана «Конструктор» (редактируются копиями). */
export const PROGRAM_TEMPLATES: readonly WorkoutProgram[] = [
  {
    id: 'template-upper-base',
    name: 'База верх (подтягивания + отжимания)',
    template: 'bodyweight',
    blocks: [
      templateBlock('template-upper-base', 0, 'pull-ups', {
        completedSets: 5,
        targetReps: 5,
        tailReps: 0,
        cadenceSec: 120,
      }),
      templateBlock('template-upper-base', 1, 'push-ups', {
        completedSets: 5,
        targetReps: 5,
        tailReps: 0,
        cadenceSec: 120,
      }),
    ],
  },
  {
    id: 'template-gym',
    name: 'Зал (брусья + тяга)',
    template: 'gym',
    blocks: [
      templateBlock('template-gym', 0, 'dips', {
        completedSets: 5,
        targetReps: 5,
        tailReps: 0,
        cadenceSec: 120,
      }),
      templateBlock('template-gym', 1, 'top-row', {
        completedSets: 5,
        targetReps: 5,
        tailReps: 0,
        cadenceSec: 120,
      }),
    ],
  },
  {
    id: 'template-legs-balance',
    name: 'Ноги: баланс (присед + обратные скандинавские)',
    template: 'bodyweight',
    blocks: [
      {
        ...templateBlock(
          'template-legs-balance',
          0,
          'fbi-squats',
          { completedSets: 4, targetReps: 5, tailReps: 0, cadenceSec: 90 },
          20,
        ),
        intensityLabel: '56 см',
      },
      templateBlock(
        'template-legs-balance',
        1,
        'reverse-nordic',
        { completedSets: 3, targetReps: 5, tailReps: 0, cadenceSec: 120 },
        20,
      ),
    ],
  },
  {
    id: 'template-upper-split',
    name: 'Верх: сплит (тяга / жим)',
    template: 'bodyweight',
    blocks: [
      templateBlock('template-upper-split', 0, 'top-row', {
        completedSets: 5,
        targetReps: 5,
        tailReps: 0,
        cadenceSec: 120,
      }),
      templateBlock('template-upper-split', 1, 'push-ups', {
        completedSets: 5,
        targetReps: 5,
        tailReps: 0,
        cadenceSec: 120,
      }),
    ],
  },
  {
    id: 'template-fbi-minimal',
    name: 'ФБР-минимализм (20 мин)',
    template: 'numeric-method',
    blocks: [
      templateBlock(
        'template-fbi-minimal',
        0,
        'fbi-squats',
        { completedSets: 4, targetReps: 5, tailReps: 0, cadenceSec: 90 },
        20,
      ),
    ],
  },
] as const;

function createId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

/** Глубокая копия программы/шаблона с новыми id для редактируемой копии. */
export function cloneWorkoutProgram(program: WorkoutProgram): WorkoutProgram {
  const copy = structuredClone(program);
  copy.id = createId();
  copy.blocks = copy.blocks.map((block) => ({ ...block, id: createId() }));
  return copy;
}
