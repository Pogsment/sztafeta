import type { Metadata } from "next";
import { SettingsView } from "@/components/project/settings-view";

export const metadata: Metadata = { title: "Zespół i ustawienia" };

export default function SettingsPage() {
  return <SettingsView />;
}
