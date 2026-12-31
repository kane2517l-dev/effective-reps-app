import type { Metadata } from "next";
import SettingsScreen from "./SettingsScreen";

export const metadata: Metadata = {
  title: "Настройки — Метод эффективных повторений",
  description:
    "Настройки по умолчанию: пятёрки для ног, профиль кривой, звук и голос таймера, лимит времени, тема оформления и детализация мышц.",
};

export default function SettingsPage() {
  return <SettingsScreen />;
}
