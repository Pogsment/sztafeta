import type { ApiErrorBody } from "@/shared/dto";

/**
 * Thin fetch wrapper used by every client component to talk to the REST API.
 * Non-2xx responses are turned into `ApiError` carrying the server's Polish message and
 * per-field validation errors, ready to be shown next to form fields.
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fieldErrors: Record<string, string[]> = {},
  ) {
    super(message);
  }
}

const NETWORK_ERROR = "Nie udało się połączyć z serwerem. Sprawdź połączenie z internetem i spróbuj ponownie.";

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: body === undefined ? { Accept: "application/json" } : { Accept: "application/json", "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: "same-origin",
      cache: "no-store",
    });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", NETWORK_ERROR);
  }

  if (response.status === 204) return undefined as T;
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = (data as ApiErrorBody | null)?.error;
    throw new ApiError(
      response.status,
      error?.code ?? "HTTP_ERROR",
      error?.message ?? "Coś poszło nie tak. Spróbuj ponownie.",
      error?.fieldErrors ?? {},
    );
  }
  return data as T;
}

export const api = {
  get: <T>(url: string) => request<T>("GET", url),
  post: <T>(url: string, body: unknown = {}) => request<T>("POST", url, body),
  patch: <T>(url: string, body: unknown) => request<T>("PATCH", url, body),
  delete: (url: string) => request<void>("DELETE", url),
};

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return "Coś poszło nie tak. Spróbuj ponownie.";
}

/** API paths in one place, so components never assemble URLs by hand. */
export const paths = {
  project: (projectId: string) => `/api/projects/${projectId}`,
  projectVersion: (projectId: string) => `/api/projects/${projectId}/version`,
  members: (projectId: string) => `/api/projects/${projectId}/members`,
  member: (projectId: string, userId: string) => `/api/projects/${projectId}/members/${userId}`,
  invite: (projectId: string) => `/api/projects/${projectId}/invite`,
  tasks: (projectId: string) => `/api/projects/${projectId}/tasks`,
  task: (projectId: string, taskId: string) => `/api/projects/${projectId}/tasks/${taskId}`,
  moveTask: (projectId: string, taskId: string) => `/api/projects/${projectId}/tasks/${taskId}/move`,
  comments: (projectId: string, taskId: string) => `/api/projects/${projectId}/tasks/${taskId}/comments`,
  comment: (projectId: string, taskId: string, commentId: string) =>
    `/api/projects/${projectId}/tasks/${taskId}/comments/${commentId}`,
  poker: (projectId: string, taskId: string) => `/api/projects/${projectId}/tasks/${taskId}/poker`,
  pokerAction: (projectId: string, taskId: string, roundId: string, action: "vote" | "reveal" | "accept" | "revote" | "cancel") =>
    `/api/projects/${projectId}/tasks/${taskId}/poker/${roundId}/${action}`,
  sprints: (projectId: string) => `/api/projects/${projectId}/sprints`,
  sprint: (projectId: string, sprintId: string) => `/api/projects/${projectId}/sprints/${sprintId}`,
  sprintAction: (projectId: string, sprintId: string, action: "start" | "close" | "burndown") =>
    `/api/projects/${projectId}/sprints/${sprintId}/${action}`,
};
