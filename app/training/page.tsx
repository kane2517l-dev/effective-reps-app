import type { Metadata } from "next";
import TrainingScreen from "./TrainingScreen";

export const metadata: Metadata = {
  title: "Тренировка — Метод эффективных повторений",
  description:
    "Таймер от старта до старта, карточка текущего подхода, разбор расчёта эффективных повторений и сохранение серии на устройстве.",
};

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function TrainingPage({
  searchParams,
}: {
  searchParams: Promise<{
    exerciseId?: string | string[];
    cadenceSec?: string | string[];
    targetReps?: string | string[];
    timeCapMinutes?: string | string[];
    blocks?: string | string[];
    blockIndex?: string | string[];
    intensityLabel?: string | string[];
  }>;
}) {
  const params = await searchParams;
  return (
    <TrainingScreen
      initialExerciseId={firstValue(params.exerciseId)}
      initialCadenceSec={firstValue(params.cadenceSec)}
      initialTargetReps={firstValue(params.targetReps)}
      initialTimeCapMinutes={firstValue(params.timeCapMinutes)}
      initialBlocks={firstValue(params.blocks)}
      initialBlockIndex={firstValue(params.blockIndex)}
      initialIntensityLabel={firstValue(params.intensityLabel)}
    />
  );
}
