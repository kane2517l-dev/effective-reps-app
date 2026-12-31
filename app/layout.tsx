import type { Metadata, Viewport } from "next";
import Link from "next/link";
import ThemeApplier from "./components/ThemeApplier";
import ServiceWorkerRegistration from "./components/ServiceWorkerRegistration";
import "./globals.css";

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fafafa" },
    { media: "(prefers-color-scheme: dark)", color: "#09090b" },
  ],
};

export const metadata: Metadata = {
  title: "Метод эффективных повторений",
  description:
    "PWA-дневник тренировок по методу эффективных повторений («пятёрки»): таймер от старта до старта, конструктор программ, матрица прогресса.",
  icons: {
    apple: "/icons/apple-touch-icon.png",
  },
};

const NAV_ITEMS = [
  { href: "/training", label: "Тренировка", short: "Тренировка" },
  { href: "/builder", label: "Конструктор", short: "Конструктор" },
  { href: "/matrix", label: "Матрица прогресса", short: "Матрица" },
  { href: "/settings", label: "Настройки", short: "Настройки" },
  { href: "/help", label: "Справка", short: "Справка" },
] as const;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru">
      <body className="min-h-screen bg-zinc-50 text-zinc-900 antialiased dark:bg-zinc-950 dark:text-zinc-50">
        <ThemeApplier />
        <ServiceWorkerRegistration />
        <div className="mx-auto flex min-h-screen w-full max-w-5xl flex-col px-4 pb-24 sm:px-6 sm:pb-10">
          <header className="flex items-center justify-between gap-4 py-5">
            <Link href="/training" className="text-base font-semibold tracking-tight sm:text-lg">
              Метод эффективных повторений
            </Link>
            <span className="hidden text-sm text-zinc-500 sm:inline">eReps · «пятёрки»</span>
          </header>

          <main className="flex-1">{children}</main>

          {/* Десктопная навигация */}
          <nav
            aria-label="Основная навигация"
            className="mt-10 hidden flex-wrap items-center gap-2 border-t border-zinc-200 pt-5 dark:border-zinc-800 sm:flex"
          >
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="rounded-full px-4 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-200 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        {/* Мобильная нижняя навигация */}
        <nav
          aria-label="Основная навигация"
          className="fixed inset-x-0 bottom-0 z-10 border-t border-zinc-200 bg-white/95 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95 sm:hidden"
        >
          <div className="grid grid-cols-5">
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="flex min-h-14 items-center justify-center px-1 text-center text-[13px] font-medium text-zinc-700 dark:text-zinc-300"
              >
                {item.short}
              </Link>
            ))}
          </div>
        </nav>
      </body>
    </html>
  );
}
