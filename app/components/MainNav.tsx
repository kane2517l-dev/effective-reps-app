"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV_ITEMS = [
  { href: "/training", label: "Тренировка", short: "Тренировка" },
  { href: "/builder", label: "Конструктор", short: "Конструктор" },
  { href: "/matrix", label: "Матрица прогресса", short: "Матрица" },
  { href: "/settings", label: "Настройки", short: "Настройки" },
  { href: "/help", label: "Справка", short: "Справка" },
] as const;

export default function MainNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Основная навигация"
      className="flex items-center gap-1 overflow-x-auto pb-0.5 sm:justify-end sm:overflow-visible sm:pb-0"
    >
      {NAV_ITEMS.map((item) => {
        const isActive =
          pathname === item.href || pathname?.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive ? "page" : undefined}
            className={`rounded-full px-3 py-2 text-sm font-medium whitespace-nowrap transition ${
              isActive
                ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                : "text-zinc-600 hover:bg-zinc-200 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white"
            }`}
          >
            <span className="sm:hidden">{item.short}</span>
            <span className="hidden sm:inline">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
