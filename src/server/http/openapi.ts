import { z, type ZodType } from "zod";
import { DEFAULT_SIGNUP_POLICY, type SignupKind } from "@/domain/signup-limits";
import {
  apiErrorDto,
  burndownDto,
  commentDto,
  memberDto,
  pokerStateDto,
  projectDto,
  projectSummaryDto,
  sprintDto,
  taskDto,
  userDto,
} from "@/shared/dto";
import {
  acceptEstimateSchema,
  createCommentSchema,
  createProjectSchema,
  createSprintSchema,
  createTaskSchema,
  loginSchema,
  moveTaskSchema,
  pokerVoteSchema,
  registerSchema,
  updateProjectSchema,
  updateSprintSchema,
  updateTaskSchema,
} from "@/shared/schemas";

/**
 * Registry of every REST endpoint. The OpenAPI document (/api/openapi.json) and the
 * human-readable docs page (/api-docs) are both generated from it, and request bodies use the
 * very zod schemas the handlers validate with.
 */

export type HttpMethod = "get" | "post" | "patch" | "delete";

export interface EndpointSpec {
  method: HttpMethod;
  path: string;
  tag: string;
  summary: string;
  description?: string;
  auth: "session" | "public" | "cron";
  body?: ZodType;
  success: { status: number; description: string; schema?: ZodType };
  errors: number[];
}

export const API_TAGS = [
  { name: "Auth", description: "Rejestracja, logowanie, sesja i konto demo." },
  { name: "Projects", description: "Projekty, członkowie i zaproszenia." },
  { name: "Tasks", description: "Zadania na tablicy kanban i ich kolejność." },
  { name: "Comments", description: "Komentarze do zadań." },
  { name: "Sprints", description: "Sprinty i wykres spalania (burndown)." },
  { name: "Planning poker", description: "Rundy estymacji zadań." },
  { name: "Realtime", description: "Sygnały zmian dla klientów bez połączenia websocket." },
  { name: "Operations", description: "Health check i zadania cykliczne." },
] as const;

const P = "/api/projects/{projectId}";
const T = `${P}/tasks/{taskId}`;
const R = `${T}/poker/{roundId}`;
const S = `${P}/sprints/{sprintId}`;

const obj = <S extends Record<string, ZodType>>(shape: S) => z.object(shape);

/** Human-readable sign-up limits, generated from the policy so the docs cannot drift. */
function signupLimitText(kind: SignupKind): string {
  const { perClient, global } = DEFAULT_SIGNUP_POLICY[kind];
  const minutes = (ms: number) => `${Math.round(ms / 60_000)} min`;
  return `Limit: ${perClient.limit} na ${minutes(perClient.windowMs)} z jednego adresu IP (dla IPv6: z jednej sieci /64) oraz ${global.limit} na ${minutes(global.windowMs)} łącznie; po przekroczeniu 429 z nagłówkiem Retry-After.`;
}

export const ENDPOINTS: EndpointSpec[] = [
  // Auth
  { method: "post", path: "/api/auth/register", tag: "Auth", summary: "Załóż konto i zaloguj się", description: `${signupLimitText("register")} Liczą się też próby z zajętym adresem e-mail.`, auth: "public", body: registerSchema, success: { status: 201, description: "Konto utworzone, ustawiono ciasteczko sesji.", schema: obj({ user: userDto }) }, errors: [400, 409, 429] },
  { method: "post", path: "/api/auth/login", tag: "Auth", summary: "Zaloguj się e-mailem i hasłem", description: "Po 5 nieudanych próbach dla adresu (lub 30 z jednego IP) w ciągu 15 minut zwraca 429 z nagłówkiem Retry-After.", auth: "public", body: loginSchema, success: { status: 200, description: "Zalogowano, ustawiono ciasteczko sesji.", schema: obj({ user: userDto }) }, errors: [400, 401, 429] },
  { method: "post", path: "/api/auth/logout", tag: "Auth", summary: "Wyloguj się", auth: "public", success: { status: 204, description: "Sesja zakończona." }, errors: [] },
  { method: "get", path: "/api/auth/me", tag: "Auth", summary: "Zalogowany użytkownik", auth: "session", success: { status: 200, description: "Dane użytkownika.", schema: obj({ user: userDto }) }, errors: [401] },
  { method: "post", path: "/api/auth/demo", tag: "Auth", summary: "Utwórz konto demo z przykładowym projektem", description: `Każde wywołanie tworzy nowe konto gościa z własną kopią przykładowych danych. Konta gości są usuwane po 7 dniach. ${signupLimitText("demo")}`, auth: "public", success: { status: 201, description: "Konto gościa utworzone i zalogowane.", schema: obj({ user: userDto, projectId: z.uuid() }) }, errors: [429] },

  // Projects
  { method: "get", path: "/api/projects", tag: "Projects", summary: "Moje projekty", auth: "session", success: { status: 200, description: "Lista projektów użytkownika.", schema: obj({ projects: z.array(projectSummaryDto) }) }, errors: [401] },
  { method: "post", path: "/api/projects", tag: "Projects", summary: "Utwórz projekt", auth: "session", body: createProjectSchema, success: { status: 201, description: "Projekt utworzony; twórca jest właścicielem.", schema: obj({ project: projectDto }) }, errors: [400, 401, 409] },
  { method: "get", path: P, tag: "Projects", summary: "Szczegóły projektu", auth: "session", success: { status: 200, description: "Projekt z członkami i aktywnym sprintem.", schema: obj({ project: projectDto }) }, errors: [401, 404] },
  { method: "patch", path: P, tag: "Projects", summary: "Zmień nazwę lub opis projektu", description: "Tylko właściciel.", auth: "session", body: updateProjectSchema, success: { status: 200, description: "Zaktualizowany projekt.", schema: obj({ project: projectDto }) }, errors: [400, 401, 403, 404] },
  { method: "delete", path: P, tag: "Projects", summary: "Usuń projekt", description: "Tylko właściciel. Usuwa wszystkie zadania, sprinty i komentarze.", auth: "session", success: { status: 204, description: "Projekt usunięty." }, errors: [401, 403, 404] },
  { method: "get", path: `${P}/members`, tag: "Projects", summary: "Członkowie projektu", auth: "session", success: { status: 200, description: "Lista członków.", schema: obj({ members: z.array(memberDto) }) }, errors: [401, 404] },
  { method: "delete", path: `${P}/members/{userId}`, tag: "Projects", summary: "Usuń członka lub opuść projekt", description: "Właściciel może usunąć dowolnego członka; członek może usunąć siebie.", auth: "session", success: { status: 204, description: "Członek usunięty." }, errors: [401, 403, 404] },
  { method: "post", path: `${P}/invite`, tag: "Projects", summary: "Wygeneruj nowy kod zaproszenia", description: "Tylko właściciel. Poprzedni kod przestaje działać.", auth: "session", success: { status: 200, description: "Nowy kod.", schema: obj({ inviteCode: z.string() }) }, errors: [401, 403, 404] },
  { method: "get", path: "/api/invites/{code}", tag: "Projects", summary: "Podgląd zaproszenia", auth: "public", success: { status: 200, description: "Nazwa projektu i liczba członków.", schema: obj({ invite: obj({ projectId: z.uuid(), projectName: z.string(), projectKey: z.string(), memberCount: z.number().int() }) }) }, errors: [404] },
  { method: "post", path: "/api/invites/{code}", tag: "Projects", summary: "Dołącz do projektu", auth: "session", success: { status: 200, description: "Dołączono (lub użytkownik już był członkiem).", schema: obj({ projectId: z.uuid(), alreadyMember: z.boolean() }) }, errors: [401, 404] },

  // Tasks
  { method: "get", path: `${P}/tasks`, tag: "Tasks", summary: "Zadania projektu", auth: "session", success: { status: 200, description: "Wszystkie zadania, posortowane według kolumny i pozycji.", schema: obj({ tasks: z.array(taskDto) }) }, errors: [401, 404] },
  { method: "post", path: `${P}/tasks`, tag: "Tasks", summary: "Utwórz zadanie", description: "Zadanie dostaje kolejny numer w projekcie (np. SZT-14) i trafia na koniec kolumny.", auth: "session", body: createTaskSchema, success: { status: 201, description: "Utworzone zadanie.", schema: obj({ task: taskDto }) }, errors: [400, 401, 404] },
  { method: "get", path: T, tag: "Tasks", summary: "Szczegóły zadania", auth: "session", success: { status: 200, description: "Zadanie.", schema: obj({ task: taskDto }) }, errors: [401, 404] },
  { method: "patch", path: T, tag: "Tasks", summary: "Edytuj zadanie", description: "Częściowa aktualizacja. Zmiana statusu przenosi zadanie na koniec nowej kolumny.", auth: "session", body: updateTaskSchema, success: { status: 200, description: "Zaktualizowane zadanie.", schema: obj({ task: taskDto }) }, errors: [400, 401, 404] },
  { method: "delete", path: T, tag: "Tasks", summary: "Usuń zadanie", auth: "session", success: { status: 204, description: "Zadanie usunięte." }, errors: [401, 404] },
  { method: "post", path: `${T}/move`, tag: "Tasks", summary: "Przenieś zadanie (drag and drop)", description: "Ustawia kolumnę i pozycję (indeks liczony wśród pozostałych zadań kolumny docelowej).", auth: "session", body: moveTaskSchema, success: { status: 200, description: "Przeniesione zadanie.", schema: obj({ task: taskDto }) }, errors: [400, 401, 404] },

  // Comments
  { method: "get", path: `${T}/comments`, tag: "Comments", summary: "Komentarze zadania", auth: "session", success: { status: 200, description: "Komentarze od najstarszego.", schema: obj({ comments: z.array(commentDto) }) }, errors: [401, 404] },
  { method: "post", path: `${T}/comments`, tag: "Comments", summary: "Dodaj komentarz", auth: "session", body: createCommentSchema, success: { status: 201, description: "Dodany komentarz.", schema: obj({ comment: commentDto }) }, errors: [400, 401, 404] },
  { method: "delete", path: `${T}/comments/{commentId}`, tag: "Comments", summary: "Usuń komentarz", description: "Autor komentarza lub właściciel projektu.", auth: "session", success: { status: 204, description: "Komentarz usunięty." }, errors: [401, 403, 404] },

  // Sprints
  { method: "get", path: `${P}/sprints`, tag: "Sprints", summary: "Sprinty projektu", auth: "session", success: { status: 200, description: "Sprinty od najstarszego.", schema: obj({ sprints: z.array(sprintDto) }) }, errors: [401, 404] },
  { method: "post", path: `${P}/sprints`, tag: "Sprints", summary: "Zaplanuj sprint", auth: "session", body: createSprintSchema, success: { status: 201, description: "Utworzony sprint (status planned).", schema: obj({ sprint: sprintDto }) }, errors: [400, 401, 404] },
  { method: "patch", path: S, tag: "Sprints", summary: "Edytuj sprint", auth: "session", body: updateSprintSchema, success: { status: 200, description: "Zaktualizowany sprint.", schema: obj({ sprint: sprintDto }) }, errors: [400, 401, 404, 409] },
  { method: "delete", path: S, tag: "Sprints", summary: "Usuń sprint", description: "Zadania sprintu wracają do backlogu. Aktywny sprint trzeba najpierw zamknąć.", auth: "session", success: { status: 204, description: "Sprint usunięty." }, errors: [401, 404, 409] },
  { method: "post", path: `${S}/start`, tag: "Sprints", summary: "Rozpocznij sprint", description: "W projekcie może trwać tylko jeden sprint naraz.", auth: "session", success: { status: 200, description: "Sprint aktywny.", schema: obj({ sprint: sprintDto }) }, errors: [401, 404, 409] },
  { method: "post", path: `${S}/close`, tag: "Sprints", summary: "Zamknij sprint", description: "Niedokończone zadania wracają do backlogu.", auth: "session", success: { status: 200, description: "Sprint zamknięty.", schema: obj({ sprint: sprintDto, releasedTasks: z.number().int() }) }, errors: [401, 404, 409] },
  { method: "get", path: `${S}/burndown`, tag: "Sprints", summary: "Wykres spalania", description: "Pozostałe punkty na koniec każdego dnia sprintu i linia idealna.", auth: "session", success: { status: 200, description: "Dane wykresu.", schema: obj({ burndown: burndownDto }) }, errors: [401, 404] },

  // Planning poker
  { method: "get", path: `${T}/poker`, tag: "Planning poker", summary: "Bieżąca runda estymacji", description: "Przed odkryciem kart widać tylko, kto zagłosował, oraz własny głos.", auth: "session", success: { status: 200, description: "Stan rundy lub null.", schema: pokerStateDto }, errors: [401, 404] },
  { method: "post", path: `${T}/poker`, tag: "Planning poker", summary: "Rozpocznij rundę", auth: "session", success: { status: 201, description: "Nowa runda.", schema: pokerStateDto }, errors: [401, 404, 409] },
  { method: "post", path: `${R}/vote`, tag: "Planning poker", summary: "Oddaj lub zmień głos", auth: "session", body: pokerVoteSchema, success: { status: 200, description: "Stan rundy.", schema: pokerStateDto }, errors: [400, 401, 404, 409] },
  { method: "post", path: `${R}/reveal`, tag: "Planning poker", summary: "Odkryj karty", description: "Osoba, która rozpoczęła rundę, lub właściciel.", auth: "session", success: { status: 200, description: "Runda z głosami i podsumowaniem.", schema: pokerStateDto }, errors: [401, 403, 404, 409] },
  { method: "post", path: `${R}/accept`, tag: "Planning poker", summary: "Zatwierdź estymację", description: "Zapisuje estymację w zadaniu i kończy rundę.", auth: "session", body: acceptEstimateSchema, success: { status: 200, description: "Runda zakończona (round = null).", schema: pokerStateDto }, errors: [400, 401, 403, 404, 409] },
  { method: "post", path: `${R}/revote`, tag: "Planning poker", summary: "Głosuj ponownie", auth: "session", success: { status: 200, description: "Nowa runda.", schema: pokerStateDto }, errors: [401, 403, 404, 409] },
  { method: "post", path: `${R}/cancel`, tag: "Planning poker", summary: "Przerwij rundę", auth: "session", success: { status: 200, description: "Runda przerwana (round = null).", schema: pokerStateDto }, errors: [401, 403, 404, 409] },

  // Realtime
  { method: "get", path: `${P}/version`, tag: "Realtime", summary: "Licznik zmian projektu", description: "Rośnie przy każdej zmianie w projekcie. Klient bez websocketu odpytuje go co kilka sekund i pobiera dane ponownie, gdy wartość się zmieni.", auth: "session", success: { status: 200, description: "Aktualna wersja.", schema: obj({ version: z.number().int() }) }, errors: [401, 404] },

  // Operations
  { method: "get", path: "/api/health", tag: "Operations", summary: "Health check", description: "Wykonuje proste zapytanie do bazy danych.", auth: "public", success: { status: 200, description: "Aplikacja i baza działają.", schema: obj({ status: z.literal("ok"), database: obj({ driver: z.enum(["postgres", "pglite"]), latencyMs: z.number() }) }) }, errors: [503] },
  { method: "get", path: "/api/cron/daily", tag: "Operations", summary: "Codzienne porządki (Vercel Cron)", description: "Usuwa konta demo starsze niż 7 dni, wygasłe sesje oraz stare wpisy limitów logowania i zakładania kont. Wymaga nagłówka Authorization: Bearer CRON_SECRET.", auth: "cron", success: { status: 200, description: "Raport z porządków.", schema: obj({ status: z.literal("ok"), deletedGuests: z.number().int(), deletedProjects: z.number().int(), deletedSessions: z.number().int(), deletedLoginAttempts: z.number().int(), deletedSignupAttempts: z.number().int() }) }, errors: [401, 503] },
];

const ERROR_DESCRIPTIONS: Record<number, string> = {
  400: "Błąd walidacji (fieldErrors wskazuje pola).",
  401: "Brak ważnej sesji.",
  403: "Brak uprawnień do operacji.",
  404: "Zasób nie istnieje lub użytkownik nie należy do projektu.",
  409: "Konflikt ze stanem zasobu.",
  429: "Zbyt wiele prób; zobacz nagłówek Retry-After.",
  503: "Usługa lub konfiguracja niedostępna.",
};

export function errorDescription(status: number): string {
  return ERROR_DESCRIPTIONS[status] ?? "Błąd.";
}

/** JSON Schema of a zod schema, as accepted by the API (input side of transforms). */
export function jsonSchemaOf(schema: ZodType, io: "input" | "output" = "input"): Record<string, unknown> {
  const { $schema: _ignored, ...rest } = z.toJSONSchema(schema, { io, unrepresentable: "any" }) as Record<string, unknown>;
  return rest;
}

function pathParameters(path: string) {
  return [...path.matchAll(/\{(\w+)\}/g)].map(([, name]) => ({
    name,
    in: "path",
    required: true,
    schema: name === "code" ? { type: "string" } : { type: "string", format: "uuid" },
  }));
}

export function buildOpenApiDocument(serverUrl?: string) {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const endpoint of ENDPOINTS) {
    const responses: Record<string, unknown> = {
      [endpoint.success.status]: {
        description: endpoint.success.description,
        ...(endpoint.success.schema
          ? { content: { "application/json": { schema: jsonSchemaOf(endpoint.success.schema, "output") } } }
          : {}),
      },
    };
    for (const status of endpoint.errors) {
      responses[status] = {
        description: errorDescription(status),
        ...(status === 429
          ? { headers: { "Retry-After": { description: "Po ilu sekundach można spróbować ponownie.", schema: { type: "integer", minimum: 1 } } } }
          : {}),
        content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
      };
    }
    const parameters = pathParameters(endpoint.path);
    paths[endpoint.path] ??= {};
    paths[endpoint.path]![endpoint.method] = {
      tags: [endpoint.tag],
      summary: endpoint.summary,
      ...(endpoint.description ? { description: endpoint.description } : {}),
      operationId: `${endpoint.method}${endpoint.path.replace(/[{}]/g, "").replace(/[^a-zA-Z0-9]+(.)?/g, (_, c: string | undefined) => (c ? c.toUpperCase() : ""))}`,
      ...(parameters.length > 0 ? { parameters } : {}),
      security: endpoint.auth === "session" ? [{ sessionCookie: [] }] : endpoint.auth === "cron" ? [{ cronSecret: [] }] : [],
      ...(endpoint.body
        ? { requestBody: { required: true, content: { "application/json": { schema: jsonSchemaOf(endpoint.body) } } } }
        : {}),
      responses,
    };
  }

  return {
    openapi: "3.1.0",
    info: {
      title: "Sztafeta API",
      version: "1.0.0",
      description:
        "REST API aplikacji Sztafeta: tablica zadań z planning pokerem. Wszystkie odpowiedzi są w formacie JSON; błędy mają postać { error: { code, message, fieldErrors? } }. Uwierzytelnianie: ciasteczko sesji ustawiane przez /api/auth/login, /api/auth/register lub /api/auth/demo. Żądania zmieniające stan z innej domeny (nagłówek Origin) są odrzucane.",
      contact: { name: "Mateusz Sment, Paula Chrapek" },
    },
    ...(serverUrl ? { servers: [{ url: serverUrl }] } : {}),
    tags: API_TAGS.map((t) => ({ ...t })),
    paths,
    components: {
      securitySchemes: {
        sessionCookie: { type: "apiKey", in: "cookie", name: "sztafeta_session" },
        cronSecret: { type: "http", scheme: "bearer", description: "Wartość zmiennej CRON_SECRET." },
      },
      schemas: { Error: jsonSchemaOf(apiErrorDto, "output") },
    },
  };
}
