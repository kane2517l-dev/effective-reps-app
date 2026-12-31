# effective-reps-app

PWA-приложение «Метод эффективных повторений» (eReps): дневник тренировок по
«пятёркам» с офлайн-кэшем и экспортом/импортом JSON/CSV. Авторизации и
серверной БД нет — данные хранятся локально.

## Статус

Текущий шаг: скелет проекта и чистая логика (без сложного UI и бэкенда).

- Next.js (App Router) + TypeScript + Tailwind CSS (v4).
- `lib/ereps.ts` — интерфейсы (`Exercise`, `SetSeries`, `WorkoutProgram`,
  `DailyMetric`, `MuscleGroup`), парсер/форматтер строки `7x5+3@120`,
  расчёт eReps в 3 уровня, подсказки лестницы прогрессии, предупреждения.
- Unit-тесты: `lib/ereps.test.ts` (Vitest).
- Каркас навигации с 4 страницами-заглушками: «Тренировка» (`/training`),
  «Конструктор» (`/builder`), «Матрица прогресса» (`/matrix`),
  «Настройки» (`/settings`). Корень `/` перенаправляет на `/training`.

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
