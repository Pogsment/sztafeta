/**
 * Contract between the server-side change publisher and the browser-side realtime transports.
 */

export const CHANGE_TOPICS = ["board", "task", "comments", "sprints", "poker", "members", "project"] as const;
export type ChangeTopic = (typeof CHANGE_TOPICS)[number];

/** Name of the broadcast channel for a project. */
export function projectChannelName(projectId: string): string {
  return `project:${projectId}`;
}

/** Broadcast event name used for every change signal. */
export const CHANGE_EVENT = "changed";

/** Payload of a broadcast change signal: deliberately free of any project data. */
export interface ChangePayload {
  topic: ChangeTopic;
  entityId: string | null;
}
