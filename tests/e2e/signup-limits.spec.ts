import { clientHeaders, expect, newPersonContext, test, testIp } from "./fixtures";
import { PASSWORD, uniqueEmail } from "./helpers";

// Production limits (src/domain/signup-limits.ts): 10 demo accounts and 10 registrations per IP
// per hour. These tests use addresses of their own, so they do not affect the other tests.

test("11. konto demo z jednego adresu w ciągu godziny jest odrzucane, a strona mówi dlaczego", async ({ browser, request }, testInfo) => {
  const headers = clientHeaders(testIp(testInfo, "demo-script"));
  for (let i = 0; i < 10; i += 1) {
    const response = await request.post("/api/auth/demo", { headers });
    expect(response.status(), await response.text()).toBe(201);
  }

  const refused = await request.post("/api/auth/demo", { headers });
  expect(refused.status()).toBe(429);
  expect(Number(refused.headers()["retry-after"])).toBeGreaterThan(0);
  const body = (await refused.json()) as { error: { code: string; message: string } };
  expect(body.error.code).toBe("TOO_MANY_REQUESTS");
  expect(body.error.message).toContain("Z Twojej sieci utworzono ostatnio zbyt wiele kont demo.");

  // Someone else on another network still gets a demo.
  const other = await request.post("/api/auth/demo", { headers: clientHeaders(testIp(testInfo, "someone-else")) });
  expect(other.status()).toBe(201);

  // A person on the limited address sees the reason next to the button and stays on the page.
  const context = await browser.newContext({ extraHTTPHeaders: headers });
  const page = await context.newPage();
  await page.goto("/");
  await page.getByRole("button", { name: "Wypróbuj demo" }).click();
  const alert = page.getByRole("alert").filter({ hasText: "zbyt wiele kont demo" });
  await expect(alert).toBeVisible();
  await expect(alert).toContainText(/Spróbuj ponownie za \d+ min albo załóż zwykłe konto\./);
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("button", { name: "Wypróbuj demo" })).toBeEnabled();
  await context.close();
});

test("11. rejestracja z jednego adresu w ciągu godziny pokazuje komunikat w formularzu", async ({ browser, request }, testInfo) => {
  const headers = clientHeaders(testIp(testInfo, "register-script"));
  for (let i = 0; i < 10; i += 1) {
    const response = await request.post("/api/auth/register", {
      headers,
      data: { name: "Konto Skryptu", email: uniqueEmail("skrypt"), password: PASSWORD },
    });
    expect(response.status(), await response.text()).toBe(201);
  }

  const context = await newPersonContext(browser, testInfo, "register-script");
  const page = await context.newPage();
  await page.goto("/register");
  await page.getByLabel("Imię i nazwisko").fill("Jedenasta Osoba");
  await page.getByLabel("E-mail").fill(uniqueEmail("jedenasta"));
  await page.getByLabel("Hasło").fill(PASSWORD);
  await page.getByRole("button", { name: "Załóż konto" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Z Twojej sieci założono ostatnio zbyt wiele kont." })).toBeVisible();
  await expect(page).toHaveURL(/\/register$/);
  await context.close();
});
