import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Справка — Метод эффективных повторений",
  description:
    "Простым языком: в чём суть «Метода пятёрок», как работает таймер от старта до старта, словарь терминов и разбор записи серии «7 × 5 + 3 · 120 сек».",
};

const sectionTitleClassName = "text-xl font-semibold tracking-tight sm:text-2xl";
const cardClassName =
  "rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900";

const GLOSSARY: { term: string; definition: string }[] = [
  {
    term: "eReps — эффективные повторения",
    definition:
      "Сколько повторений «засчитывается» организму с пользой. Повторения, сделанные в самом начале, пока сил много, дают мало эффекта. Повторения ближе к отказу — самые ценные. Поэтому в подходе из 10 повторений засчитывается не больше 5: остальные просто «разминка» до рабочей зоны.",
  },
  {
    term: "Хвост / Отказ",
    definition:
      "Когда сил хватило не на все 5 повторений последнего подхода, записывается только сделанное: например, «хвост 3» означает, что вы дошли до отказа на третьем повторении. Так серия честно заканчивается, и приложение видит ваш реальный результат.",
  },
  {
    term: "Читинг / неполная амплитуда",
    definition:
      "Подход сделан с помощью инерции, рывка или не до конца (неполная амплитуда). Отметьте это кнопкой «Читинг» — запись останется в истории именно с этой пометкой, и вы сможете отследить технику.",
  },
  {
    term: "Лимит времени (Time Cap)",
    definition:
      "Сколько минут вы готовы потратить на серию или тренировку, например 20 минут. Приложение следит за временем и подсказывает следующий шаг: добавить подход, сократить отдых или усложнить упражнение.",
  },
  {
    term: "Лестница прогрессии",
    definition:
      "Порядок усложнения, когда вы упираетесь в лимит времени: сначала добавляются подходы, потом уменьшается отдых между ними, затем растут повторения в подходе, и только потом — само упражнение становится сложнее.",
  },
  {
    term: "Фракционные подходы (коэффициенты мышц)",
    definition:
      "Упражнение редко нагружает одну мышцу. Например, отжимания сильно нагружают грудь и наполовину — трицепс и плечи. Коэффициент 0.5 означает «наполовину»: половина результата подхода идёт этой мышце. Так приложение строит честную картину нагрузки по всему телу.",
  },
  {
    term: "Правило для ног («пятёрки» для ног)",
    definition:
      "По умолчанию тренировки ног «пятёрками» не рекомендуются: ногам часто нужна другая схема. Приложение мягко напомнит об этом и предложит альтернативу, но не будет блокировать тренировку. Если ваш план это позволяет — включите «Разрешить „пятёрки“ для ног» в настройках.",
  },
];

export default function HelpPage() {
  return (
    <section className="space-y-6 py-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Справка</h1>
        <p className="max-w-2xl text-sm leading-6 text-zinc-600 dark:text-zinc-400 sm:text-base">
          Всё, что нужно знать о методе, — простым языком и без лишних терминов.
        </p>
        <nav aria-label="Разделы справки" className="flex flex-wrap gap-2 pt-1">
          {[
            ["#essence", "Суть метода"],
            ["#timer", "Таймер"],
            ["#format", "Запись серии"],
            ["#glossary", "Словарь терминов"],
            ["#guide", "Как пользоваться"],
          ].map(([href, label]) => (
            <a
              key={href}
              href={href}
              className="rounded-full bg-zinc-200 px-3 py-1.5 text-sm font-medium text-zinc-700 transition hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
            >
              {label}
            </a>
          ))}
        </nav>
      </div>

      <section id="essence" className={`${cardClassName} scroll-mt-6 space-y-3`}>
        <h2 className={sectionTitleClassName}>В чём суть «Метода пятёрок»</h2>
        <p className="leading-7 text-zinc-700 dark:text-zinc-200">
          Главный секрет роста — последние повторения подхода, когда мышцы уже устали и
          каждое следующее повторение даётся с трудом (это называют «ближе к отказу»).
          Именно они дают основной стимул к росту. Повторения «с запасом сил» почти
          бесполезны.
        </p>
        <p className="leading-7 text-zinc-700 dark:text-zinc-200">
          Поэтому метод предлагает короткие подходы — всего по 5 повторений — и короткий
          отдых между ними. Отдых не даёт мышцам полностью восстановиться, усталость
          накапливается, и уже через пару подходов каждое повторение становится
          «рабочим». За короткое время вы успеваете сделать много подходов, а мышца
          получает именно ту нагрузку, от которой растёт сила и объём.
        </p>
        <p className="leading-7 text-zinc-700 dark:text-zinc-200">
          <strong className="font-semibold">Зачем нужен «хвост»?</strong> В последнем
          подходе сил обычно хватает не на все 5 повторений. Вы делаете, сколько
          получается, — и записываете остаток («хвост»). Это честный финиш серии: видно,
          где именно вы остановились, и по динамике хвоста удобно следить за
          прогрессом.
        </p>
      </section>

      <section id="timer" className={`${cardClassName} scroll-mt-6 space-y-3`}>
        <h2 className={sectionTitleClassName}>Таймер: от старта до старта</h2>
        <p className="leading-7 text-zinc-700 dark:text-zinc-200">
          Обычный таймер отдыха начинает отсчёт после окончания подхода. Здесь отсчёт
          идёт <strong className="font-semibold">от начала подхода до начала
          следующего</strong>. Почему так?
        </p>
        <ul className="list-disc space-y-2 leading-7 text-zinc-700 dark:text-zinc-200">
          <li>
            Сам подход тоже занимает время — пока вы делаете 5 повторений, мышцы уже
            потихоньку восстанавливаются.
          </li>
          <li>
            Если добавить к этому ещё и полный «отдых после подхода», пауза растянется,
            и накопленная усталость — главный рабочий инструмент метода — спадёт.
          </li>
          <li>
            Отсчёт от старта до старта держит постоянный ритм: подход, короткий отдых,
            подход — и таймер подскажет звуком, когда начинать следующий.
          </li>
        </ul>
        <p className="leading-7 text-zinc-700 dark:text-zinc-200">
          На практике это выглядит просто: сделали подход и нажали «Выполнено» — таймер
          пошёл. Услышали сигнал за 3 секунды и на старте — начинайте следующий подход.
          Интервал можно менять кнопками ±15 секунд прямо на экране тренировки.
        </p>
      </section>

      <section id="format" className={`${cardClassName} scroll-mt-6 space-y-4`}>
        <h2 className={sectionTitleClassName}>Формат записи серии</h2>
        <p className="leading-7 text-zinc-700 dark:text-zinc-200">
          Одна строка описывает всю серию. Разберём пример{" "}
          <span className="font-mono font-semibold tabular-nums">7 × 5 + 3 · 120 сек</span>:
        </p>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            {
              value: "7",
              label: "подходов",
              text: "Семь полных подходов от начала до хвоста не считая.",
            },
            {
              value: "×5",
              label: "повторений в подходе",
              text: "В каждом полном подходе — по 5 повторений.",
            },
            {
              value: "+3",
              label: "хвост",
              text: "В восьмом подходе сил хватило на 3 повторения — до отказа.",
            },
            {
              value: "· 120 сек",
              label: "интервал, секунд",
              text: "Между стартами подходов — 120 секунд (2 минуты).",
            },
          ].map((tile) => (
            <div
              key={tile.label}
              className="rounded-2xl bg-zinc-50 p-4 text-center dark:bg-zinc-950"
            >
              <p className="font-mono text-3xl font-semibold tabular-nums">{tile.value}</p>
              <p className="mt-1 text-sm font-medium text-zinc-500 dark:text-zinc-400">
                {tile.label}
              </p>
              <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-300">
                {tile.text}
              </p>
            </div>
          ))}
        </div>
        <p className="leading-7 text-zinc-700 dark:text-zinc-200">
          Отбросить хвост и интервал тоже можно: запись <span className="font-mono tabular-nums">5×5</span>{" "}
          означает «пять подходов по пять» с обычным интервалом. В приложении такую
          строку можно ввести в Конструкторе — блок обновится сам.
        </p>
      </section>

      <section id="glossary" className={`${cardClassName} scroll-mt-6`}>
        <h2 className={sectionTitleClassName}>Словарь терминов</h2>
        <dl className="mt-4 space-y-5">
          {GLOSSARY.map((item) => (
            <div key={item.term}>
              <dt className="font-semibold">{item.term}</dt>
              <dd className="mt-1 leading-7 text-zinc-700 dark:text-zinc-200">
                {item.definition}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section id="guide" className={`${cardClassName} scroll-mt-6 space-y-3`}>
        <h2 className={sectionTitleClassName}>Как пользоваться разделами приложения</h2>
        <ol className="list-decimal space-y-3 leading-7 text-zinc-700 dark:text-zinc-200">
          <li>
            <strong className="font-semibold">Конструктор.</strong> Соберите программу из
            блоков упражнений или возьмите готовый шаблон. Здесь задаются повторения,
            интервал и лимит времени. Кнопка «Запустить в тренировке» перенесёт блок на
            следующий экран.
          </li>
          <li>
            <strong className="font-semibold">Тренировка.</strong> Выполняйте подходы под
            таймер: «Выполнено» после каждого подхода, «Хвост / Отказ» в конце. Перед
            сохранением приложение покажет предупреждения (если они есть) и подскажет,
            что делать на следующей тренировке.
          </li>
          <li>
            <strong className="font-semibold">Матрица прогресса.</strong> Посмотрите, как
            нагрузка распределяется по неделям и мышцам, и сравните последние тренировки
            каждого упражнения. Здесь же данные можно экспортировать в файл и перенести
            на другое устройство импортом.
          </li>
          <li>
            <strong className="font-semibold">Настройки.</strong> Звук и голос таймера,
            лимит времени по умолчанию, тема оформления и правило для ног.
          </li>
        </ol>
        <p className="leading-7 text-zinc-700 dark:text-zinc-200">
          Все данные хранятся только на этом устройстве, в вашем браузере: ни аккаунта,
          ни сервера у приложения нет.{" "}
          <Link href="/training" className="font-medium text-emerald-700 underline dark:text-emerald-400">
            Перейти к тренировке
          </Link>
        </p>
      </section>
    </section>
  );
}
