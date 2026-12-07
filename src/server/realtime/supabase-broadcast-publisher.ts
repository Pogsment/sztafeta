import { CHANGE_EVENT, projectChannelName, type ChangePayload } from "@/shared/realtime";
import type { ChangePublisher, ChangeSignal } from "./change-publisher";

/**
 * Publishes change signals through Supabase Realtime Broadcast using its HTTP endpoint
 * (`channel.httpSend`), which needs no open websocket and therefore suits serverless functions.
 *
 * Only active when NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are configured.
 * Channels are public (no Supabase Auth in this app), which is acceptable because the payload
 * carries only a topic name and an opaque id, never project data.
 */
export class SupabaseBroadcastPublisher implements ChangePublisher {
  constructor(
    private readonly url: string,
    private readonly apiKey: string,
    private readonly timeoutMs = 2000,
  ) {}

  async publish(signal: ChangeSignal): Promise<void> {
    const { createClient } = await import("@supabase/supabase-js");
    const client = createClient(this.url, this.apiKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const channel = client.channel(projectChannelName(signal.projectId));
    try {
      const result = await channel.httpSend(
        CHANGE_EVENT,
        { topic: signal.topic, entityId: signal.entityId ?? null } satisfies ChangePayload,
        { timeout: this.timeoutMs },
      );
      if (!result.success) {
        throw new Error(`Supabase broadcast failed (${result.status}): ${result.error}`);
      }
    } finally {
      await client.removeChannel(channel);
    }
  }
}
