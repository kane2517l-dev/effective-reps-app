"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";

const MAIN_NAV_ITEMS = [
  { href: "/training", label: "Тренировка" },
  { href: "/builder", label: "Конструктор" },
  { href: "/matrix", label: "Матрица" },
] as const;

function isActivePath(pathname: string | null, href: string): boolean {
  return pathname !== null && (pathname === href || pathname.startsWith(`${href}/`));
}

function SettingsIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-6 w-6"
    >
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}

function HelpIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-6 w-6"
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
}

export default function MainNav() {
  const pathname = usePathname();

  const activeClassName =
    "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900";
  const inactiveClassName =
    "text-zinc-600 hover:bg-zinc-200 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white";

  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-2 py-2.5 sm:flex-nowrap sm:justify-between sm:gap-4 sm:py-3">
      <Link
        href="/training"
        aria-label="Метод эффективных повторений — тренировка"
        className="order-1 flex shrink-0 items-center"
      >
        {/* На мобильном (<640px) вместо длинного бренда — компактная иконка приложения */}
        <Image
          src="/icons/icon-192.png"
          alt=""
          width={36}
          height={36}
          className="h-9 w-9 rounded-[10px] object-cover sm:hidden"
        />
        <span className="hidden text-lg font-semibold tracking-tight whitespace-nowrap sm:inline">
          Метод эффективных повторений
        </span>
      </Link>

      {/* Служебные разделы на мобильном — иконки с крупными тач-зонами */}
      <nav
        aria-label="Настройки и справка"
        className="order-2 ml-auto flex items-center gap-1.5 sm:hidden"
      >
        <Link
          href="/settings"
          aria-label="Настройки"
          title="Настройки"
          aria-current={isActivePath(pathname, "/settings") ? "page" : undefined}
          className={`inline-flex h-11 w-11 items-center justify-center rounded-full transition ${isActivePath(pathname, "/settings") ? activeClassName : inactiveClassName}`}
        >
          <SettingsIcon />
        </Link>
        <Link
          href="/help"
          aria-label="Справка"
          title="Справка"
          aria-current={isActivePath(pathname, "/help") ? "page" : undefined}
          className={`inline-flex h-11 w-11 items-center justify-center rounded-full transition ${isActivePath(pathname, "/help") ? activeClassName : inactiveClassName}`}
        >
          <HelpIcon />
        </Link>
      </nav>

      <nav
        aria-label="Основная навигация"
        className="order-3 flex w-full items-center gap-1.5 sm:order-2 sm:ml-auto sm:w-auto sm:gap-1"
      >
        {MAIN_NAV_ITEMS.map((item) => {
          const isActive = isActivePath(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={`flex min-h-12 flex-1 items-center justify-center rounded-full px-1.5 text-sm leading-tight font-semibold whitespace-nowrap transition min-[360px]:text-base sm:min-h-0 sm:flex-none sm:px-3 sm:py-2 sm:text-sm sm:font-medium ${isActive ? activeClassName : inactiveClassName}`}
            >
              {item.label}
            </Link>
          );
        })}
        <Link
          href="/settings"
          aria-current={isActivePath(pathname, "/settings") ? "page" : undefined}
          className={`hidden items-center rounded-full px-3 py-2 text-sm font-medium whitespace-nowrap transition sm:inline-flex ${isActivePath(pathname, "/settings") ? activeClassName : inactiveClassName}`}
        >
          Настройки
        </Link>
        <Link
          href="/help"
          aria-current={isActivePath(pathname, "/help") ? "page" : undefined}
          className={`hidden items-center rounded-full px-3 py-2 text-sm font-medium whitespace-nowrap transition sm:inline-flex ${isActivePath(pathname, "/help") ? activeClassName : inactiveClassName}`}
        >
          Справка
        </Link>
      </nav>
    </div>
  );
}
