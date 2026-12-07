"use client";

import { useState } from "react";
import { api, errorMessage, paths } from "@/client/api-client";
import { useProject } from "@/components/project/project-store";
import { useLiveResource } from "@/components/project/use-live-resource";
import { Avatar } from "@/components/ui/avatar";
import { PointsChip, PriorityBadge, TaskKey } from "@/components/ui/badges";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm";
import { LoadingBlock } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast";
import { toDayKey } from "@/domain/dates";
import type { BurndownDto, SprintDto, TaskDto } from "@/shared/dto";
import { SPRINT_STATUS_LABELS, STATUS_LABELS, formatSprintRange, plural } from "@/shared/labels";
import { BurndownChart } from "./burndown-chart";
import { SprintFormDialog } from "./sprint-form-dialog";

const byPosition = (a: TaskDto, b: TaskDto) => a.number - b.number;

export function BacklogView() {
  const { tasks, sprints, openCreateTask } = useProject();
  const [creating, setCreating] = useState(false);

  const active = sprints.find((s) => s.status === "active") ?? null;
  const planned = sprints.filter((s) => s.status === "planned");
  const closed = sprints.filter((s) => s.status === "closed").reverse();
  const backlog = tasks.filter((t) => t.sprintId === null && t.status !== "done").sort(byPosition);
  const tasksOf = (sprint: SprintDto) => tasks.filter((t) => t.sprintId === sprint.id).sort(byPosition);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Backlog i sprinty</h1>
          <p className="mt-1 text-sm text-ink-muted">Zaplanuj sprint, dobierz do niego zadania i śledź postęp na wykresie spalania.</p>
        </div>
        <Button variant="primary" onClick={() => setCreating(true)}>
          Nowy sprint
        </Button>
      </div>

      {active ? (
        <ActiveSprint sprint={active} tasks={tasksOf(active)} />
      ) : (
        <div className="rounded-xl border border-dashed border-line-strong px-5 py-6 text-sm text-ink-muted">
          {planned.length > 0
            ? "Żaden sprint nie trwa. Rozpocznij zaplanowany sprint poniżej, a tutaj pojawi się jego wykres spalania."
            : "Żaden sprint nie trwa. Zaplanuj pierwszy sprint: wybierz daty, dodaj zadania i ruszajcie."}
        </div>
      )}

      {planned.map((sprint) => (
        <PlannedSprint key={sprint.id} sprint={sprint} tasks={tasksOf(sprint)} canStart={!active} />
      ))}

      <section aria-labelledby="product-backlog" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="product-backlog" className="text-base font-semibold">
            Backlog produktu
          </h2>
          <span className="text-[13px] text-ink-subtle">
            {backlog.length} {plural(backlog.length, "zadanie", "zadania", "zadań")} bez sprintu
          </span>
          <span className="flex-1" />
          <Button size="sm" onClick={() => openCreateTask({ status: "backlog", sprintId: null })}>
            Dodaj do backlogu
          </Button>
        </div>
        {backlog.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line-strong px-5 py-6 text-sm text-ink-muted">
            Backlog jest pusty. Zapisuj tu pomysły i zadania, które czekają na swój sprint.
          </p>
        ) : (
          <TaskList tasks={backlog} />
        )}
      </section>

      {closed.length > 0 ? (
        <section aria-labelledby="closed-sprints" className="flex flex-col gap-2">
          <h2 id="closed-sprints" className="text-base font-semibold">
            Zakończone sprinty
          </h2>
          {closed.map((sprint) => {
            const sprintTasks = tasksOf(sprint);
            const done = sprintTasks.reduce((sum, t) => sum + (t.status === "done" ? (t.estimate ?? 0) : 0), 0);
            return (
              <details key={sprint.id} className="rounded-xl border border-line bg-surface">
                <summary className="cursor-pointer list-none rounded-xl px-4 py-3 text-sm">
                  <span className="font-medium">{sprint.name}</span>
                  <span className="ml-2 text-ink-subtle">{formatSprintRange(sprint.startDate, sprint.endDate)}</span>
                  <span className="ml-2 text-ink-subtle">· ukończono {done} pkt</span>
                </summary>
                <div className="border-t border-line px-2 py-2">
                  {sprintTasks.length > 0 ? <TaskList tasks={sprintTasks} bare /> : <p className="px-2 py-2 text-sm text-ink-subtle">Brak zadań.</p>}
                </div>
              </details>
            );
          })}
        </section>
      ) : null}

      <SprintFormDialog open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}

function SprintHeader({ sprint, tasks, children }: { sprint: SprintDto; tasks: TaskDto[]; children?: React.ReactNode }) {
  const total = tasks.reduce((sum, t) => sum + (t.estimate ?? 0), 0);
  const done = tasks.reduce((sum, t) => sum + (t.status === "done" ? (t.estimate ?? 0) : 0), 0);
  return (
    <div className="flex flex-col gap-3 border-b border-line px-4 py-3 sm:flex-row sm:items-start">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-semibold">{sprint.name}</h2>
          <span className="rounded border border-line-strong px-1.5 text-[11px] text-ink-muted">{SPRINT_STATUS_LABELS[sprint.status]}</span>
          <span className="text-[13px] text-ink-subtle">{formatSprintRange(sprint.startDate, sprint.endDate)}</span>
        </div>
        {sprint.goal ? <p className="mt-1 text-sm text-ink-muted">Cel: {sprint.goal}</p> : null}
        <p className="mt-1 text-[13px] text-ink-subtle">
          {tasks.length} {plural(tasks.length, "zadanie", "zadania", "zadań")} · ukończono {done} z {total} pkt
        </p>
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

function ActiveSprint({ sprint, tasks }: { sprint: SprintDto; tasks: TaskDto[] }) {
  const { project, mutate } = useProject();
  const toast = useToast();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const { data, error } = useLiveResource<{ burndown: BurndownDto }>(
    paths.sprintAction(project.id, sprint.id, "burndown"),
    () => true,
  );
  const unfinished = tasks.filter((t) => t.status !== "done").length;

  return (
    <section aria-label={`Aktywny sprint: ${sprint.name}`} className="rounded-xl border border-line bg-surface">
      <SprintHeader sprint={sprint} tasks={tasks}>
        <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
          Edytuj
        </Button>
        <Button
          size="sm"
          onClick={async () => {
            const ok = await confirm({
              title: `Zamknąć ${sprint.name}?`,
              message:
                unfinished > 0
                  ? `${unfinished} ${plural(unfinished, "niedokończone zadanie wróci", "niedokończone zadania wrócą", "niedokończonych zadań wróci")} do backlogu produktu.`
                  : "Wszystkie zadania są gotowe. Świetna robota!",
              confirmLabel: "Zamknij sprint",
              tone: "primary",
            });
            if (!ok) return;
            try {
              await mutate(() => api.post(paths.sprintAction(project.id, sprint.id, "close")));
              toast.show(`Zamknięto ${sprint.name}.`, "success");
            } catch (err) {
              toast.show(errorMessage(err), "error");
            }
          }}
        >
          Zamknij sprint
        </Button>
      </SprintHeader>
      <div className="px-4 py-4">
        <h3 className="mb-2 text-sm font-medium">Wykres spalania</h3>
        {error ? <p className="text-sm text-danger">{error}</p> : null}
        {data ? (
          data.burndown.totalPoints === 0 ? (
            <p className="text-sm text-ink-muted">Wykres pojawi się, gdy zadania w sprincie dostaną estymacje w punktach.</p>
          ) : (
            <BurndownChart data={data.burndown} today={toDayKey(new Date())} />
          )
        ) : error ? null : (
          <LoadingBlock label="Wczytywanie wykresu…" />
        )}
      </div>
      <div className="border-t border-line px-2 py-2">
        {tasks.length > 0 ? (
          <TaskList tasks={tasks} bare />
        ) : (
          <p className="px-2 py-3 text-sm text-ink-muted">Sprint nie ma jeszcze zadań. Dodaj je z backlogu produktu poniżej.</p>
        )}
      </div>
      <SprintFormDialog open={editing} onClose={() => setEditing(false)} sprint={sprint} />
    </section>
  );
}

function PlannedSprint({ sprint, tasks, canStart }: { sprint: SprintDto; tasks: TaskDto[]; canStart: boolean }) {
  const { project, mutate } = useProject();
  const toast = useToast();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);

  return (
    <section aria-label={`Zaplanowany sprint: ${sprint.name}`} className="rounded-xl border border-line bg-surface">
      <SprintHeader sprint={sprint} tasks={tasks}>
        <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
          Edytuj
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={async () => {
            const ok = await confirm({
              title: `Usunąć ${sprint.name}?`,
              message: "Zadania z tego sprintu nie znikną – wrócą do backlogu produktu.",
              confirmLabel: "Usuń sprint",
            });
            if (!ok) return;
            try {
              await mutate(() => api.delete(paths.sprint(project.id, sprint.id)));
            } catch (err) {
              toast.show(errorMessage(err), "error");
            }
          }}
        >
          Usuń
        </Button>
        <Button
          size="sm"
          variant="primary"
          disabled={!canStart}
          title={canStart ? undefined : "Najpierw zamknij aktywny sprint."}
          onClick={async () => {
            try {
              await mutate(() => api.post(paths.sprintAction(project.id, sprint.id, "start")));
              toast.show(`${sprint.name} wystartował. Powodzenia!`, "success");
            } catch (err) {
              toast.show(errorMessage(err), "error");
            }
          }}
        >
          Rozpocznij sprint
        </Button>
      </SprintHeader>
      <div className="px-2 py-2">
        {tasks.length > 0 ? (
          <TaskList tasks={tasks} bare />
        ) : (
          <p className="px-2 py-3 text-sm text-ink-muted">Wybierz ten sprint przy zadaniach w backlogu produktu, żeby je tu przenieść.</p>
        )}
      </div>
      <SprintFormDialog open={editing} onClose={() => setEditing(false)} sprint={sprint} />
    </section>
  );
}

function TaskList({ tasks, bare = false }: { tasks: TaskDto[]; bare?: boolean }) {
  return (
    <ul className={`flex flex-col ${bare ? "" : "rounded-xl border border-line bg-surface px-2 py-1"}`}>
      {tasks.map((task) => (
        <TaskRow key={task.id} task={task} />
      ))}
    </ul>
  );
}

function TaskRow({ task }: { task: TaskDto }) {
  const { project, sprints, memberName, openTask, mutate } = useProject();
  const toast = useToast();
  const openSprints = sprints.filter((s) => s.status !== "closed");
  const sprintClosed = sprints.find((s) => s.id === task.sprintId)?.status === "closed";

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-2 py-2 hover:bg-surface-hover" data-testid="backlog-row">
      <button type="button" onClick={() => openTask(task.number)} className="flex w-full min-w-0 items-center gap-2 rounded text-left sm:w-auto sm:flex-1">
        <TaskKey value={task.key} className="shrink-0" />
        <span className={`truncate text-sm ${task.status === "done" ? "text-ink-muted line-through decoration-ink-subtle/50" : ""}`}>{task.title}</span>
      </button>
      <span className="text-[12px] text-ink-subtle">{STATUS_LABELS[task.status]}</span>
      <PriorityBadge priority={task.priority} />
      <PointsChip points={task.estimate} />
      <Avatar name={memberName(task.assigneeId)} size={22} />
      {sprintClosed ? null : (
        <select
          aria-label={`Sprint dla ${task.key}`}
          value={task.sprintId ?? ""}
          onChange={async (event) => {
            try {
              await mutate(() => api.patch(paths.task(project.id, task.id), { sprintId: event.target.value || null }));
            } catch (err) {
              toast.show(errorMessage(err), "error");
            }
          }}
          className="h-7 max-w-40 rounded-md border border-line-strong bg-surface px-2 text-[12px] text-ink-muted focus:outline-2 focus:outline-offset-0 focus:outline-accent"
        >
          <option value="">Backlog produktu</option>
          {openSprints.map((sprint) => (
            <option key={sprint.id} value={sprint.id}>
              {sprint.name}
            </option>
          ))}
        </select>
      )}
    </li>
  );
}
