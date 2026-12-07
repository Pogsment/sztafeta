"use client";

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { useMemo, useState } from "react";
import { api, errorMessage, paths } from "@/client/api-client";
import { useProject } from "@/components/project/project-store";
import { useToast } from "@/components/ui/toast";
import { TASK_STATUSES, type TaskStatus } from "@/domain/model";
import { indexInFullColumn, positionForIndex } from "@/domain/ordering";
import type { TaskDto } from "@/shared/dto";
import { STATUS_LABELS, plural } from "@/shared/labels";
import { SortableTaskCard, TaskCardOverlay } from "./task-card";

type Columns = Record<TaskStatus, string[]>;
type Filter = "all" | "sprint" | "mine";

const COLUMN_PREFIX = "column:";

function groupByStatus(tasks: TaskDto[]): Columns {
  const columns: Columns = { backlog: [], todo: [], in_progress: [], done: [] };
  const sorted = [...tasks].sort((a, b) => a.position - b.position || a.number - b.number);
  for (const task of sorted) columns[task.status].push(task.id);
  return columns;
}

export function BoardView() {
  const { project, tasks, currentUser, memberName, openTask, openCreateTask, setTasks, mutate } = useProject();
  const toast = useToast();
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [dragColumns, setDragColumns] = useState<Columns | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);

  const taskById = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);
  const visibleTasks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tasks.filter((task) => {
      if (filter === "sprint" && (!project.activeSprint || task.sprintId !== project.activeSprint.id)) return false;
      if (filter === "mine" && task.assigneeId !== currentUser.id) return false;
      if (q && !`${task.key} ${task.title} ${task.labels.join(" ")}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [tasks, filter, query, project.activeSprint, currentUser.id]);
  const visibleColumns = useMemo(() => groupByStatus(visibleTasks), [visibleTasks]);
  const columns = dragColumns ?? visibleColumns;

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      // Space picks up and drops; Enter stays free for opening the task.
      keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space"] },
    }),
  );

  const findColumn = (id: UniqueIdentifier, source: Columns): TaskStatus | null => {
    const value = String(id);
    if (value.startsWith(COLUMN_PREFIX)) return value.slice(COLUMN_PREFIX.length) as TaskStatus;
    return TASK_STATUSES.find((status) => source[status].includes(value)) ?? null;
  };

  const onDragStart = ({ active }: DragStartEvent) => {
    setActiveId(String(active.id));
    setDragColumns(visibleColumns);
  };

  // Moving over another column: move the card there in the local drag state.
  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over || !dragColumns) return;
    const from = findColumn(active.id, dragColumns);
    const to = findColumn(over.id, dragColumns);
    if (!from || !to || from === to) return;
    setDragColumns((current) => {
      if (!current) return current;
      const target = current[to];
      const overIndex = target.indexOf(String(over.id));
      const activeTop = active.rect.current.translated?.top ?? 0;
      const below = overIndex >= 0 && activeTop > over.rect.top + over.rect.height / 2;
      const index = overIndex >= 0 ? overIndex + (below ? 1 : 0) : target.length;
      return {
        ...current,
        [from]: current[from].filter((id) => id !== active.id),
        [to]: [...target.slice(0, index), String(active.id), ...target.slice(index)],
      };
    });
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const finalColumns = dragColumns;
    setActiveId(null);
    setDragColumns(null);
    if (!over || !finalColumns) return;

    const movedId = String(active.id);
    const status = findColumn(movedId, finalColumns);
    if (!status) return;
    let visibleOrder = finalColumns[status];
    const overIndex = visibleOrder.indexOf(String(over.id));
    const currentIndex = visibleOrder.indexOf(movedId);
    if (overIndex >= 0 && overIndex !== currentIndex) visibleOrder = arrayMove(visibleOrder, currentIndex, overIndex);

    const task = taskById.get(movedId);
    if (!task) return;
    const fullColumn = tasks
      .filter((t) => t.status === status && t.id !== movedId)
      .sort((a, b) => a.position - b.position || a.number - b.number);
    const index = indexInFullColumn(
      fullColumn.map((t) => t.id),
      visibleOrder,
      movedId,
    );

    const originalColumn = tasks
      .filter((t) => t.status === task.status)
      .sort((a, b) => a.position - b.position || a.number - b.number)
      .map((t) => t.id);
    if (task.status === status && originalColumn.indexOf(movedId) === index) return; // dropped where it was

    // Optimistic update: show the card in its new place right away.
    const result = positionForIndex(
      fullColumn.map((t) => t.position),
      index,
    );
    const optimisticPosition = result.kind === "position" ? result.position : (fullColumn[index - 1]?.position ?? 0) + 1e-9;
    setTasks((all) => all.map((t) => (t.id === movedId ? { ...t, status, position: optimisticPosition } : t)));

    void mutate(() => api.post(paths.moveTask(project.id, movedId), { status, index })).catch((error: unknown) => {
      toast.show(`Nie udało się przenieść zadania. ${errorMessage(error)}`, "error");
    });
  };

  const titleOf = (id: UniqueIdentifier) => {
    const task = taskById.get(String(id));
    return task ? `${task.key} „${task.title}”` : "zadanie";
  };
  const placeOf = (id: UniqueIdentifier | undefined) => {
    if (!id || !dragColumns) return "";
    const status = findColumn(id, dragColumns);
    if (!status) return "";
    const position = String(id).startsWith(COLUMN_PREFIX) ? dragColumns[status].length : dragColumns[status].indexOf(String(id)) + 1;
    return `kolumna ${STATUS_LABELS[status]}, pozycja ${Math.max(position, 1)}`;
  };
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Podniesiono ${titleOf(active.id)}.`,
    onDragOver: ({ active, over }) => (over ? `${titleOf(active.id)}: ${placeOf(over.id)}.` : `${titleOf(active.id)} poza kolumnami.`),
    onDragEnd: ({ active, over }) => (over ? `Upuszczono ${titleOf(active.id)}: ${placeOf(over.id)}.` : `Upuszczono ${titleOf(active.id)}.`),
    onDragCancel: ({ active }) => `Anulowano przenoszenie ${titleOf(active.id)}.`,
  };

  const activeTask = activeId ? taskById.get(activeId) : undefined;
  const filtered = filter !== "all" || query.trim() !== "";

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
        <div role="radiogroup" aria-label="Pokaż zadania" className="inline-flex rounded-md border border-line-strong p-0.5">
          {(
            [
              ["all", "Wszystkie"],
              ["sprint", "Aktywny sprint"],
              ["mine", "Moje"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={filter === value}
              onClick={() => setFilter(value)}
              className={`rounded px-2.5 py-1 text-[13px] ${filter === value ? "bg-accent-soft font-medium text-accent" : "text-ink-muted hover:text-ink"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="relative">
          <span className="sr-only">Szukaj zadań</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Szukaj po tytule, kluczu, etykiecie"
            className="h-8 w-64 max-w-full rounded-md border border-line-strong bg-surface px-3 text-[13px] placeholder:text-ink-subtle focus:outline-2 focus:outline-offset-0 focus:outline-accent"
          />
        </label>
        {filter === "sprint" && !project.activeSprint ? (
          <span className="text-[13px] text-ink-subtle">Żaden sprint nie jest teraz aktywny.</span>
        ) : null}
        <p className="ml-auto hidden text-[12px] text-ink-subtle lg:block">Przeciągnij kartę albo zaznacz ją i naciśnij spację.</p>
      </div>

      <p id="board-dnd-instructions" className="sr-only">
        Naciśnij Enter, aby otworzyć zadanie. Naciśnij spację, aby je podnieść, przesuń strzałkami do innej pozycji lub kolumny i naciśnij
        spację, aby upuścić. Escape anuluje przenoszenie.
      </p>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={() => {
          setActiveId(null);
          setDragColumns(null);
        }}
        accessibility={{
          announcements,
          screenReaderInstructions: { draggable: "Naciśnij spację, aby podnieść zadanie. Strzałki przesuwają, spacja upuszcza, Escape anuluje." },
        }}
      >
        <div
          className="relative flex min-h-0 flex-1 snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-6 sm:px-6 lg:snap-none"
          role="region"
          aria-label="Tablica zadań"
        >
          {TASK_STATUSES.map((status) => (
            <BoardColumn
              key={status}
              status={status}
              ids={columns[status]}
              taskById={taskById}
              filtered={filtered}
              memberName={memberName}
              onOpen={openTask}
              onAdd={() => openCreateTask({ status })}
            />
          ))}
        </div>
        <DragOverlay dropAnimation={null}>
          {activeTask ? <TaskCardOverlay task={activeTask} assigneeName={memberName(activeTask.assigneeId)} /> : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}

function BoardColumn({
  status,
  ids,
  taskById,
  filtered,
  memberName,
  onOpen,
  onAdd,
}: {
  status: TaskStatus;
  ids: string[];
  taskById: Map<string, TaskDto>;
  filtered: boolean;
  memberName: (id: string | null) => string | null;
  onOpen: (taskNumber: number) => void;
  onAdd: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `${COLUMN_PREFIX}${status}` });
  const tasks = ids.map((id) => taskById.get(id)).filter((t): t is TaskDto => Boolean(t));
  const points = tasks.reduce((sum, t) => sum + (t.estimate ?? 0), 0);
  const headingId = `column-${status}`;

  return (
    <section
      aria-labelledby={headingId}
      className={`flex w-[82vw] max-w-[320px] min-w-[260px] shrink-0 snap-start flex-col rounded-xl border bg-surface-muted sm:w-[300px] lg:w-auto lg:max-w-none lg:flex-1 ${
        isOver ? "border-accent/60" : "border-line"
      }`}
      data-testid={`column-${status}`}
    >
      <header className="flex items-center gap-2 px-3 pt-3 pb-2">
        {status === "done" ? <span className="size-2 rounded-full bg-success" aria-hidden /> : null}
        <h2 id={headingId} className="text-[13px] font-semibold">
          {STATUS_LABELS[status]}
        </h2>
        <span className="text-[12px] text-ink-subtle tabular" aria-label={`${tasks.length} ${plural(tasks.length, "zadanie", "zadania", "zadań")}`}>
          {tasks.length}
        </span>
        <span className="flex-1" />
        <span className="font-mono text-[11px] text-ink-subtle tabular" title="Suma punktów">
          {points} pkt
        </span>
      </header>
      <SortableContext id={status} items={ids} strategy={verticalListSortingStrategy}>
        <ul ref={setNodeRef} className="flex min-h-24 flex-1 flex-col gap-2 px-2 pb-2" aria-labelledby={headingId}>
          {tasks.map((task) => (
            <SortableTaskCard key={task.id} task={task} assigneeName={memberName(task.assigneeId)} onOpen={() => onOpen(task.number)} />
          ))}
          {tasks.length === 0 ? (
            <li className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-line-strong px-3 py-6 text-center text-[13px] text-ink-subtle">
              {filtered ? "Brak pasujących zadań" : status === "done" ? "Tu trafią skończone zadania" : "Przeciągnij tu zadanie"}
            </li>
          ) : null}
        </ul>
      </SortableContext>
      <button
        type="button"
        onClick={onAdd}
        className="mx-2 mb-2 flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[13px] text-ink-muted hover:bg-surface-hover hover:text-ink"
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
          <path d="M12 5v14M5 12h14" strokeLinecap="round" />
        </svg>
        Dodaj zadanie
        <span className="sr-only">do kolumny {STATUS_LABELS[status]}</span>
      </button>
    </section>
  );
}
