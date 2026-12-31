import type { Metadata } from "next";
import TrainingScreen from "./TrainingScreen";

export const metadata: Metadata = {
  title: "Тренировка — Метод эффективных повторений",
  description:
    "Таймер start-to-start, карточка текущего подхода, разбор расчёта eReps и сохранение серии в localStorage.",
};

export default function TrainingPage() {
  return <TrainingScreen />;
}
