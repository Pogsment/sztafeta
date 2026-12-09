import { expect, type APIRequestContext, type Page } from "@playwright/test";

let counter = 0;

/** A unique e-mail per test run, so tests can run in parallel against one database. */
export function uniqueEmail(prefix: string): string {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${process.pid}-${counter}@example.test`;
}

export const PASSWORD = "haslo-testowe-123";

/**
 * Registers an account through the REST API. `page.request` shares cookies with the page's
 * browser context, so the page is logged in afterwards.
 */
export async function registerViaApi(request: APIRequestContext, name: string): Promise<{ id: string; email: string }> {
  const email = uniqueEmail(name.split(" ")[0]!.toLowerCase());
  const response = await request.post("/api/auth/register", { data: { name, email, password: PASSWORD } });
  expect(response.status(), await response.text()).toBe(201);
  const body = (await response.json()) as { user: { id: string } };
  return { id: body.user.id, email };
}

export interface CreatedProject {
  id: string;
  key: string;
  inviteCode: string;
}

export async function createProjectViaApi(request: APIRequestContext, name: string, key: string): Promise<CreatedProject> {
  const response = await request.post("/api/projects", { data: { name, key } });
  expect(response.status(), await response.text()).toBe(201);
  const { project } = (await response.json()) as { project: CreatedProject };
  return project;
}

export async function createTaskViaApi(
  request: APIRequestContext,
  projectId: string,
  data: { title: string; estimate?: number | null; status?: string; priority?: string; sprintId?: string | null },
): Promise<{ id: string; number: number; key: string }> {
  const response = await request.post(`/api/projects/${projectId}/tasks`, { data });
  expect(response.status(), await response.text()).toBe(201);
  const { task } = (await response.json()) as { task: { id: string; number: number; key: string } };
  return task;
}

export function column(page: Page, status: "backlog" | "todo" | "in_progress" | "done") {
  return page.getByTestId(`column-${status}`);
}

export function card(page: Page, key: string) {
  return page.locator(`[data-testid="task-card"][data-task-key="${key}"]`);
}

/**
 * Resolves with the response of the next task move (drag and drop) the page sends. The board
 * moves the card optimistically, before the server has answered, so a test that reloads to check
 * persistence must wait for this first; otherwise the reload can cancel the request.
 */
export function nextTaskMove(page: Page) {
  return page.waitForResponse((response) => response.request().method() === "POST" && /\/tasks\/[0-9a-f-]{36}\/move$/.test(new URL(response.url()).pathname));
}
