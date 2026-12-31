import type { Metadata } from "next";
import BuilderScreen from "./BuilderScreen";

export const metadata: Metadata = {
  title: "Конструктор — Метод эффективных повторений",
  description:
    "Визуальный конструктор программ тренировок: шаблоны, свои упражнения, строка серии «7 × 5 + 3 · 120 сек» и запуск в тренировке.",
};

export default function BuilderPage() {
  return <BuilderScreen />;
}
