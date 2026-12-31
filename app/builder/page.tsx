import Stub from "../components/Stub";

export default function BuilderPage() {
  return (
    <Stub
      title="Конструктор"
      description="Визуальная сборка программы тренировок блоками плюс опциональная текстовая строка-DSL вида 7x5+3@120."
      planned={[
        "Визуальный конструктор блоков (упражнение + серия SetSeries)",
        "Текстовое поле DSL с парсером lib/ereps.ts (parseSetSeries / formatSetSeries)",
        "Шаблоны: свой вес, зал, числовой метод",
        "Неблокирующие предупреждения о cadenceSec < 20 и «пятёрках» для ног",
      ]}
    />
  );
}
