import Link from "next/link";
import { redirect } from "next/navigation";
import { DemoButton } from "@/components/auth/demo-button";
import { SiteFooter } from "@/components/layout/chrome";
import { PublicHeader } from "@/components/layout/public-header";
import { buttonClasses } from "@/components/ui/button";
import { getCurrentUser } from "@/server/http/current-user";

const FEATURES = [
  {
    title: "Tablica kanban",
    text: "Cztery kolumny: Backlog, Do zrobienia, W toku i Gotowe. Zadania przeciągasz myszą albo klawiaturą.",
  },
  {
    title: "Sprinty i burndown",
    text: "Planujesz sprint, przypisujesz zadania i na wykresie spalania widzisz, czy zdążycie.",
  },
  {
    title: "Planning poker",
    text: "Każdy wybiera kartę, a odkrywacie je jednocześnie. Średnia i rozrzut podpowiadają estymację.",
  },
  {
    title: "Na żywo",
    text: "Zmiany kolegów pojawiają się u Ciebie bez odświeżania strony.",
  },
];

export default async function HomePage() {
  if (await getCurrentUser()) redirect("/projects");

  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader />
      <main id="main" className="flex-1">
        <section className="mx-auto max-w-6xl px-4 pt-16 pb-12 sm:px-6 sm:pt-24">
          <p className="font-mono text-[13px] text-ink-subtle">SZT-1 · Gotowe</p>
          <h1 className="mt-3 max-w-3xl text-4xl leading-tight font-semibold tracking-tight text-balance sm:text-5xl">
            Tablica zadań i planning poker dla zespołów studenckich
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-ink-muted">
            Sztafeta pomaga przekazywać sobie pracę w projekcie zespołowym: zadania, sprinty, estymacje i postęp w jednym
            spokojnym miejscu.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <DemoButton />
            <Link href="/register" className={buttonClasses("secondary", "md")}>
              Załóż konto
            </Link>
          </div>
          <p className="mt-3 text-[13px] text-ink-subtle">
            Demo tworzy dla Ciebie osobny projekt z przykładowymi danymi. Możesz w nim wszystko zmieniać – nikomu nic nie zepsujesz.
          </p>
        </section>

        <section aria-labelledby="features" className="border-t border-line">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
            <h2 id="features" className="sr-only">
              Co potrafi Sztafeta
            </h2>
            <ul className="grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
              {FEATURES.map((feature) => (
                <li key={feature.title} className="bg-surface p-5">
                  <h3 className="font-medium">{feature.title}</h3>
                  <p className="mt-2 text-sm text-ink-muted">{feature.text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="about" className="border-t border-line">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
            <h2 id="about" className="text-lg font-semibold">
              O projekcie
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-ink-muted">
              Sztafetę zbudowali <strong className="font-medium text-ink">Mateusz Sment</strong> i{" "}
              <strong className="font-medium text-ink">Paula Chrapek</strong> jako projekt na przedmioty „Inżynieria oprogramowania”
              oraz „Aplikacje sieciowe i webowe”.{" "}
              <Link href="/o-projekcie" className="rounded text-accent hover:underline">
                Więcej o projekcie
              </Link>
            </p>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
