"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ApiError, api, paths } from "@/client/api-client";
import { getRealtimeTransport } from "@/client/realtime/create-transport";
import type { RealtimeListener, RealtimeTransport } from "@/client/realtime/transport";
import { useToast } from "@/components/ui/toast";
import type { TaskStatus } from "@/domain/model";
import type { ProjectDto, SprintDto, TaskDto } from "@/shared/dto";

/**
 * Client-side state of an open project (project, members, tasks, sprints).
 *
 * Seeded with server-rendered data, then kept fresh: every realtime signal triggers a refetch
 * through the REST API. Components that keep their own data (comments, poker) can subscribe
 * to the same signals via `subscribe` (observer).
 */

export interface CurrentUser {
  id: string;
  name: string;
  isGuest: boolean;
}

export interface ProjectSnapshot {
  project: ProjectDto;
  tasks: TaskDto[];
  sprints: SprintDto[];
}

export interface CreateTaskDefaults {
  status?: TaskStatus;
  sprintId?: string | null;
}

interface ProjectStore extends ProjectSnapshot {
  currentUser: CurrentUser;
  realtimeKind: RealtimeTransport["kind"];
  refresh: () => Promise<void>;
  /** Runs a mutation, then refreshes; refreshes started meanwhile do not overwrite optimistic state. */
  mutate: <T>(run: () => Promise<T>) => Promise<T>;
  setTasks: (update: (tasks: TaskDto[]) => TaskDto[]) => void;
  subscribe: (listener: RealtimeListener) => () => void;
  memberName: (userId: string | null) => string | null;
  openTaskNumber: number | null;
  openTask: (taskNumber: number) => void;
  closeTask: () => void;
  createDefaults: CreateTaskDefaults | null;
  openCreateTask: (defaults?: CreateTaskDefaults) => void;
  closeCreateTask: () => void;
}

const ProjectContext = createContext<ProjectStore | null>(null);

export function ProjectProvider({
  initial,
  currentUser,
  children,
}: {
  initial: ProjectSnapshot;
  currentUser: CurrentUser;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const toast = useToast();
  const searchParams = useSearchParams();
  const [snapshot, setSnapshot] = useState<ProjectSnapshot>(initial);
  const [openTaskNumber, setOpenTaskNumber] = useState<number | null>(() => parseTaskNumber(searchParams.get("task")));
  const [createDefaults, setCreateDefaults] = useState<CreateTaskDefaults | null>(null);
  const projectId = initial.project.id;

  const listeners = useRef(new Set<RealtimeListener>());
  const pendingMutations = useRef(0);
  const mutationSeq = useRef(0);
  const refreshing = useRef<Promise<void> | null>(null);
  const refreshAgain = useRef(false);

  const refresh = useCallback(async (): Promise<void> => {
    if (refreshing.current) {
      refreshAgain.current = true;
      return refreshing.current;
    }
    const run = async () => {
      do {
        refreshAgain.current = false;
        const seqAtStart = mutationSeq.current;
        try {
          const [{ project }, { tasks }, { sprints }] = await Promise.all([
            api.get<{ project: ProjectDto }>(paths.project(projectId)),
            api.get<{ tasks: TaskDto[] }>(paths.tasks(projectId)),
            api.get<{ sprints: SprintDto[] }>(paths.sprints(projectId)),
          ]);
          // A mutation started while we were fetching: our data may predate it, so fetch again.
          if (pendingMutations.current > 0 || seqAtStart !== mutationSeq.current) {
            refreshAgain.current = pendingMutations.current === 0;
            continue;
          }
          setSnapshot({ project, tasks, sprints });
        } catch (error) {
          if (error instanceof ApiError && (error.status === 404 || error.status === 401)) {
            toast.show(
              error.status === 401 ? "Sesja wygasła. Zaloguj się ponownie." : "Nie masz już dostępu do tego projektu.",
              "error",
            );
            router.push(error.status === 401 ? "/login" : "/projects");
            return;
          }
          // Transient problem: the next signal will try again.
        }
      } while (refreshAgain.current);
    };
    refreshing.current = run().finally(() => {
      refreshing.current = null;
    });
    return refreshing.current;
  }, [projectId, router, toast]);

  const mutate = useCallback(
    async <T,>(work: () => Promise<T>): Promise<T> => {
      pendingMutations.current += 1;
      mutationSeq.current += 1;
      try {
        return await work();
      } finally {
        pendingMutations.current -= 1;
        void refresh();
      }
    },
    [refresh],
  );

  // Realtime: refresh on every signal and fan the signal out to local subscribers. The version of
  // the server-rendered data is passed on, so a change made by someone else between rendering and
  // subscribing (a few hundred milliseconds with a remote database) still triggers a refresh.
  const renderedVersion = useRef(initial.project.version);
  useEffect(() => {
    const transport = getRealtimeTransport();
    const currentListeners = listeners.current;
    return transport.subscribe(
      projectId,
      (signal) => {
        void refresh();
        currentListeners.forEach((listener) => listener(signal));
      },
      renderedVersion.current,
    );
  }, [projectId, refresh]);

  // Keep the open task in the URL (?task=14) so it can be shared and the back button works.
  const syncUrl = useCallback((taskNumber: number | null) => {
    const url = new URL(window.location.href);
    if (taskNumber === null) url.searchParams.delete("task");
    else url.searchParams.set("task", String(taskNumber));
    window.history.pushState(null, "", url);
  }, []);

  useEffect(() => {
    const onPop = () => setOpenTaskNumber(parseTaskNumber(new URL(window.location.href).searchParams.get("task")));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const subscribe = useCallback((listener: RealtimeListener) => {
    listeners.current.add(listener);
    return () => {
      listeners.current.delete(listener);
    };
  }, []);

  const store = useMemo<ProjectStore>(() => {
    const names = new Map(snapshot.project.members.map((m) => [m.userId, m.name]));
    return {
      ...snapshot,
      currentUser,
      realtimeKind: getRealtimeTransport().kind,
      refresh,
      mutate,
      setTasks: (update) => setSnapshot((current) => ({ ...current, tasks: update(current.tasks) })),
      subscribe,
      memberName: (userId) => (userId ? (names.get(userId) ?? "Była osoba z zespołu") : null),
      openTaskNumber,
      openTask: (taskNumber) => {
        setOpenTaskNumber(taskNumber);
        syncUrl(taskNumber);
      },
      closeTask: () => {
        setOpenTaskNumber(null);
        syncUrl(null);
      },
      createDefaults,
      openCreateTask: (defaults = {}) => setCreateDefaults(defaults),
      closeCreateTask: () => setCreateDefaults(null),
    };
  }, [snapshot, currentUser, refresh, mutate, subscribe, openTaskNumber, createDefaults, syncUrl]);

  return <ProjectContext.Provider value={store}>{children}</ProjectContext.Provider>;
}

function parseTaskNumber(value: string | null): number | null {
  const number = Number(value);
  return value && Number.isInteger(number) && number > 0 ? number : null;
}

export function useProject(): ProjectStore {
  const context = useContext(ProjectContext);
  if (!context) throw new Error("useProject must be used inside <ProjectProvider>");
  return context;
}
