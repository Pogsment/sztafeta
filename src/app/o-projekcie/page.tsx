import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/layout/chrome";
import { PublicHeader } from "@/components/layout/public-header";

export const metadata: Metadata = { title: "O projekcie" };

export default function AboutPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader showAuthLinks={false} />
      <main id="main" className="mx-auto w-full max-w-3xl flex-1 px-4 py-12 sm:px-6">
        <h1 className="text-2xl font-semibold tracking-tight">O projekcie</h1>
        <div className="mt-6 flex flex-col gap-4 text-[15px] leading-relaxed text-ink-muted">
          <p>
            <strong className="font-medium text-ink">Sztafeta</strong> to tablica zadań dla studenckich zespołów projektowych z wbudowanym planning
            pokerem. Nazwa nawiązuje do biegu sztafetowego: praca w projekcie to ciągłe przekazywanie sobie pałeczki.
          </p>
          <p>
            Aplikację przygotowali <strong className="font-medium text-ink">Mateusz Sment</strong> i{" "}
            <strong className="font-medium text-ink">Paula Chrapek</strong> jako projekt zaliczeniowy z przedmiotów „Inżynieria oprogramowania” oraz
            „Aplikacje sieciowe i webowe”.
          </p>
          <h2 className="mt-4 text-lg font-semibold text-ink">Co znajdziesz w środku</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>tablicę kanban z przeciąganiem zadań (również z klawiatury),</li>
            <li>sprinty, backlog produktu i wykres spalania,</li>
            <li>planning poker z jednoczesnym odkrywaniem kart,</li>
            <li>zmiany widoczne u całego zespołu bez odświeżania strony,</li>
            <li>
              udokumentowane REST API –{" "}
              <Link href="/api-docs" className="rounded text-accent hover:underline">
                dokumentacja API
              </Link>{" "}
              i{" "}
              <a href="/api/openapi.json" className="rounded text-accent hover:underline">
                specyfikacja OpenAPI
              </a>
              .
            </li>
          </ul>
          <h2 className="mt-4 text-lg font-semibold text-ink">Technologie</h2>
          <p>Next.js (App Router) i TypeScript, PostgreSQL z Drizzle ORM, walidacja zod, testy Vitest i Playwright.</p>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
