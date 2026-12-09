import { expect, test } from "./fixtures";
import { card, column, nextTaskMove, registerViaApi } from "./helpers";

test("nowy projekt: zadanie, przeniesienie na tablicy i komentarz", async ({ page }) => {
  await registerViaApi(page.request, "Marek Projektowy");

  // Create the project through the UI.
  await page.goto("/projects");
  await expect(page.getByRole("heading", { name: "Zacznij od pierwszego projektu" })).toBeVisible();
  await page.getByRole("button", { name: "Nowy projekt" }).click();
  const projectDialog = page.getByRole("dialog", { name: "Nowy projekt" });
  await projectDialog.getByLabel("Nazwa projektu").fill("Aplikacja do testów");
  await projectDialog.getByLabel("Klucz").fill("TST");
  await projectDialog.getByRole("button", { name: "Utwórz projekt" }).click();
  await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}$/);
  await expect(page.getByText("Aplikacja do testów").first()).toBeVisible();

  // Create a task with the "Nowe zadanie" dialog.
  await page.getByRole("button", { name: "Nowe zadanie" }).click();
  const taskDialog = page.getByRole("dialog", { name: "Nowe zadanie" });
  await taskDialog.getByRole("button", { name: "Dodaj zadanie" }).click();
  await expect(taskDialog.getByText("Podaj tytuł zadania.")).toBeVisible();
  await taskDialog.getByLabel("Tytuł").fill("Formularz kontaktowy");
  await taskDialog.getByLabel("Kolumna").selectOption("backlog");
  await taskDialog.getByLabel("Priorytet").selectOption("high");
  await taskDialog.getByLabel("Estymacja (punkty)").selectOption("5");
  await taskDialog.getByRole("button", { name: "Dodaj zadanie" }).click();
  await expect(taskDialog).toBeHidden();

  const task = card(page, "TST-1");
  await expect(column(page, "backlog").locator(task)).toBeVisible();
  await expect(task).toContainText("Formularz kontaktowy");
  await expect(task).toContainText("Wysoki");

  // Move it one column to the right with the keyboard (Space, arrow, Space).
  // Each step waits for the drag state / screen reader announcement before the next key.
  await task.focus();
  await page.keyboard.press("Space");
  await expect(task).toHaveAttribute("aria-pressed", "true");
  // dnd-kit's keyboard sensor starts listening for arrow keys a tick after the pick-up; a key
  // pressed within the same few milliseconds is ignored (no person types that fast).
  await page.waitForTimeout(150);
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText("kolumna Do zrobienia", { exact: false })).toBeAttached();
  const keyboardMove = nextTaskMove(page);
  await page.keyboard.press("Space");
  await expect(page.getByText("Upuszczono TST-1", { exact: false })).toBeAttached();
  await expect(column(page, "todo").locator(task)).toBeVisible();

  // The new position is persisted on the server.
  expect((await keyboardMove).ok()).toBe(true);
  await page.reload();
  await expect(column(page, "todo").locator(card(page, "TST-1"))).toBeVisible();

  // Comment on the task.
  await card(page, "TST-1").click();
  const details = page.getByRole("dialog", { name: "Formularz kontaktowy" });
  await expect(details.getByText("Nikt jeszcze nie skomentował.", { exact: false })).toBeVisible();
  await details.getByLabel("Nowy komentarz").fill("Dodam walidację pól po stronie serwera.");
  await details.getByRole("button", { name: "Dodaj komentarz" }).click();
  // Look for it in the list of comments: the text box itself also contains the text until the
  // server has answered and the box is cleared.
  await expect(details.getByRole("listitem").filter({ hasText: "Dodam walidację pól po stronie serwera." })).toBeVisible();
  await expect(details.getByLabel("Nowy komentarz")).toHaveValue("");

  // The comment is stored: it is still there after reopening the task from a fresh page.
  await page.reload();
  await expect(
    page.getByRole("dialog", { name: "Formularz kontaktowy" }).getByRole("listitem").filter({ hasText: "Dodam walidację pól po stronie serwera." }),
  ).toBeVisible();
});

test("zadanie można przeciągnąć myszą do innej kolumny", async ({ page }) => {
  await registerViaApi(page.request, "Ewa Myszka");
  const projectResponse = await page.request.post("/api/projects", { data: { name: "Projekt myszy", key: "MYS" } });
  const { project } = (await projectResponse.json()) as { project: { id: string } };
  await page.request.post(`/api/projects/${project.id}/tasks`, { data: { title: "Zadanie do przeciągnięcia", status: "todo" } });

  await page.goto(`/projects/${project.id}`);
  const task = card(page, "MYS-1");
  await expect(column(page, "todo").locator(task)).toBeVisible();

  const from = await task.boundingBox();
  const to = await column(page, "in_progress").boundingBox();
  if (!from || !to) throw new Error("Brak elementów tablicy na stronie.");
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  // Several small steps: the sensor starts dragging after 6 px and tracks the pointer.
  await page.mouse.move(from.x + from.width / 2 + 10, from.y + from.height / 2 + 5, { steps: 3 });
  await page.mouse.move(to.x + to.width / 2, to.y + 120, { steps: 12 });
  const mouseMove = nextTaskMove(page);
  await page.mouse.up();

  await expect(column(page, "in_progress").locator(task)).toBeVisible();
  expect((await mouseMove).ok()).toBe(true);
  await page.reload();
  await expect(column(page, "in_progress").locator(card(page, "MYS-1"))).toBeVisible();
});
