import { expect, test } from "./fixtures";
import { card, column } from "./helpers";

test("wejście do demo jednym kliknięciem pokazuje przykładowy projekt", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Wypróbuj demo" }).click();

  await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}$/);
  await expect(page.getByText("Rezerwacja sal wydziałowych").first()).toBeVisible();

  // Four columns, filled with the sample tasks.
  for (const status of ["backlog", "todo", "in_progress", "done"] as const) {
    await expect(column(page, status)).toBeVisible();
  }
  await expect(page.getByTestId("task-card")).toHaveCount(16);
  await expect(column(page, "todo").locator(card(page, "SAL-11"))).toBeVisible();

  // The sample includes an open planning poker round.
  await card(page, "SAL-11").click();
  const dialog = page.getByRole("dialog", { name: "Eksport rezerwacji do pliku iCal" });
  await expect(dialog.getByText("głosowanie trwa")).toBeVisible();
  await expect(dialog.getByText("Zagłosowało 2 z 4 osób.")).toBeVisible();

  // The burndown of the active sprint is on the backlog page.
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Backlog i sprinty" }).click();
  await expect(page.getByTestId("burndown-chart")).toBeVisible();
});
