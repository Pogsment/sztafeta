import { expect, newPersonContext, test } from "./fixtures";
import { card, column, createProjectViaApi, createTaskViaApi, registerViaApi } from "./helpers";

/**
 * Two people in two separate browser contexts. Nothing is reloaded: every change made by one
 * person must reach the other through the realtime transport (polling when Supabase is not
 * configured, which is the case here).
 */
test("planning poker dla dwóch osób z odświeżaniem na żywo", async ({ browser }, testInfo) => {
  const aliceContext = await newPersonContext(browser, testInfo, "alice");
  const bobContext = await newPersonContext(browser, testInfo, "bob");
  const alice = await aliceContext.newPage();
  const bob = await bobContext.newPage();

  await registerViaApi(alice.request, "Alicja Prowadząca");
  await registerViaApi(bob.request, "Bartek Głosujący");
  const project = await createProjectViaApi(alice.request, "Wspólna estymacja", "EST");
  const joined = await bob.request.post(`/api/invites/${project.inviteCode}`);
  expect(joined.ok(), await joined.text()).toBe(true);
  const task = await createTaskViaApi(alice.request, project.id, { title: "Wyszukiwarka sal", status: "todo" });

  await alice.goto(`/projects/${project.id}?task=${task.number}`);
  await bob.goto(`/projects/${project.id}`);
  const alicePanel = alice.getByRole("region", { name: "Planning poker" });
  await expect(alicePanel.getByText("To zadanie nie ma jeszcze estymacji.", { exact: false })).toBeVisible();

  // A task created by Alice appears on Bob's board without a reload.
  await createTaskViaApi(alice.request, project.id, { title: "Mapa budynku", status: "backlog" });
  await expect(column(bob, "backlog").locator(card(bob, "EST-2"))).toBeVisible();

  // Bob opens the task; Alice starts the round and Bob's panel switches to voting by itself.
  await card(bob, "EST-1").click();
  const bobPanel = bob.getByRole("region", { name: "Planning poker" });
  await expect(bobPanel.getByRole("button", { name: "Rozpocznij estymację" })).toBeVisible();
  await alicePanel.getByRole("button", { name: "Rozpocznij estymację" }).click();
  await expect(bobPanel.getByText("głosowanie trwa")).toBeVisible();

  // Bob votes 8. Alice sees that he voted, but not the value.
  await bobPanel.getByRole("button", { name: "Karta: 8 pkt" }).click();
  await expect(bobPanel.getByRole("button", { name: "Karta: 8 pkt" })).toHaveAttribute("aria-pressed", "true");
  const aliceParticipants = alicePanel.getByRole("list", { name: "Uczestnicy" });
  await expect(aliceParticipants.getByRole("listitem").filter({ hasText: "Bartek Głosujący" })).toContainText("zagłosował(a)");
  await expect(aliceParticipants).not.toContainText("8");
  await expect(alicePanel.getByText("Zagłosowało 1 z 2 osób.")).toBeVisible();

  // Alice votes 5; Bob cannot reveal the cards, Alice (who started the round) can.
  await alicePanel.getByRole("button", { name: "Karta: 5 pkt" }).click();
  await expect(bobPanel.getByText("Zagłosowało 2 z 2 osób.")).toBeVisible();
  await expect(bobPanel.getByRole("button", { name: "Odkryj karty" })).toHaveCount(0);
  await alicePanel.getByRole("button", { name: "Odkryj karty" }).click();

  // Both see all cards at once, with the statistics.
  for (const panel of [alicePanel, bobPanel]) {
    const revealed = panel.getByRole("list", { name: "Odkryte karty" });
    await expect(revealed).toContainText("5");
    await expect(revealed).toContainText("8");
    // Average and median of 5 and 8 are both 6.5; the suggestion is the nearest card, ties up.
    await expect(panel.getByRole("definition").filter({ hasText: "6,5" })).toHaveCount(2);
    await expect(panel.getByRole("definition").filter({ hasText: "8 pkt" })).toBeVisible();
  }
  await expect(bobPanel.getByText("Czekamy, aż Alicja Prowadząca zatwierdzi estymację.")).toBeVisible();

  // Alice accepts the suggested estimate (8: nearest card, ties round up); it lands on Bob's board.
  await expect(alicePanel.getByLabel("Ostateczna estymacja")).toHaveValue("8");
  await alicePanel.getByRole("button", { name: "Zatwierdź estymację" }).click();
  await expect(bobPanel.getByText("Obecna estymacja: 8 pkt.", { exact: false })).toBeVisible();
  await bob.keyboard.press("Escape");
  await expect(card(bob, "EST-1")).toContainText("8");

  await aliceContext.close();
  await bobContext.close();
});
