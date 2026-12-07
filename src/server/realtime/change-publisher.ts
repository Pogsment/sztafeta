import type { ProjectRepository } from "@/server/repositories/project-repository";
import type { ChangeTopic } from "@/shared/realtime";

export type { ChangeTopic };

/**
 * Server side of the realtime mechanism (observer / publish-subscribe).
 *
 * After every successful mutation a service publishes a lightweight "something changed in
 * project X (topic Y)" signal. Subscribed browsers react by refetching through the regular,
 * authorised REST API, so no project data ever travels over the realtime channel.
 */

export interface ChangeSignal {
  projectId: string;
  topic: ChangeTopic;
  /** Optional id of the affected entity (task id, sprint id...), never its contents. */
  entityId?: string;
}

export interface ChangePublisher {
  publish(signal: ChangeSignal): Promise<void>;
}

/**
 * Bumps the project's version counter. Always active: it is what the polling fallback
 * watches, and it lets websocket clients resynchronise after a reconnect.
 */
export class VersionCounterPublisher implements ChangePublisher {
  constructor(private readonly projects: ProjectRepository) {}

  async publish(signal: ChangeSignal): Promise<void> {
    await this.projects.bumpVersion(signal.projectId);
  }
}

/** Fans one signal out to several publishers; a failing publisher never breaks a request. */
export class CompositeChangePublisher implements ChangePublisher {
  constructor(
    private readonly publishers: readonly ChangePublisher[],
    private readonly onError: (error: unknown) => void = (error) => console.error("[realtime] publish failed", error),
  ) {}

  async publish(signal: ChangeSignal): Promise<void> {
    const results = await Promise.allSettled(this.publishers.map((p) => p.publish(signal)));
    for (const result of results) {
      if (result.status === "rejected") this.onError(result.reason);
    }
  }
}

/** Test double: remembers published signals. */
export class RecordingChangePublisher implements ChangePublisher {
  readonly signals: ChangeSignal[] = [];

  async publish(signal: ChangeSignal): Promise<void> {
    this.signals.push(signal);
  }
}
