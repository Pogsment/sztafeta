"use client";

import { useState } from "react";
import { api, errorMessage, paths } from "@/client/api-client";
import { useProject } from "@/components/project/project-store";
import { useLiveResource } from "@/components/project/use-live-resource";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { SelectField } from "@/components/ui/field";
import { LoadingBlock } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast";
import { POKER_DECK, STORY_POINTS, type PokerCard } from "@/domain/model";
import type { PokerRoundDto, PokerStateDto, TaskDto } from "@/shared/dto";
import { plural } from "@/shared/labels";

type RoundAction = "vote" | "reveal" | "accept" | "revote" | "cancel";

/**
 * Planning poker for one task. Before the reveal everybody sees who has voted but not the
 * values; the reveal shows all cards at once, with the average, spread and a suggestion.
 */
export function PokerPanel({ task }: { task: TaskDto }) {
  const { project, mutate } = useProject();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const { data, error, replace } = useLiveResource<PokerStateDto>(
    paths.poker(project.id, task.id),
    (signal) => signal.topic === "resync" || ((signal.topic === "poker" || signal.topic === "board") && signal.entityId === task.id),
  );

  const run = async (label: string, request: () => Promise<PokerStateDto>, success?: string) => {
    setBusy(label);
    try {
      const state = await mutate(request);
      replace(state);
      if (success) toast.show(success, "success");
    } catch (err) {
      toast.show(errorMessage(err), "error");
    } finally {
      setBusy(null);
    }
  };

  const round = data?.round ?? null;
  const roundAction = (action: RoundAction, body: unknown = {}) => () =>
    api.post<PokerStateDto>(paths.pokerAction(project.id, task.id, round!.id, action), body);

  return (
    <section aria-labelledby={`poker-${task.id}`} className="rounded-xl border border-line bg-surface-muted/60 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 id={`poker-${task.id}`} className="text-sm font-semibold">
          Planning poker
        </h3>
        {round ? (
          <span className="text-[13px] text-ink-subtle">
            {round.status === "voting" ? "głosowanie trwa" : "karty odkryte"}
            {round.startedByName ? ` · prowadzi ${round.startedByName}` : ""}
          </span>
        ) : null}
      </div>

      {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
      {!data && !error ? <LoadingBlock label="Wczytywanie estymacji…" /> : null}

      {data && !round ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-ink-muted">
            {task.estimate === null
              ? "To zadanie nie ma jeszcze estymacji. Oszacujcie je razem – każdy wybiera kartę, a odkrywacie je jednocześnie."
              : `Obecna estymacja: ${task.estimate} pkt. Możecie oszacować zadanie ponownie.`}
          </p>
          <Button
            variant="primary"
            size="sm"
            loading={busy === "start"}
            onClick={() => run("start", () => api.post<PokerStateDto>(paths.poker(project.id, task.id)))}
          >
            Rozpocznij estymację
          </Button>
        </div>
      ) : null}

      {round?.status === "voting" ? (
        <VotingView round={round} busy={busy} onVote={(card) => run(`vote-${card}`, roundAction("vote", { value: card }))}>
          {round.canControl ? (
            <div className="flex flex-wrap gap-2">
              <Button
                variant="primary"
                size="sm"
                loading={busy === "reveal"}
                disabled={!round.participants.some((p) => p.hasVoted)}
                onClick={() => run("reveal", roundAction("reveal"))}
              >
                Odkryj karty
              </Button>
              <Button size="sm" variant="ghost" loading={busy === "cancel"} onClick={() => run("cancel", roundAction("cancel"), "Estymacja przerwana.")}>
                Przerwij
              </Button>
            </div>
          ) : (
            <p className="text-[13px] text-ink-subtle">Karty odkryje {round.startedByName ?? "osoba prowadząca"} albo właściciel projektu.</p>
          )}
        </VotingView>
      ) : null}

      {round?.status === "revealed" ? (
        <RevealedView
          key={round.id}
          round={round}
          busy={busy}
          onAccept={(estimate) => run("accept", roundAction("accept", { estimate }), `Zapisano estymację: ${estimate} pkt.`)}
          onRevote={() => run("revote", roundAction("revote"))}
          onCancel={() => run("cancel", roundAction("cancel"), "Estymacja przerwana.")}
        />
      ) : null}
    </section>
  );
}

function VotingView({
  round,
  busy,
  onVote,
  children,
}: {
  round: PokerRoundDto;
  busy: string | null;
  onVote: (card: PokerCard) => void;
  children: React.ReactNode;
}) {
  const voted = round.participants.filter((p) => p.hasVoted).length;
  return (
    <div className="mt-3 flex flex-col gap-4">
      <div>
        <p id={`deck-${round.id}`} className="text-[13px] text-ink-muted">
          {round.myVote ? `Twój głos: ${round.myVote}. Możesz go zmienić do odkrycia kart.` : "Wybierz kartę:"}
        </p>
        <div role="group" aria-labelledby={`deck-${round.id}`} className="mt-2 flex flex-wrap gap-2">
          {POKER_DECK.map((card) => {
            const selected = round.myVote === card;
            return (
              <button
                key={card}
                type="button"
                aria-pressed={selected}
                aria-label={card === "?" ? "Karta: nie wiem" : `Karta: ${card} pkt`}
                disabled={busy !== null && busy.startsWith("vote")}
                onClick={() => onVote(card)}
                className={`flex h-16 w-11 items-center justify-center rounded-lg border font-mono text-lg tabular transition-colors ${
                  selected ? "border-accent bg-accent-soft text-accent" : "border-line-strong bg-surface text-ink hover:border-ink-subtle"
                }`}
              >
                {card}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <p className="text-[13px] text-ink-muted" aria-live="polite">
          Zagłosowało {voted} z {round.participants.length} {plural(round.participants.length, "osoby", "osób", "osób")}.
        </p>
        <ul className="mt-2 flex flex-wrap gap-2" aria-label="Uczestnicy">
          {round.participants.map((p) => (
            <li
              key={p.userId}
              className={`inline-flex items-center gap-1.5 rounded-full border py-0.5 pr-2.5 pl-0.5 text-[13px] ${
                p.hasVoted ? "border-line-strong bg-surface text-ink" : "border-dashed border-line-strong text-ink-subtle"
              }`}
            >
              <Avatar name={p.name} size={22} />
              <span>{p.name}</span>
              <span className={p.hasVoted ? "text-success" : ""}>{p.hasVoted ? "· zagłosował(a)" : "· czeka"}</span>
            </li>
          ))}
        </ul>
      </div>
      {children}
    </div>
  );
}

function RevealedView({
  round,
  busy,
  onAccept,
  onRevote,
  onCancel,
}: {
  round: PokerRoundDto;
  busy: string | null;
  onAccept: (estimate: number) => void;
  onRevote: () => void;
  onCancel: () => void;
}) {
  const summary = round.summary!;
  const [estimate, setEstimate] = useState(String(summary.suggested ?? 3));
  const voters = round.participants.filter((p) => p.vote !== null);

  return (
    <div className="mt-3 flex flex-col gap-4">
      <ul className="flex flex-wrap gap-3" aria-label="Odkryte karty">
        {voters.map((p) => (
          <li key={p.userId} className="flex flex-col items-center gap-1">
            <span className="flex h-16 w-11 items-center justify-center rounded-lg border border-line-strong bg-surface font-mono text-lg tabular">
              {p.vote}
            </span>
            <span className="max-w-20 truncate text-[12px] text-ink-muted" title={p.name}>
              {p.name.split(" ")[0]}
            </span>
          </li>
        ))}
      </ul>

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line text-sm sm:grid-cols-4">
        <Stat label="Średnia" value={summary.average === null ? "–" : summary.average.toLocaleString("pl-PL")} />
        <Stat label="Mediana" value={summary.median === null ? "–" : summary.median.toLocaleString("pl-PL")} />
        <Stat label="Rozrzut" value={summary.min === null ? "–" : summary.min === summary.max ? `${summary.min}` : `${summary.min}–${summary.max}`} />
        <Stat label="Sugerowana" value={summary.suggested === null ? "–" : `${summary.suggested} pkt`} />
      </dl>

      <p className="text-sm text-ink-muted" role="status">
        {summary.consensus
          ? `Zgoda! Wszyscy wybrali ${summary.min} pkt.`
          : summary.wideSpread
            ? "Duży rozrzut. Niech osoby z najniższą i najwyższą kartą powiedzą, co widzą, a potem zagłosujcie ponownie."
            : summary.numericVotes === 0
              ? "Nikt nie podał liczby. Warto doprecyzować zadanie i zagłosować ponownie."
              : "Głosy są blisko siebie. Możecie przyjąć sugerowaną wartość."}
        {summary.unsureVotes > 0 ? ` „?” wybrało: ${summary.unsureVotes}.` : ""}
      </p>

      {round.canControl ? (
        <div className="flex flex-wrap items-end gap-2">
          <SelectField label="Ostateczna estymacja" value={estimate} wrapperClassName="w-44" onChange={(e) => setEstimate(e.target.value)}>
            {STORY_POINTS.map((points) => (
              <option key={points} value={String(points)}>
                {points} pkt
              </option>
            ))}
          </SelectField>
          <Button variant="primary" loading={busy === "accept"} onClick={() => onAccept(Number(estimate))}>
            Zatwierdź estymację
          </Button>
          <Button loading={busy === "revote"} onClick={onRevote}>
            Głosuj ponownie
          </Button>
          <Button variant="ghost" loading={busy === "cancel"} onClick={onCancel}>
            Przerwij
          </Button>
        </div>
      ) : (
        <p className="text-[13px] text-ink-subtle">Czekamy, aż {round.startedByName ?? "osoba prowadząca"} zatwierdzi estymację.</p>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-surface px-3 py-2">
      <dt className="text-[12px] text-ink-subtle">{label}</dt>
      <dd className="font-mono text-base tabular">{value}</dd>
    </div>
  );
}
