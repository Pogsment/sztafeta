import { afterEach, describe, expect, it, vi } from "vitest";
import { PollingTransport } from "@/client/realtime/polling-transport";
import type { RealtimeSignal } from "@/client/realtime/transport";

async function firstPoll(knownVersion: number | undefined, serverVersion: number): Promise<RealtimeSignal[]> {
  const signals: RealtimeSignal[] = [];
  const fetchVersion = vi.fn(async () => serverVersion);
  const stop = new PollingTransport(60_000, fetchVersion).subscribe("p1", (signal) => signals.push(signal), knownVersion);
  await vi.waitFor(() => expect(fetchVersion).toHaveBeenCalledTimes(1));
  await Promise.resolve();
  stop();
  return signals;
}

describe("PollingTransport", () => {
  afterEach(() => vi.restoreAllMocks());

  it("reports a change made between rendering the data and the first poll", async () => {
    expect(await firstPoll(7, 8)).toEqual([{ topic: "resync", entityId: null }]);
  });

  it("stays quiet when the data is current", async () => {
    expect(await firstPoll(7, 7)).toEqual([]);
  });

  it("without a known version the first poll only sets the baseline", async () => {
    expect(await firstPoll(undefined, 8)).toEqual([]);
  });
});
