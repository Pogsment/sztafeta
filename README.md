# Sztafeta

Tablica zadań z planning pokerem dla małych, studenckich zespołów projektowych: projekty z
zaproszeniami, tablica kanban z przeciąganiem (także z klawiatury), sprinty z wykresem spalania
i estymacja zadań planning pokerem – wszystko odświeżane na żywo u wszystkich osób w projekcie.
Aplikacja udostępnia REST API ze specyfikacją OpenAPI (`/api/openapi.json`) i czytelną
dokumentacją (`/api-docs`).

Autorzy: **Mateusz Sment** i **Paula Chrapek**.

## Uruchomienie lokalnie

Wymagania: Node.js 20.9+ (testowane na 24) i npm.

```bash
npm install
npm run dev
```

Aplikacja działa pod <http://localhost:3000>. Nie trzeba niczego konfigurować: bez zmiennych
środowiskowych używana jest wbudowana baza PostgreSQL (PGlite, dane w `.data/pglite`, migracje
wykonują się same przy starcie), a zmiany docierają do przeglądarek przez odpytywanie serwera.
Przycisk „Wypróbuj demo” tworzy konto gościa z przykładowym projektem.

## Skrypty

| Polecenie              | Co robi                                                                    |
| ---------------------- | -------------------------------------------------------------------------- |
| `npm run dev`          | serwer deweloperski                                                        |
| `npm run build`        | build produkcyjny                                                          |
| `npm start`            | uruchomienie buildu produkcyjnego                                          |
| `npm run lint`         | ESLint                                                                     |
| `npm run typecheck`    | TypeScript (`tsc --noEmit`)                                                |
| `npm test`             | testy jednostkowe i integracyjne (Vitest, baza w pamięci)                  |
| `npm run test:e2e`     | testy end-to-end (Playwright): buduje aplikację i uruchamia ją na porcie 3100 z pustą bazą w pamięci; z `E2E_SKIP_BUILD=1` używa istniejącego buildu |
| `npm run test:postgres` | te same testy co `npm test`, ale na prawdziwym PostgreSQL z `TEST_DATABASE_URL` (każde środowisko testowe zakłada i usuwa własną bazę) |
| `npm run test:e2e:postgres` | testy end-to-end na PostgreSQL z `E2E_DATABASE_URL` (baza `sztafeta_e2e` jest tworzona od nowa) |
| `npm run db:generate`  | generuje nową migrację SQL w `drizzle/` po zmianie `src/server/db/schema.ts` |
| `npm run db:migrate`   | wykonuje migracje na bazie z `MIGRATION_DATABASE_URL` / `DATABASE_URL`     |

Przed pierwszym `npm run test:e2e` trzeba pobrać przeglądarkę: `npx playwright install chromium`.

Produkcja działa na PostgreSQL (Supabase), a nie na PGlite, dlatego CI uruchamia też testy
integracyjne i end-to-end na serwerze PostgreSQL (`postgres:17`). Wtedy aplikacja łączy się z bazą
przez serwer pośredniczący z `tests/postgres/support.mjs`, który zachowuje się jak pooler Supabase:
zapytanie wysłane, zanim poprzednie na tym samym połączeniu dostało odpowiedź (pipelining), jest
wykrywane, a w testach end-to-end połączenie przestaje odpowiadać. Lokalnie, np.:
`TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres npm run test:postgres`.

## Zmienne środowiskowe

Wszystkie są opcjonalne lokalnie; opis i przykłady w [`.env.example`](.env.example).

| Zmienna                         | Znaczenie                                                                 |
| ------------------------------- | ------------------------------------------------------------------------- |
| `DATABASE_URL`                  | PostgreSQL aplikacji (produkcyjnie Supabase, transaction pooler). Puste = PGlite. |
| `MIGRATION_DATABASE_URL`        | połączenie używane tylko przez `npm run db:migrate` (domyślnie `DATABASE_URL`). |
| `PGLITE_DATA_DIR`               | katalog danych PGlite albo `memory://`.                                    |
| `CRON_SECRET`                   | sekret dla `GET /api/cron/daily` (Vercel Cron, raz dziennie – patrz `vercel.json`). |
| `NEXT_PUBLIC_SUPABASE_URL`      | URL projektu Supabase – włącza Supabase Realtime zamiast odpytywania.      |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | klucz publiczny (anon) Supabase.                                           |
| `NEXT_PUBLIC_POLL_INTERVAL_MS`  | co ile ms przeglądarka pyta o zmiany, gdy Supabase nie jest ustawione (domyślnie 2500). |

## Wdrożenie (Vercel + Supabase)

1. Ustaw w Vercelu zmienne `DATABASE_URL`, `CRON_SECRET` oraz (opcjonalnie)
   `NEXT_PUBLIC_SUPABASE_URL` i `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
2. Wykonaj migracje z własnego komputera:
   `MIGRATION_DATABASE_URL="postgresql://..." npm run db:migrate`.
3. Wdróż aplikację; `vercel.json` rejestruje codzienne zadanie, które usuwa konta demo starsze
   niż 7 dni i przy okazji wybudza bazę Supabase.

Funkcje Vercela działają w regionie `lhr1` (Londyn, `regions` w `vercel.json`), czyli obok bazy
Supabase w `eu-west-2`; każde zapytanie to osobna podróż do bazy, więc przy bazie po drugiej
stronie oceanu strony ładowałyby się sekundami. Przy zmianie regionu bazy trzeba zmienić też ten wpis.

`DATABASE_URL` wskazuje na transaction pooler Supabase (port 6543). Sterownik postgres.js jest
skonfigurowany pod niego w `src/server/db/client.ts`: bez przygotowanych zapytań i bez
pipeliningu (`max_pipeline: 1`). Pooler Supabase (Supavisor przed wersją 2.10) nie odpowiada na
zapytania wysłane potokiem, a strony renderowane na serwerze wysyłają kilka zapytań naraz – bez tego
ustawienia ładowały się w nieskończoność. `query_timeout` dodatkowo przerywa zapytanie, na które
baza nie odpowiada, zamiast blokować funkcję do limitu czasu.

Ochrona przed nadużyciami: logowanie, rejestracja i tworzenie kont demo mają limity prób
(rejestracja i demo: po 10 na godzinę z jednego adresu IP, dla IPv6 z jednej sieci /64, oraz
po 200 na godzinę łącznie; reguły w `src/domain/signup-limits.ts`). Adres klienta pochodzi
z nagłówka `X-Forwarded-For`, który na Vercelu ustawia platforma; przy wdrożeniu bez takiego
proxy nagłówek musi ustawiać serwer pośredniczący, inaczej klient może go podrobić.

## Struktura

- `src/app` – strony (App Router) i endpointy REST (`src/app/api/**/route.ts`)
- `src/server` – warstwa serwera: serwisy (logika aplikacji), repozytoria (dostęp do bazy),
  schemat bazy, uwierzytelnianie, publikowanie zmian w czasie rzeczywistym, OpenAPI
- `src/domain` – czysta logika domenowa (kolejność kart, statystyki pokera, wykres spalania,
  uprawnienia, ograniczanie prób logowania) – testowana jednostkowo
- `src/shared` – schematy walidacji (zod) i typy DTO wspólne dla serwera i przeglądarki
- `src/client`, `src/components` – klient API, transport realtime, komponenty interfejsu
- `drizzle/` – migracje SQL, `tests/` – testy jednostkowe, integracyjne i e2e
