import type { ChangeTopic } from "@/shared/realtime";

/**
 * Browser side of the realtime mechanism. A transport delivers "something changed in this
 * project" signals; listeners react by refetching data through the REST API.
 *
 * Two interchangeable implementations (strategy pattern), chosen by `createRealtimeTransport`:
 *  - SupabaseRealtimeTransport: websocket push via Supabase Realtime Broadcast,
 *  - PollingTransport: asks /api/projects/{id}/version every few seconds.
 */

export interface RealtimeSignal {
  /** "resync" means "the transport may have missed signals; refresh everything". */
  topic: ChangeTopic | "resync";
  entityId: string | null;
}

export type RealtimeListener = (signal: RealtimeSignal) => void;

export interface RealtimeTransport {
  readonly kind: "supabase" | "polling";
  /** Starts listening to a project's changes; returns a function that stops listening. */
  subscribe(projectId: string, listener: RealtimeListener): () => void;
}
