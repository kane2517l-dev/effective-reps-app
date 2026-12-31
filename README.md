# effective-reps-app

PWA-приложение «Метод эффективных повторений» (eReps): дневник тренировок по
«пятёркам» с офлайн-кэшем и экспортом/импортом JSON/CSV. Авторизации и
серверной БД нет — данные хранятся локально.

## Статус

Текущий шаг: скелет проекта, чистая логика и рабочий экран «Тренировка»
(без бэкенда; данные хранятся локально в `localStorage`).

- Next.js (App Router) + TypeScript + Tailwind CSS (v4).
- `lib/ereps.ts` — интерфейсы (`Exercise`, `SetSeries`, `WorkoutProgram`,
  `DailyMetric`, `MuscleGroup`), парсер/форматтер строки `7x5+3@120`,
  расчёт eReps в 3 уровня, подсказки лестницы прогрессии, предупреждения.
- `lib/presets.ts` — дефолтные упражнения (подтягивания, отжимания, брусья,
  ФБР-приседания); `lib/storage.ts` — история тренировок и настройки в
  `localStorage`.
- Экран «Тренировка» (`/training`): таймер start-to-start с интервалом
  `cadenceSec`, звуковые подсказки (Web Audio beep за 3/2/1 сек и на старте,
  опционально Web Speech), карточка подхода (+5, хвост/отказ, читинг, откат),
  разбор расчёта eReps, предупреждения и подсказка `suggestNextStep()`,
  сохранение серии в историю.
- Остальные разделы — страницы-заглушки: «Конструктор» (`/builder`),
  «Матрица прогресса» (`/matrix`), «Настройки» (`/settings`).
  Корень `/` перенаправляет на `/training`.

Спецификация: [docs/spec.md](docs/spec.md), [docs/formulas.md](docs/formulas.md),
[docs/ui-screens.md](docs/ui-screens.md).

## Команды

```bash
npm install
npm run dev        # дев-сервер
npm run build      # production-сборка
npm test           # unit-тесты (Vitest)
npm run typecheck  # tsc --noEmit
npm run lint       # ESLint
```
