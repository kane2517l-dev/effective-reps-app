"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  DEFAULT_CADENCE_SEC,
  DEFAULT_TIME_CAP_MINUTES,
  BASE_EFFECTIVE_REPS_CAP,
  collectWarnings,
  formatSetSeries,
  parseSetSeries,
  type Exercise,
  type ExerciseType,
  type MuscleGroup,
  type SetSeries,
  type WorkoutBlock,
  type WorkoutProgram,
} from "@/lib/ereps";
import {
  EXERCISE_PRESETS,
  MUSCLE_GROUP_LABELS_RU,
  PROGRAM_TEMPLATES,
  cloneWorkoutProgram,
} from "@/lib/presets";
import {
  CUSTOM_EXERCISES_STORAGE_KEY,
  PROGRAMS_STORAGE_KEY,
  getDefaultStorage,
  parseCustomExercises,
  parsePrograms,
  saveCustomExercises,
  savePrograms,
} from "@/lib/storage";
import {
  notifyLocalStorageChanged,
  useLocalStorageRawValue,
} from "@/lib/useLocalStorageRawValue";

const EXERCISE_TYPE_LABELS_RU: Record<ExerciseType, string> = {
  bodyweight: "Свой вес",
  "external-load": "Отягощение",
  element: "Элемент",
};

const PROGRAM_TEMPLATE_LABELS_RU: Record<
  NonNullable<WorkoutProgram["template"]>,
  string
> = {
  bodyweight: "Свой вес",
  gym: "Зал",
  "numeric-method": "Числовой метод",
};

interface TemplateCategoryBadge {
  label: string;
  className: string;
}

/** Спокойная цветовая кодировка только категории шаблона; фон карточки остаётся нейтральным. */
function getTemplateCategory(template: WorkoutProgram): TemplateCategoryBadge {
  if (template.template === "gym") {
    return {
      label: "Зал",
      className:
        "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-900 dark:bg-sky-950/50 dark:text-sky-200",
    };
  }
  if (template.blocks.some((block) => block.exercise.isLegs)) {
    return {
      label: "Ноги",
      className:
        "border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-900 dark:bg-violet-950/50 dark:text-violet-200",
    };
  }
  if (template.template === "numeric-method") {
    return {
      label: PROGRAM_TEMPLATE_LABELS_RU["numeric-method"],
      className:
        "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200",
    };
  }
  if (template.template) {
    return {
      label: PROGRAM_TEMPLATE_LABELS_RU[template.template],
      className:
        "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200",
    };
  }
  return {
    label: "Без шаблона",
    className:
      "border-zinc-300 bg-zinc-50 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200",
  };
}

/** Пояснения к шаблонам скрыты по умолчанию и открываются кнопкой «Описание». */
function getTemplateDescription(template: WorkoutProgram): string | null {
  if (template.id === "template-fbi-minimal") {
    return "Это пример сессии из одного блока (акцент на ноги). Для тренировки всего тела добавьте блоки в копию программы или переключайте упражнения прямо на экране «Тренировка».";
  }
  if (template.id === "template-legs-balance") {
    return "Пара для баланса ног: присед развивает квадрицепс и ягодицы, обратные скандинавские догружают квадрицепс и включают бицепс бедра — передняя и задняя поверхность работают вместе.";
  }
  if (
    ["template-upper-base", "template-upper-split", "template-gym"].includes(
      template.id,
    )
  ) {
    return "После основных блоков по желанию — добивка рук: сгибания на бицепс и разгибания на трицепс коротко, почти до отказа, одной мышцей.";
  }
  return null;
}

/** Строка блока в карточках: имя упражнения и чипы серией идут одной аккуратной группой без «рваных» переносов. */
function BlockSummaryRow({ block }: { block: WorkoutBlock }) {
  return (
    <li className="flex flex-wrap items-baseline gap-x-1.5 gap-y-1">
      <span className="min-w-0">{block.exercise.name}</span>
      <span className="inline-flex shrink-0 items-center gap-1">
        <span className="shrink-0 rounded-md bg-zinc-100 px-1.5 py-0.5 font-mono text-xs whitespace-nowrap tabular-nums dark:bg-zinc-800">
          {formatSetSeries(block.series)}
        </span>
        {block.intensityLabel ? (
          <span className="shrink-0 rounded-md bg-emerald-50 px-1.5 py-0.5 text-xs font-medium whitespace-nowrap text-emerald-800 tabular-nums dark:bg-emerald-950/60 dark:text-emerald-200">
            {block.intensityLabel}
          </span>
        ) : null}
      </span>
    </li>
  );
}

function createId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function trainingUrl(
  block: WorkoutBlock,
  programBlocks?: readonly WorkoutBlock[],
  blockIndex = 0,
): string {
  const params = new URLSearchParams({
    exerciseId: block.exercise.id,
    cadenceSec: String(block.series.cadenceSec),
    targetReps: String(block.series.targetReps),
    timeCapMinutes: String(block.timeCapMinutes ?? DEFAULT_TIME_CAP_MINUTES),
  });
  if (block.intensityLabel) {
    params.set("intensityLabel", block.intensityLabel);
  }
  if (programBlocks && programBlocks.length > 1) {
    params.set("blockIndex", String(Math.min(blockIndex, programBlocks.length - 1)));
    params.set(
      "blocks",
      programBlocks
        .map((item) =>
          [
            encodeURIComponent(item.exercise.id),
            item.series.cadenceSec,
            item.series.targetReps,
            item.series.tailReps,
            item.timeCapMinutes ?? DEFAULT_TIME_CAP_MINUTES,
            encodeURIComponent(item.intensityLabel ?? ""),
          ].join("|"),
        )
        .join(","),
    );
  }
  return `/training?${params.toString()}`;
}

const inputClassName =
  "min-h-11 rounded-xl border border-zinc-300 bg-white px-3 text-base dark:border-zinc-700 dark:bg-zinc-950";
const labelClassName =
  "block text-xs font-medium tracking-wide text-zinc-500 uppercase dark:text-zinc-400";

interface BlockEditorProps {
  block: WorkoutBlock;
  exercises: readonly Exercise[];
  allowFivesForLegs: boolean;
  programBlocks?: readonly WorkoutBlock[];
  blockIndex?: number;
  onChange: (nextBlock: WorkoutBlock) => void;
  onDelete: () => void;
}

function BlockEditor({
  block,
  exercises,
  allowFivesForLegs,
  programBlocks,
  blockIndex = 0,
  onChange,
  onDelete,
}: BlockEditorProps) {
  const [dslText, setDslText] = useState(() => formatSetSeries(block.series));
  const [dslError, setDslError] = useState<string | null>(null);

  const warnings = collectWarnings(block.series, block.exercise, { allowFivesForLegs });
  const exerciseKnown = exercises.some((item) => item.id === block.exercise.id);

  function applySeries(nextSeries: SetSeries) {
    onChange({ ...block, series: nextSeries });
    setDslText(formatSetSeries(nextSeries));
    setDslError(null);
  }

  function handleDslChange(value: string) {
    setDslText(value);
    if (!value.trim()) {
      setDslError("Введите строку вида 7 × 5 + 3 · 120 сек");
      return;
    }
    try {
      const parsed = parseSetSeries(value);
      onChange({ ...block, series: parsed });
      setDslError(null);
    } catch {
      setDslError("Не удалось разобрать строку. Формат: 7 × 5 + 3 · 120 сек");
    }
  }

  function handleSeriesNumber(
    field: "completedSets" | "targetReps" | "tailReps" | "cadenceSec",
    rawValue: string,
    min: number,
    max: number,
  ) {
    const value = Number.parseInt(rawValue, 10);
    if (Number.isNaN(value)) return;
    applySeries({ ...block.series, [field]: clamp(value, min, max) });
  }

  function handleTimeCap(rawValue: string) {
    const value = Number.parseInt(rawValue, 10);
    if (Number.isNaN(value)) return;
    onChange({ ...block, timeCapMinutes: clamp(value, 1, 240) });
  }

  return (
    <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-5 dark:border-zinc-800 dark:bg-zinc-950">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <label htmlFor={`exercise-${block.id}`} className={labelClassName}>
            Упражнение
          </label>
          <select
            id={`exercise-${block.id}`}
            value={block.exercise.id}
            onChange={(event) => {
              const nextExercise = exercises.find((item) => item.id === event.target.value);
              if (nextExercise) onChange({ ...block, exercise: nextExercise });
            }}
            className={`mt-1 w-full ${inputClassName}`}
          >
            {!exerciseKnown ? (
              <option value={block.exercise.id}>{block.exercise.name} (своё)</option>
            ) : null}
            {exercises.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          onClick={onDelete}
          className="min-h-11 rounded-xl bg-zinc-200 px-3 text-sm font-medium hover:bg-zinc-300 dark:bg-zinc-800 dark:hover:bg-zinc-700"
        >
          Удалить блок
        </button>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div>
          <label htmlFor={`sets-${block.id}`} className={labelClassName}>
            Подходов
          </label>
          <input
            id={`sets-${block.id}`}
            type="number"
            inputMode="numeric"
            min={1}
            max={100}
            value={block.series.completedSets}
            onChange={(event) => handleSeriesNumber("completedSets", event.target.value, 1, 100)}
            className={`mt-1 w-full text-center tabular-nums ${inputClassName}`}
          />
        </div>
        <div>
          <label htmlFor={`target-${block.id}`} className={labelClassName}>
            Цель, повторений
          </label>
          <input
            id={`target-${block.id}`}
            type="number"
            inputMode="numeric"
            min={1}
            max={20}
            value={block.series.targetReps}
            onChange={(event) => handleSeriesNumber("targetReps", event.target.value, 1, 20)}
            className={`mt-1 w-full text-center tabular-nums ${inputClassName}`}
          />
          <div className="mt-1.5 flex gap-1" role="group" aria-label="Быстрый выбор цели">
            {[5, 6, 8, 10].map((preset) => (
              <button
                key={preset}
                type="button"
                aria-pressed={block.series.targetReps === preset}
                onClick={() => applySeries({ ...block.series, targetReps: preset })}
                className={`min-h-8 flex-1 rounded-lg px-1 text-xs font-medium tabular-nums transition ${
                  block.series.targetReps === preset
                    ? "bg-emerald-600 text-white"
                    : "bg-zinc-200 text-zinc-700 hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label htmlFor={`tail-${block.id}`} className={labelClassName}>
            Хвост
          </label>
          <input
            id={`tail-${block.id}`}
            type="number"
            inputMode="numeric"
            min={0}
            max={50}
            value={block.series.tailReps}
            onChange={(event) => handleSeriesNumber("tailReps", event.target.value, 0, 50)}
            className={`mt-1 w-full text-center tabular-nums ${inputClassName}`}
          />
        </div>
        <div>
          <label htmlFor={`cadence-${block.id}`} className={labelClassName}>
            Интервал, сек
          </label>
          <input
            id={`cadence-${block.id}`}
            type="number"
            inputMode="numeric"
            min={20}
            step={5}
            value={block.series.cadenceSec}
            onChange={(event) => handleSeriesNumber("cadenceSec", event.target.value, 5, 600)}
            className={`mt-1 w-full text-center tabular-nums ${inputClassName}`}
          />
        </div>
        <div>
          <label htmlFor={`timecap-${block.id}`} className={labelClassName}>
            Лимит, мин
          </label>
          <input
            id={`timecap-${block.id}`}
            type="number"
            inputMode="numeric"
            min={1}
            max={240}
            value={block.timeCapMinutes ?? DEFAULT_TIME_CAP_MINUTES}
            onChange={(event) => handleTimeCap(event.target.value)}
            className={`mt-1 w-full text-center tabular-nums ${inputClassName}`}
          />
        </div>
      </div>

      <p className="mt-2 text-xs leading-5 text-zinc-500 dark:text-zinc-400">
        Интервал считается от старта до старта.{" "}
        <Link href="/help#timer" className="font-medium underline">
          Как это работает?
        </Link>
      </p>

      <div className="mt-3">
        <label htmlFor={`dsl-${block.id}`} className={labelClassName}>
          Строка серии
        </label>
        <input
          id={`dsl-${block.id}`}
          type="text"
          value={dslText}
          onChange={(event) => handleDslChange(event.target.value)}
          onBlur={() => setDslText(formatSetSeries(block.series))}
          placeholder="7 × 5 + 3 · 120 сек"
          className={`mt-1 w-full font-mono tabular-nums ${inputClassName}`}
        />
        {dslError ? (
          <p className="mt-1 text-sm text-red-600 dark:text-red-400">{dslError}</p>
        ) : (
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            При вводе вида «7 × 5 + 3 · 120 сек» блок обновится автоматически.
          </p>
        )}
      </div>

      <div className="mt-3">
        <label htmlFor={`intensity-${block.id}`} className={labelClassName}>
          Интенсивность (необязательно)
        </label>
        <input
          id={`intensity-${block.id}`}
          type="text"
          value={block.intensityLabel ?? ""}
          onChange={(event) =>
            onChange({
              ...block,
              intensityLabel: event.target.value || undefined,
            })
          }
          placeholder="56 см · 32 см · 16 кг"
          className={`mt-1 w-full ${inputClassName}`}
        />
        <p className="mt-1 text-xs leading-5 text-zinc-500 dark:text-zinc-400">
          Числовая сложность: показывается на тренировке и в динамике матрицы, только
          если заполнено.
        </p>
      </div>

      {warnings.length > 0 ? (
        <ul className="mt-3 list-disc space-y-1 rounded-xl border border-amber-300 bg-amber-50 p-3 pl-8 text-sm leading-6 text-amber-800 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
          {warnings.map((warning) => (
            <li key={warning.code}>{warning.message}</li>
          ))}
        </ul>
      ) : null}

      <Link
        href={trainingUrl(block, programBlocks, blockIndex)}
        className="mt-3 inline-flex min-h-12 items-center justify-center rounded-xl bg-emerald-600 px-5 text-base font-semibold text-white transition hover:bg-emerald-500"
      >
        Запустить в тренировке
      </Link>
    </div>
  );
}

export default function BuilderScreen() {
  const programsRaw = useLocalStorageRawValue(PROGRAMS_STORAGE_KEY);
  const userPrograms = useMemo(() => parsePrograms(programsRaw), [programsRaw]);
  const customRaw = useLocalStorageRawValue(CUSTOM_EXERCISES_STORAGE_KEY);
  const customExercises = useMemo(() => parseCustomExercises(customRaw), [customRaw]);
  const allExercises = useMemo(
    () => [...EXERCISE_PRESETS, ...customExercises],
    [customExercises],
  );

  const [selectedProgramId, setSelectedProgramId] = useState<string | null>(null);
  const [allowFivesForLegs, setAllowFivesForLegs] = useState(false);
  const [showBeginnerHint, setShowBeginnerHint] = useState(false);
  const [openTemplateDescriptionId, setOpenTemplateDescriptionId] = useState<string | null>(
    null,
  );

  // Форма нового упражнения
  const [customName, setCustomName] = useState("");
  const [customType, setCustomType] = useState<ExerciseType>("bodyweight");
  const [customIsLegs, setCustomIsLegs] = useState(false);
  const [customCoeffs, setCustomCoeffs] = useState<Record<MuscleGroup, string>>(() =>
    Object.fromEntries(
      (Object.keys(MUSCLE_GROUP_LABELS_RU) as MuscleGroup[]).map((group) => [group, ""]),
    ) as Record<MuscleGroup, string>,
  );
  const [customError, setCustomError] = useState<string | null>(null);
  const [customSaved, setCustomSaved] = useState(false);

  function persistPrograms(nextPrograms: WorkoutProgram[]) {
    const storage = getDefaultStorage();
    if (!storage) return;
    savePrograms(storage, nextPrograms);
    notifyLocalStorageChanged();
  }

  function persistCustomExercises(nextExercises: Exercise[]) {
    const storage = getDefaultStorage();
    if (!storage) return;
    saveCustomExercises(storage, nextExercises);
    notifyLocalStorageChanged();
  }

  function updateProgram(
    programId: string,
    updater: (program: WorkoutProgram) => WorkoutProgram,
  ) {
    persistPrograms(userPrograms.map((program) => (program.id === programId ? updater(program) : program)));
  }

  function createProgram() {
    const program: WorkoutProgram = {
      id: createId(),
      name: "Новая программа",
      template: "bodyweight",
      blocks: [],
    };
    persistPrograms([program, ...userPrograms]);
    setSelectedProgramId(program.id);
  }

  function applyTemplate(template: WorkoutProgram) {
    const copy = cloneWorkoutProgram(template);
    copy.name = `${template.name} — копия`;
    persistPrograms([copy, ...userPrograms]);
    setSelectedProgramId(copy.id);
  }

  function deleteProgram(programId: string) {
    if (!window.confirm("Удалить программу?")) return;
    persistPrograms(userPrograms.filter((program) => program.id !== programId));
    if (selectedProgramId === programId) setSelectedProgramId(null);
  }

  function addBlock(program: WorkoutProgram) {
    const defaultExercise =
      allExercises.find((item) => item.id === "push-ups") ?? allExercises[0];
    const block: WorkoutBlock = {
      id: createId(),
      exercise: defaultExercise,
      series: {
        completedSets: 5,
        targetReps: BASE_EFFECTIVE_REPS_CAP,
        tailReps: 0,
        cadenceSec: DEFAULT_CADENCE_SEC,
      },
      timeCapMinutes: DEFAULT_TIME_CAP_MINUTES,
    };
    updateProgram(program.id, (current) => ({ ...current, blocks: [...current.blocks, block] }));
  }

  function saveCustomExercise() {
    const name = customName.trim();
    if (!name) {
      setCustomError("Укажите название упражнения.");
      setCustomSaved(false);
      return;
    }
    const muscleFactors: Exercise["muscleFactors"] = {};
    for (const group of Object.keys(MUSCLE_GROUP_LABELS_RU) as MuscleGroup[]) {
      const value = Number.parseFloat(customCoeffs[group]);
      if (!Number.isNaN(value) && value > 0) {
        muscleFactors[group] = clamp(value, 0, 2);
      }
    }
    if (Object.keys(muscleFactors).length === 0) {
      setCustomError("Укажите хотя бы один коэффициент мышцы больше 0.");
      setCustomSaved(false);
      return;
    }
    const exercise: Exercise = {
      id: createId(),
      name,
      type: customType,
      muscleFactors,
      isLegs: customIsLegs,
    };
    persistCustomExercises([...customExercises, exercise]);
    setCustomName("");
    setCustomType("bodyweight");
    setCustomIsLegs(false);
    setCustomCoeffs(
      Object.fromEntries(
        (Object.keys(MUSCLE_GROUP_LABELS_RU) as MuscleGroup[]).map((group) => [group, ""]),
      ) as Record<MuscleGroup, string>,
    );
    setCustomError(null);
    setCustomSaved(true);
  }

  function deleteCustomExercise(exerciseId: string) {
    persistCustomExercises(customExercises.filter((item) => item.id !== exerciseId));
  }

  const selectedProgram =
    userPrograms.find((program) => program.id === selectedProgramId) ?? null;

  const firstBlock = (program: WorkoutProgram) => program.blocks[0];

  return (
    <section className="space-y-6 py-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Конструктор</h1>
        <p className="max-w-2xl text-sm leading-6 text-zinc-600 dark:text-zinc-400 sm:text-base">
          Собирайте программы блоками или одной строкой записи вида 7 × 5 + 3 · 120 сек. Программы
          сохраняются на устройстве и сразу доступны на экране «Тренировка». Как читать
          такую запись —{" "}
          <Link
            href="/help#format"
            className="font-medium text-emerald-700 underline dark:text-emerald-400"
          >
            в Справке
          </Link>
          .
        </p>
      </div>

      <div className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-2.5 dark:border-amber-900 dark:bg-amber-950/60">
        <button
          type="button"
          onClick={() => setShowBeginnerHint((prev) => !prev)}
          aria-expanded={showBeginnerHint}
          aria-controls="beginner-hint"
          className="flex min-h-9 w-full items-center justify-between gap-3 text-left"
        >
          <span className="min-w-0 font-medium text-amber-900 dark:text-amber-100">
            Нет пока ни одного чистого повторения?
          </span>
          <span
            aria-hidden="true"
            className={`shrink-0 text-amber-800 transition-transform dark:text-amber-200 ${showBeginnerHint ? "rotate-180" : ""}`}
          >
            ▾
          </span>
        </button>
        {showBeginnerHint ? (
          <p
            id="beginner-hint"
            className="mt-1.5 text-sm leading-6 text-amber-800 dark:text-amber-200"
          >
            Начните с подводящих вариантов: подтягивания — с резинкой, с поддержкой ног
            или прыжком вверх с медленным опусканием; брусья — с упора на коленях;
            отжимания — с колен или от возвышения (дивана, скамьи). Подводящие варианты
            засчитываются как обычные подходы — «пятёрки» придут сами.
          </p>
        ) : null}
      </div>

      {/* Шаблоны */}
      <div>
        <h2 className="text-lg font-semibold">Готовые шаблоны</h2>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {PROGRAM_TEMPLATES.map((template) => {
            const category = getTemplateCategory(template);
            const description = getTemplateDescription(template);
            const isDescriptionOpen = openTemplateDescriptionId === template.id;

            return (
              <article
                key={template.id}
                className="flex h-full flex-col rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 sm:p-5"
              >
                <div className="flex items-center gap-1.5">
                  <span
                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] leading-5 font-medium ${category.className}`}
                  >
                    {category.label}
                  </span>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">
                    блоков: {template.blocks.length}
                  </span>
                  {description ? (
                    <button
                      type="button"
                      onClick={() =>
                        setOpenTemplateDescriptionId(
                          isDescriptionOpen ? null : template.id,
                        )
                      }
                      aria-expanded={isDescriptionOpen}
                      aria-controls={`template-description-${template.id}`}
                      className="ml-auto inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full border border-zinc-300 px-2.5 text-xs font-medium text-zinc-600 transition hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    >
                      Описание
                      <span
                        aria-hidden="true"
                        className={`transition-transform ${isDescriptionOpen ? "rotate-180" : ""}`}
                      >
                        ▾
                      </span>
                    </button>
                  ) : null}
                </div>
                <h3 className="mt-2 leading-snug font-semibold">{template.name}</h3>
                {description && isDescriptionOpen ? (
                  <p
                    id={`template-description-${template.id}`}
                    className="mt-2 rounded-xl bg-zinc-50 p-3 text-sm leading-6 text-zinc-600 dark:bg-zinc-800/70 dark:text-zinc-300"
                  >
                    {description}
                  </p>
                ) : null}
                <ul className="mt-2.5 flex-1 space-y-1.5 pb-3 text-sm text-zinc-700 dark:text-zinc-200">
                  {template.blocks.map((block) => (
                    <BlockSummaryRow key={block.id} block={block} />
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() => applyTemplate(template)}
                  className="mt-auto min-h-11 w-full rounded-xl px-4 text-base font-medium border border-zinc-300 bg-white text-zinc-800 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
                >
                  Использовать как основу
                </button>
              </article>
            );
          })}
        </div>
      </div>

      {/* Мои программы */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Мои программы</h2>
          <button
            type="button"
            onClick={createProgram}
            className="min-h-12 rounded-xl bg-emerald-600 px-5 text-base font-semibold text-white transition hover:bg-emerald-500"
          >
            Создать программу
          </button>
        </div>

        {userPrograms.length === 0 ? (
          <p className="mt-3 rounded-2xl border border-dashed border-zinc-300 p-5 text-sm text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
            Пока нет своих программ. Создайте новую или возьмите готовый шаблон выше.
          </p>
        ) : (
          <div className="mt-3 grid gap-2.5 md:grid-cols-2">
            {userPrograms.map((program) => (
              <article
                key={program.id}
                className="flex h-full flex-col rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 sm:p-5"
              >
                <h3 className="font-semibold">{program.name}</h3>
                <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                  Блоков: {program.blocks.length}
                  {program.template
                    ? ` · ${PROGRAM_TEMPLATE_LABELS_RU[program.template]}`
                    : ""}
                </p>
                <ul className="mt-2 space-y-1.5 text-sm text-zinc-700 dark:text-zinc-200">
                  {program.blocks.map((block) => (
                    <BlockSummaryRow key={block.id} block={block} />
                  ))}
                </ul>
                <div className="mt-auto flex flex-wrap gap-2 pt-4">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedProgramId(
                        selectedProgramId === program.id ? null : program.id,
                      )
                    }
                    aria-expanded={selectedProgramId === program.id}
                    className="min-h-11 rounded-xl px-4 text-sm font-medium border border-zinc-300 bg-white text-zinc-800 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
                  >
                    Редактировать
                  </button>
                  {firstBlock(program) ? (
                    <Link
                      href={trainingUrl(firstBlock(program), program.blocks, 0)}
                      className="inline-flex min-h-11 items-center rounded-xl border border-emerald-300 bg-emerald-50 px-4 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200 dark:hover:bg-emerald-900"
                    >
                      Запустить в тренировке
                    </Link>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => deleteProgram(program.id)}
                    className="min-h-11 rounded-xl bg-zinc-200 px-4 text-sm font-medium hover:bg-zinc-300 dark:bg-zinc-800 dark:hover:bg-zinc-700"
                  >
                    Удалить
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Редактор выбранной программы */}
      {selectedProgram ? (
        <div className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="grid gap-3 sm:grid-cols-[1fr_220px]">
            <div>
              <label htmlFor="program-name" className={labelClassName}>
                Название программы
              </label>
              <input
                id="program-name"
                type="text"
                value={selectedProgram.name}
                onChange={(event) =>
                  updateProgram(selectedProgram.id, (current) => ({
                    ...current,
                    name: event.target.value,
                  }))
                }
                className={`mt-1 w-full ${inputClassName}`}
              />
            </div>
            <div>
              <label htmlFor="program-template" className={labelClassName}>
                Тип программы
              </label>
              <select
                id="program-template"
                value={selectedProgram.template ?? "bodyweight"}
                onChange={(event) =>
                  updateProgram(selectedProgram.id, (current) => ({
                    ...current,
                    template: event.target.value as WorkoutProgram["template"],
                  }))
                }
                className={`mt-1 w-full ${inputClassName}`}
              >
                {(
                  Object.entries(PROGRAM_TEMPLATE_LABELS_RU) as [
                    NonNullable<WorkoutProgram["template"]>,
                    string,
                  ][]
                ).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-sm text-zinc-700 dark:text-zinc-200">
            <input
              type="checkbox"
              checked={allowFivesForLegs}
              onChange={(event) => setAllowFivesForLegs(event.target.checked)}
              className="h-5 w-5 accent-emerald-600"
            />
            Разрешить «пятёрки» для ног
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-semibold">Блоки программы</h3>
            <button
              type="button"
              onClick={() => addBlock(selectedProgram)}
              className="min-h-12 rounded-xl px-5 text-base font-medium border border-zinc-300 bg-white text-zinc-800 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
            >
              Добавить блок
            </button>
          </div>

          {selectedProgram.blocks.length === 0 ? (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Блоков пока нет — нажмите «Добавить блок».
            </p>
          ) : (
            <div className="space-y-3">
              {selectedProgram.blocks.map((block, blockIndex) => (
                <BlockEditor
                  key={block.id}
                  block={block}
                  exercises={allExercises}
                  programBlocks={selectedProgram.blocks}
                  blockIndex={blockIndex}
                  allowFivesForLegs={allowFivesForLegs}
                  onChange={(nextBlock) =>
                    updateProgram(selectedProgram.id, (current) => ({
                      ...current,
                      blocks: current.blocks.map((item) =>
                        item.id === block.id ? nextBlock : item,
                      ),
                    }))
                  }
                  onDelete={() =>
                    updateProgram(selectedProgram.id, (current) => ({
                      ...current,
                      blocks: current.blocks.filter((item) => item.id !== block.id),
                    }))
                  }
                />
              ))}
            </div>
          )}

          {selectedProgram.blocks.length > 0 ? (
            <button
              type="button"
              onClick={() => addBlock(selectedProgram)}
              className="min-h-12 w-full rounded-xl border border-dashed border-emerald-400 px-5 text-base font-semibold text-emerald-700 transition hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300 dark:hover:bg-emerald-950/50 sm:w-auto"
            >
              + Добавить блок
            </button>
          ) : null}

          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Изменения блоков сохраняются автоматически в localStorage.
          </p>
        </div>
      ) : null}

      {/* Свои упражнения */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="text-lg font-semibold">Добавить своё упражнение</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label htmlFor="custom-name" className={labelClassName}>
              Название
            </label>
            <input
              id="custom-name"
              type="text"
              value={customName}
              onChange={(event) => {
                setCustomName(event.target.value);
                setCustomSaved(false);
              }}
              placeholder="Например, Тяга горизонтального блока"
              className={`mt-1 w-full ${inputClassName}`}
            />
          </div>
          <div>
            <label htmlFor="custom-type" className={labelClassName}>
              Тип
            </label>
            <select
              id="custom-type"
              value={customType}
              onChange={(event) => setCustomType(event.target.value as ExerciseType)}
              className={`mt-1 w-full ${inputClassName}`}
            >
              {(
                Object.entries(EXERCISE_TYPE_LABELS_RU) as [ExerciseType, string][]
              ).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm text-zinc-700 dark:text-zinc-200">
          <input
            type="checkbox"
            checked={customIsLegs}
            onChange={(event) => setCustomIsLegs(event.target.checked)}
            className="h-5 w-5 accent-emerald-600"
          />
          Ноги (isLegs)
        </label>

        <p className="mt-4 text-sm font-medium text-zinc-600 dark:text-zinc-300">
          Коэффициенты вклада по мышцам (0 — не учитывается, 0.5 — половина, 1 — основной)
        </p>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {(Object.entries(MUSCLE_GROUP_LABELS_RU) as [MuscleGroup, string][]).map(
            ([group, label]) => (
              <div key={group}>
                <label htmlFor={`coeff-${group}`} className={labelClassName}>
                  {label}
                </label>
                <input
                  id={`coeff-${group}`}
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step={0.5}
                  value={customCoeffs[group]}
                  onChange={(event) =>
                    setCustomCoeffs((prev) => ({ ...prev, [group]: event.target.value }))
                  }
                  placeholder="0"
                  className={`mt-1 w-full text-center tabular-nums ${inputClassName}`}
                />
              </div>
            ),
          )}
        </div>

        {customError ? (
          <p className="mt-3 text-sm font-medium text-red-600 dark:text-red-400">
            {customError}
          </p>
        ) : null}
        {customSaved ? (
          <p className="mt-3 text-sm font-medium text-emerald-700 dark:text-emerald-300">
            Упражнение сохранено и доступно в выборе блоков и на экране «Тренировка».
          </p>
        ) : null}

        <button
          type="button"
          onClick={saveCustomExercise}
          className="mt-4 min-h-12 rounded-xl bg-emerald-600 px-5 text-base font-semibold text-white transition hover:bg-emerald-500"
        >
          Сохранить упражнение
        </button>

        {customExercises.length > 0 ? (
          <div className="mt-5">
            <h3 className="font-medium">Мои упражнения</h3>
            <ul className="mt-2 divide-y divide-zinc-200 dark:divide-zinc-800">
              {customExercises.map((exercise) => (
                <li
                  key={exercise.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
                >
                  <span>
                    <span className="font-medium">{exercise.name}</span>{" "}
                    <span className="text-zinc-500 dark:text-zinc-400">
                      ({EXERCISE_TYPE_LABELS_RU[exercise.type]})
                      {exercise.isLegs ? " · ноги" : ""} ·{" "}
                      {Object.entries(exercise.muscleFactors)
                        .map(([group, factor]) =>
                          `${MUSCLE_GROUP_LABELS_RU[group as MuscleGroup]}: ${factor}`,
                        )
                        .join(", ")}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => deleteCustomExercise(exercise.id)}
                    className="min-h-10 rounded-xl bg-zinc-200 px-3 text-sm font-medium hover:bg-zinc-300 dark:bg-zinc-800 dark:hover:bg-zinc-700"
                  >
                    Удалить
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </section>
  );
}
