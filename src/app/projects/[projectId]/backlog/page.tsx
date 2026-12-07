import type { Metadata } from "next";
import { BacklogView } from "@/components/sprint/backlog-view";

export const metadata: Metadata = { title: "Backlog i sprinty" };

export default function BacklogPage() {
  return <BacklogView />;
}
