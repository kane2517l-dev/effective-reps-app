import type { Metadata, Viewport } from "next";
import Link from "next/link";
import ThemeApplier from "./components/ThemeApplier";
import ServiceWorkerRegistration from "./components/ServiceWorkerRegistration";
import MainNav from "./components/MainNav";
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
        <div className="mx-auto flex min-h-screen w-full max-w-5xl flex-col px-4 pb-10 sm:px-6">
          <header className="sticky top-0 z-40 -mx-4 border-b border-zinc-200 bg-zinc-50/90 px-4 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90 sm:-mx-6 sm:px-6">
            <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <Link
                href="/training"
                className="text-base font-semibold tracking-tight whitespace-nowrap sm:text-lg"
              >
                Метод эффективных повторений
              </Link>
              <MainNav />
            </div>
          </header>

          <main className="flex-1">{children}</main>

        </div>
      </body>
    </html>
  );
}
