"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Avatar } from "@/components/ui/avatar";
import { LabelChip, PointsChip, PriorityBadge, TaskKey } from "@/components/ui/badges";
import type { TaskDto } from "@/shared/dto";

interface CardProps {
  task: TaskDto;
  assigneeName: string | null;
}

/** Visual content of a card, shared by the sortable card and the drag overlay. */
export function TaskCardContent({ task, assigneeName }: CardProps) {
  const done = task.status === "done";
  return (
    <>
      <div className="flex items-center gap-2">
        <TaskKey value={task.key} />
        {done ? (
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--success)" strokeWidth="2.5" aria-label="Gotowe" role="img">
            <path d="m5 12.5 4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ) : null}
        <span className="flex-1" />
        <PriorityBadge priority={task.priority} />
      </div>
      <p className={`mt-1.5 text-sm leading-snug ${done ? "text-ink-muted" : "text-ink"}`}>{task.title}</p>
      {task.labels.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-1">
          {task.labels.slice(0, 3).map((label) => (
            <LabelChip key={label} label={label} />
          ))}
        </div>
      ) : null}
      <div className="mt-2.5 flex items-center gap-2 text-[12px] text-ink-subtle">
        {task.hasOpenPokerRound ? (
          <span className="inline-flex items-center gap-1 rounded border border-accent/40 px-1.5 text-accent" title="Trwa planning poker">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <rect x="4" y="3" width="11" height="15" rx="2" />
              <path d="M9 21h9a2 2 0 0 0 2-2V8" strokeLinecap="round" />
            </svg>
            estymacja
          </span>
        ) : null}
        {task.commentCount > 0 ? (
          <span className="inline-flex items-center gap-1" title={`Komentarze: ${task.commentCount}`}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
              <path d="M4 5h16v11H9l-5 4V5Z" strokeLinejoin="round" />
            </svg>
            <span className="tabular">{task.commentCount}</span>
            <span className="sr-only">komentarzy</span>
          </span>
        ) : null}
        <span className="flex-1" />
        <PointsChip points={task.estimate} />
        <Avatar name={assigneeName} size={22} />
      </div>
    </>
  );
}

const cardClasses = "block w-full rounded-lg border border-line bg-surface p-3 text-left";

/** A board card: drag with the mouse/touch, or focus it and press Space to pick it up; Enter opens it. */
export function SortableTaskCard({ task, assigneeName, onOpen }: CardProps & { onOpen: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id });

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`${cardClasses} cursor-grab touch-manipulation hover:border-line-strong focus-visible:border-accent active:cursor-grabbing ${
        isDragging ? "opacity-40" : ""
      }`}
      {...attributes}
      {...listeners}
      aria-roledescription="zadanie do przeciągnięcia"
      aria-describedby="board-dnd-instructions"
      aria-label={`${task.key}: ${task.title}`}
      data-testid="task-card"
      data-task-key={task.key}
      onClick={onOpen}
      onKeyDown={(event) => {
        listeners?.onKeyDown?.(event);
        if (event.key === "Enter" && !event.defaultPrevented) onOpen();
      }}
    >
      <TaskCardContent task={task} assigneeName={assigneeName} />
    </li>
  );
}

export function TaskCardOverlay(props: CardProps) {
  return (
    <div className={`${cardClasses} w-[280px] cursor-grabbing border-accent`}>
      <TaskCardContent {...props} />
    </div>
  );
}
