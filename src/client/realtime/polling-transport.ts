import { paths } from "@/client/api-client";
import type { RealtimeListener, RealtimeTransport } from "./transport";

export const DEFAULT_POLL_INTERVAL_MS = 2500;

type FetchVersion = (projectId: string) => Promise<number | null>;

const fetchVersionFromApi: FetchVersion = async (projectId) => {
  const response = await fetch(paths.projectVersion(projectId), { cache: "no-store", credentials: "same-origin" });
  if (!response.ok) return null;
  const body = (await response.json()) as { version: number };
  return body.version;
};

/**
 * Fallback transport: polls the project's change counter. Cheap (one tiny authorised GET per
 * interval), works everywhere, needs no external service. Pauses while the tab is hidden and
 * checks immediately when it becomes visible again.
 */
export class PollingTransport implements RealtimeTransport {
  readonly kind = "polling" as const;

  constructor(
    private readonly intervalMs: number = DEFAULT_POLL_INTERVAL_MS,
    private readonly fetchVersion: FetchVersion = fetchVersionFromApi,
  ) {}

  subscribe(projectId: string, listener: RealtimeListener, knownVersion?: number): () => void {
    // Without a known version the first poll only sets the baseline.
    let lastVersion: number | null = knownVersion ?? null;
    let stopped = false;
    let inFlight = false;

    const poll = async () => {
      if (stopped || inFlight || (typeof document !== "undefined" && document.hidden)) return;
      inFlight = true;
      try {
        const version = await this.fetchVersion(projectId);
        if (stopped || version === null) return;
        if (lastVersion !== null && version !== lastVersion) listener({ topic: "resync", entityId: null });
        lastVersion = version;
      } catch {
        // Network hiccup: try again on the next tick.
      } finally {
        inFlight = false;
      }
    };

    const onVisibility = () => {
      if (!document.hidden) void poll();
    };

    void poll();
    const timer = setInterval(() => void poll(), this.intervalMs);
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisibility);

    return () => {
      stopped = true;
      clearInterval(timer);
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVisibility);
    };
  }
}
