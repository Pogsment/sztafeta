import { expect, test } from "./fixtures";
import { createProjectViaApi, createTaskViaApi, registerViaApi } from "./helpers";

test("sprint: zaplanowanie, dobranie zadań, start i wykres spalania", async ({ page }) => {
  await registerViaApi(page.request, "Zofia Sprinterska");
  const project = await createProjectViaApi(page.request, "Projekt sprintowy", "SPR");
  await createTaskViaApi(page.request, project.id, { title: "Logowanie przez e-mail", estimate: 5 });
  await createTaskViaApi(page.request, project.id, { title: "Lista projektów", estimate: 3 });
  await createTaskViaApi(page.request, project.id, { title: "Pomysł na później" });

  await page.goto(`/projects/${project.id}/backlog`);
  await expect(page.getByText("Żaden sprint nie trwa.", { exact: false })).toBeVisible();
  await expect(page.getByTestId("backlog-row")).toHaveCount(3);

  // Plan a sprint (dates default to today + 13 days).
  await page.getByRole("button", { name: "Nowy sprint" }).click();
  const dialog = page.getByRole("dialog", { name: "Nowy sprint" });
  await expect(dialog.getByLabel("Nazwa")).toHaveValue("Sprint 1");
  await dialog.getByLabel("Cel sprintu").fill("Pierwsze logowanie do aplikacji");
  await dialog.getByRole("button", { name: "Zaplanuj sprint" }).click();
  await expect(dialog).toBeHidden();

  const planned = page.getByRole("region", { name: "Zaplanowany sprint: Sprint 1" });
  await expect(planned).toBeVisible();

  // Move two estimated tasks from the product backlog into the sprint.
  for (const key of ["SPR-1", "SPR-2"]) {
    await page.getByLabel(`Sprint dla ${key}`).selectOption({ label: "Sprint 1" });
    await expect(planned.getByText(key)).toBeVisible();
  }

  await planned.getByRole("button", { name: "Rozpocznij sprint" }).click();
  const active = page.getByRole("region", { name: "Aktywny sprint: Sprint 1" });
  await expect(active).toBeVisible();
  await expect(active.getByText("2 zadania · ukończono 0 z 8 pkt")).toBeVisible();
  await expect(active.getByTestId("burndown-chart")).toBeVisible();
  await expect(active.getByRole("img", { name: /8 pkt w sprincie, pozostało 8 pkt/ })).toBeVisible();

  // The active sprint is shown in the top bar of the project.
  await expect(page.getByRole("banner").getByText("Sprint 1")).toBeVisible();
});
