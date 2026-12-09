import { randomBytes, randomUUID } from "node:crypto";
import { addDays, toDayKey } from "@/domain/dates";
import { evenlySpacedPositions } from "@/domain/ordering";
import type { TaskPriority, TaskStatus } from "@/domain/model";
import type { PasswordHasher } from "@/server/auth/password";
import { generateInviteCode } from "@/server/auth/tokens";
import type { Repositories } from "@/server/repositories";
import type { NewTask } from "@/server/repositories/task-repository";
import type { AuthResult, AuthService } from "./auth-service";
import type { SignupLimiter } from "./signup-limiter";
import type { ServiceDeps } from "./types";

/**
 * "Try the demo": every click creates a brand-new guest account with its own sample project,
 * so visitors can click around freely without affecting anybody else. Guest accounts (and
 * their projects) are deleted by the daily maintenance job after 7 days.
 */

type Teammate = "me" | "anna" | "piotr" | "kasia";

interface SampleTask {
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  estimate: number | null;
  labels: string[];
  assignee: Teammate | null;
  sprint: "past" | "current" | "next" | null;
  /** Day offset from today on which the task was completed. */
  completedDaysAgo?: number;
  comments?: Array<{ author: Teammate; body: string; daysAgo: number }>;
}

const TEAMMATES: Record<Exclude<Teammate, "me">, string> = {
  anna: "Anna Kowalska",
  piotr: "Piotr Nowak",
  kasia: "Katarzyna Wiśniewska",
};

const SAMPLE_TASKS: SampleTask[] = [
  {
    title: "Konfiguracja repozytorium i CI",
    description: "Repozytorium na GitHubie, ochrona gałęzi main, workflow uruchamiający lint i testy przy każdym pull requeście.",
    status: "done", priority: "high", estimate: 3, labels: ["devops"], assignee: "piotr", sprint: "past", completedDaysAgo: 16,
  },
  {
    title: "Model danych: sale, rezerwacje, użytkownicy",
    description: "Diagram ERD i migracje bazy danych. Rezerwacja ma salę, osobę rezerwującą, początek i koniec.",
    status: "done", priority: "high", estimate: 5, labels: ["backend"], assignee: "anna", sprint: "past", completedDaysAgo: 12,
  },
  {
    title: "Ekran logowania i rejestracji",
    description: "Formularze z walidacją, komunikaty błędów po polsku, przekierowanie po zalogowaniu.",
    status: "done", priority: "medium", estimate: 3, labels: ["frontend"], assignee: "kasia", sprint: "past", completedDaysAgo: 9,
  },
  {
    title: "Lista sal z filtrowaniem po pojemności",
    description: "Tabela sal z możliwością filtrowania po liczbie miejsc, budynku i wyposażeniu (rzutnik, tablica).",
    status: "done", priority: "medium", estimate: 5, labels: ["frontend"], assignee: "anna", sprint: "current", completedDaysAgo: 5,
  },
  {
    title: "Formularz rezerwacji sali",
    description: "Wybór sali, daty i godzin. Po zapisaniu rezerwacja pojawia się w kalendarzu.",
    status: "done", priority: "high", estimate: 8, labels: ["frontend", "backend"], assignee: "me", sprint: "current", completedDaysAgo: 3,
    comments: [
      { author: "anna", body: "Czy godziny wybieramy co 15 czy co 30 minut?", daysAgo: 5 },
      { author: "kasia", body: "Co 15 minut, tak jak w planie zajęć. Dodałam to do opisu.", daysAgo: 5 },
    ],
  },
  {
    title: "Walidacja kolizji terminów",
    description: "Nie można zarezerwować sali, która jest już zajęta w tym czasie. Sprawdzenie po stronie serwera.",
    status: "done", priority: "high", estimate: 3, labels: ["backend"], assignee: "piotr", sprint: "current", completedDaysAgo: 2,
  },
  {
    title: "Widok kalendarza tygodniowego",
    description: "Siatka tygodnia z rezerwacjami wybranej sali. Kliknięcie w wolne pole otwiera formularz rezerwacji.",
    status: "in_progress", priority: "high", estimate: 8, labels: ["frontend"], assignee: "kasia", sprint: "current",
    comments: [{ author: "kasia", body: "Siatka działa, zostało przewijanie na telefonach.", daysAgo: 1 }],
  },
  {
    title: "Powiadomienia e-mail o rezerwacji",
    description: "Potwierdzenie rezerwacji i przypomnienie dzień wcześniej.",
    status: "in_progress", priority: "medium", estimate: 5, labels: ["backend"], assignee: "piotr", sprint: "current",
  },
  {
    title: "Anulowanie rezerwacji przez użytkownika",
    description: "Przycisk „Anuluj” przy własnej rezerwacji, z potwierdzeniem.",
    status: "todo", priority: "medium", estimate: 3, labels: ["frontend"], assignee: "me", sprint: "current",
  },
  {
    title: "Testy end-to-end ścieżki rezerwacji",
    description: "Scenariusz: logowanie, wybór sali, rezerwacja, widoczność w kalendarzu, anulowanie.",
    status: "todo", priority: "medium", estimate: 5, labels: ["testy"], assignee: "anna", sprint: "current",
  },
  {
    title: "Eksport rezerwacji do pliku iCal",
    description: "Pobranie swoich rezerwacji jako plik .ics do Google Calendar lub Outlooka. Trwa estymacja – oddaj swój głos!",
    status: "todo", priority: "low", estimate: null, labels: ["backend"], assignee: null, sprint: "current",
  },
  {
    title: "Panel administratora sal",
    description: "Dodawanie, edycja i wyłączanie sal z rezerwacji (np. na czas remontu).",
    status: "backlog", priority: "high", estimate: 13, labels: ["frontend", "backend"], assignee: null, sprint: "next",
  },
  {
    title: "Obsługa rezerwacji cyklicznych",
    description: "Rezerwacja „co tydzień do końca semestru” z pominięciem dni wolnych.",
    status: "backlog", priority: "medium", estimate: 8, labels: ["backend"], assignee: null, sprint: "next",
  },
  {
    title: "Tryb ciemny interfejsu",
    description: "Przełącznik motywu i zapamiętanie wyboru.",
    status: "backlog", priority: "low", estimate: 2, labels: ["frontend"], assignee: null, sprint: null,
  },
  {
    title: "Integracja z planem zajęć USOS",
    description: "Import zajęć, żeby sale zajęte przez plan były automatycznie niedostępne. Do sprawdzenia, czy API na to pozwala.",
    status: "backlog", priority: "medium", estimate: null, labels: ["integracja"], assignee: null, sprint: null,
  },
  {
    title: "Raport wykorzystania sal",
    description: "Zestawienie zajętości sal w miesiącu, eksport do CSV.",
    status: "backlog", priority: "low", estimate: 5, labels: ["raporty"], assignee: null, sprint: null,
  },
];

export class DemoService {
  constructor(
    private readonly deps: ServiceDeps,
    private readonly auth: AuthService,
    private readonly hasher: PasswordHasher,
    private readonly signups: SignupLimiter,
  ) {}

  /** Rate limited per client IP (`ip`): each demo creates 4 users, a project and 16 tasks. */
  async createDemoAccount(ip: string): Promise<AuthResult & { projectId: string }> {
    await this.signups.consume("demo", ip);
    const now = this.deps.now();
    // Guests never log in with a password; this hash only fills the column.
    const passwordHash = await this.hasher.hash(randomBytes(24).toString("base64url"));
    const suffix = randomBytes(6).toString("hex");

    const { guest, projectId } = await this.deps.uow.transaction((repos) => seedDemo(repos, now, suffix, passwordHash));
    const session = await this.auth.startSession(guest);
    return { ...session, projectId };
  }
}

/**
 * Inserts the sample project. Each table is written with a single multi-row insert, so the seed
 * costs a fixed handful of round trips (8 statements) instead of one or two per row: with the
 * database in another region every round trip is tens of milliseconds. Ids are generated here,
 * so rows can reference each other without reading anything back.
 */
async function seedDemo(repos: Repositories, now: Date, suffix: string, passwordHash: string) {
  const day = (offset: number) => new Date(now.getTime() + offset * 86_400_000);
  const email = (who: string) => `${who}-${suffix}@demo.sztafeta.invalid`;

  const people: Record<Teammate, string> = { me: randomUUID(), anna: randomUUID(), piotr: randomUUID(), kasia: randomUUID() };
  const created = await repos.users.createMany([
    { id: people.me, email: email("gosc"), name: "Gość demo", passwordHash, isGuest: true, createdAt: now },
    ...(Object.entries(TEAMMATES) as Array<[Exclude<Teammate, "me">, string]>).map(([key, name]) => ({
      id: people[key],
      email: email(key),
      name,
      passwordHash,
      isGuest: true,
      createdAt: now,
    })),
  ]);
  const guest = created.find((user) => user.id === people.me)!;

  const project = await repos.projects.create({
    name: "Rezerwacja sal wydziałowych",
    key: "SAL",
    description: "Projekt zespołowy: aplikacja do rezerwowania sal na wydziale. To przykładowe dane – śmiało je zmieniaj.",
    inviteCode: generateInviteCode(),
    // The sample tasks below are numbered 1..n.
    taskCounter: SAMPLE_TASKS.length,
  });
  await repos.projects.addMembers(project.id, [
    { userId: people.me, role: "owner", joinedAt: day(-21) },
    { userId: people.anna, role: "member", joinedAt: day(-21) },
    { userId: people.piotr, role: "member", joinedAt: day(-20) },
    { userId: people.kasia, role: "member", joinedAt: day(-20) },
  ]);

  const today = toDayKey(now);
  const sprintIds = { past: randomUUID(), current: randomUUID(), next: randomUUID() };
  await repos.sprints.createMany([
    {
      id: sprintIds.past,
      projectId: project.id,
      name: "Sprint 1",
      goal: "Fundamenty: repozytorium, model danych i logowanie.",
      startDate: addDays(today, -20),
      endDate: addDays(today, -7),
      status: "closed",
      startedAt: day(-20),
      closedAt: day(-7),
    },
    {
      id: sprintIds.current,
      projectId: project.id,
      name: "Sprint 2",
      goal: "Pierwsza działająca rezerwacja sali od początku do końca.",
      startDate: addDays(today, -6),
      endDate: addDays(today, 7),
      status: "active",
      startedAt: day(-6),
    },
    {
      id: sprintIds.next,
      projectId: project.id,
      name: "Sprint 3",
      goal: "Administracja salami i rezerwacje cykliczne.",
      startDate: addDays(today, 8),
      endDate: addDays(today, 21),
      status: "planned",
    },
  ]);

  const columnCounters = new Map<TaskStatus, number>();
  const positions = evenlySpacedPositions(SAMPLE_TASKS.length);
  const newTasks: NewTask[] = [];
  const newComments: Array<{ taskId: string; authorId: string; body: string; createdAt: Date }> = [];
  let pokerTaskId: string | null = null;

  for (const [index, sample] of SAMPLE_TASKS.entries()) {
    const columnIndex = columnCounters.get(sample.status) ?? 0;
    columnCounters.set(sample.status, columnIndex + 1);
    const id = randomUUID();
    const createdAt = day(-20 + Math.min(index, 14));
    newTasks.push({
      id,
      projectId: project.id,
      number: index + 1,
      title: sample.title,
      description: sample.description,
      status: sample.status,
      position: positions[columnIndex]!,
      priority: sample.priority,
      estimate: sample.estimate,
      labels: sample.labels,
      assigneeId: sample.assignee ? people[sample.assignee] : null,
      sprintId: sample.sprint ? sprintIds[sample.sprint] : null,
      createdById: people.anna,
      createdAt,
      updatedAt: createdAt,
      completedAt: sample.completedDaysAgo !== undefined ? day(-sample.completedDaysAgo) : null,
    });
    for (const comment of sample.comments ?? []) {
      newComments.push({ taskId: id, authorId: people[comment.author], body: comment.body, createdAt: day(-comment.daysAgo) });
    }
    if (sample.estimate === null && sample.sprint === "current") pokerTaskId = id;
  }
  await repos.tasks.createMany(newTasks);
  await repos.comments.createMany(newComments);

  // An estimation round in progress: two teammates have already voted, the guest's vote is missing.
  if (pokerTaskId) {
    const round = await repos.poker.createRound({ projectId: project.id, taskId: pokerTaskId, startedById: people.anna, createdAt: day(0) });
    await repos.poker.addVotes(round.id, [
      { userId: people.anna, value: "5" },
      { userId: people.piotr, value: "8" },
    ]);
  }

  return { guest, projectId: project.id };
}
