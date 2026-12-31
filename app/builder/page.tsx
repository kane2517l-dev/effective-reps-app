import type { Metadata } from "next";
import BuilderScreen from "./BuilderScreen";

export const metadata: Metadata = {
  title: "Конструктор — Метод эффективных повторений",
  description:
    "Визуальный конструктор программ тренировок: шаблоны, свои упражнения, строка-DSL 7x5+3@120 и запуск в тренировке.",
};

export default function BuilderPage() {
  return <BuilderScreen />;
}
