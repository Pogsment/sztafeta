import { expect, test } from "./fixtures";
import { PASSWORD, uniqueEmail } from "./helpers";

test("rejestracja, wylogowanie i ponowne logowanie", async ({ page }) => {
  const email = uniqueEmail("ola");

  await page.goto("/register");
  // Inline validation in Polish before anything is sent.
  await page.getByRole("button", { name: "Załóż konto" }).click();
  await expect(page.getByText("Imię i nazwisko musi mieć co najmniej 2 znaki.")).toBeVisible();
  await expect(page.getByText("Hasło musi mieć co najmniej 8 znaków.")).toBeVisible();

  await page.getByLabel("Imię i nazwisko").fill("Ola Testowa");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Hasło").fill(PASSWORD);
  await page.getByRole("button", { name: "Załóż konto" }).click();

  await expect(page).toHaveURL(/\/projects$/);
  await expect(page.getByRole("heading", { name: "Projekty" })).toBeVisible();
  await expect(page.getByText("Cześć, Ola!")).toBeVisible();

  await page.getByRole("button", { name: "Wyloguj" }).click();
  await expect(page).toHaveURL(/\/$/);

  // Protected pages redirect to the login form.
  await page.goto("/projects");
  await expect(page).toHaveURL(/\/login/);

  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Hasło").fill("zle-haslo-123");
  await page.getByRole("button", { name: "Zaloguj się" }).click();
  await expect(page.getByText("Nieprawidłowy e-mail lub hasło.")).toBeVisible();

  await page.getByLabel("Hasło").fill(PASSWORD);
  await page.getByRole("button", { name: "Zaloguj się" }).click();
  await expect(page).toHaveURL(/\/projects$/);
  await expect(page.getByText("Cześć, Ola!")).toBeVisible();
});
