import type { Metadata } from "next";
import MatrixScreen from "./MatrixScreen";

export const metadata: Metadata = {
  title: "Матрица прогресса — Метод эффективных повторений",
  description:
    "Теплокарта eReps по неделям и мышечным группам, динамика по упражнениям, экспорт и импорт истории в JSON/CSV.",
};

export default function MatrixPage() {
  return <MatrixScreen />;
}
