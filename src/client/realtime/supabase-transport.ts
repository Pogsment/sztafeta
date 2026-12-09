import type { SupabaseClient } from "@supabase/supabase-js";
import { CHANGE_EVENT, CHANGE_TOPICS, projectChannelName, type ChangePayload } from "@/shared/realtime";
import type { RealtimeListener, RealtimeTransport } from "./transport";

/**
 * Push transport using Supabase Realtime Broadcast (public channels, anon key).
 *
 * The server publishes `changed` events (see SupabaseBroadcastPublisher); this transport
 * forwards them to listeners. If the websocket cannot be established or drops, it falls back
 * to the polling transport for that subscription, and asks listeners to resync after a
 * reconnect, because broadcasts sent while disconnected are not replayed.
 *
 * NOTE: not verified against a live Supabase project during development.
 */
export class SupabaseRealtimeTransport implements RealtimeTransport {
  readonly kind = "supabase" as const;
  private clientPromise: Promise<SupabaseClient> | null = null;

  constructor(
    private readonly url: string,
    private readonly anonKey: string,
    private readonly fallback: RealtimeTransport,
  ) {}

  private client(): Promise<SupabaseClient> {
    this.clientPromise ??= import("@supabase/supabase-js").then(({ createClient }) =>
      createClient(this.url, this.anonKey, { auth: { persistSession: false, autoRefreshToken: false } }),
    );
    return this.clientPromise;
  }

  subscribe(projectId: string, listener: RealtimeListener, knownVersion?: number): () => void {
    let stopped = false;
    let stopFallback: (() => void) | null = null;
    let wasSubscribed = false;
    let cleanup: (() => void) | null = null;

    const startFallback = () => {
      if (!stopped && !stopFallback) stopFallback = this.fallback.subscribe(projectId, listener, knownVersion);
    };
    const stopFallbackIfRunning = () => {
      stopFallback?.();
      stopFallback = null;
    };

    this.client()
      .then((client) => {
        if (stopped) return;
        const channel = client
          .channel(projectChannelName(projectId), { config: { broadcast: { self: false } } })
          .on("broadcast", { event: CHANGE_EVENT }, (message) => {
            const payload = message.payload as Partial<ChangePayload> | undefined;
            const topic = payload?.topic && (CHANGE_TOPICS as readonly string[]).includes(payload.topic) ? payload.topic : "resync";
            listener({ topic, entityId: typeof payload?.entityId === "string" ? payload.entityId : null });
          })
          .subscribe((status) => {
            if (status === "SUBSCRIBED") {
              stopFallbackIfRunning();
              // After a reconnect we may have missed broadcasts: refresh once.
              if (wasSubscribed) listener({ topic: "resync", entityId: null });
              wasSubscribed = true;
            } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
              startFallback();
            }
          });
        cleanup = () => void client.removeChannel(channel);
      })
      .catch(() => startFallback());

    return () => {
      stopped = true;
      stopFallbackIfRunning();
      cleanup?.();
    };
  }
}
