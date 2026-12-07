import { DEFAULT_POLL_INTERVAL_MS, PollingTransport } from "./polling-transport";
import { SupabaseRealtimeTransport } from "./supabase-transport";
import type { RealtimeTransport } from "./transport";

/**
 * Factory choosing the realtime transport from public configuration:
 * Supabase Realtime when NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are set,
 * polling otherwise (local development, tests).
 */
export function createRealtimeTransport(config = publicRealtimeConfig()): RealtimeTransport {
  const polling = new PollingTransport(config.pollIntervalMs);
  if (config.supabaseUrl && config.supabaseAnonKey) {
    return new SupabaseRealtimeTransport(config.supabaseUrl, config.supabaseAnonKey, polling);
  }
  return polling;
}

export function publicRealtimeConfig() {
  // NEXT_PUBLIC_* values are inlined into the browser bundle at build time.
  const interval = Number(process.env.NEXT_PUBLIC_POLL_INTERVAL_MS);
  return {
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
    pollIntervalMs: Number.isFinite(interval) && interval >= 500 ? interval : DEFAULT_POLL_INTERVAL_MS,
  };
}

let shared: RealtimeTransport | null = null;

/** One transport per browser tab. */
export function getRealtimeTransport(): RealtimeTransport {
  shared ??= createRealtimeTransport();
  return shared;
}
