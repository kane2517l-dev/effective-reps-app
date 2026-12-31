import type { Exercise } from './ereps';

/** Дефолтные пресеты упражнений для экрана «Тренировка». */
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
    nextVariation: 'ФБР-приседания на одной ноге',
  },
] as const;
