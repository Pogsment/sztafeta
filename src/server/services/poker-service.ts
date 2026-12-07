import { canControlPokerRound } from "@/domain/permissions";
import { isPokerCard, summarizeVotes } from "@/domain/poker";
import type { PokerCard } from "@/domain/model";
import type { PokerRoundDto, PokerStateDto } from "@/shared/dto";
import { acceptEstimateSchema, pokerVoteSchema, type AcceptEstimateInput, type PokerVoteInput } from "@/shared/schemas";
import type { PokerRoundRow } from "@/server/db/schema";
import { ConflictError, ForbiddenError, NotFoundError } from "@/server/errors";
import type { Repositories } from "@/server/repositories";
import { requireProjectAccess, type ProjectAccess } from "./project-access";
import { TASK_NOT_FOUND } from "./task-service";
import type { ServiceDeps } from "./types";

const NO_CONTROL = "Tę rundę może prowadzić tylko osoba, która ją rozpoczęła, albo właściciel projektu.";

/**
 * Planning poker: one open round per task. Votes stay hidden (only "has voted" is visible)
 * until the round is revealed; then everybody sees all cards and the summary at once.
 */
export class PokerService {
  constructor(private readonly deps: ServiceDeps) {}

  async getState(projectId: string, userId: string, taskId: string): Promise<PokerStateDto> {
    const { repos } = this.deps.uow;
    const access = await requireProjectAccess(repos, projectId, userId, "project.view");
    await this.requireTask(repos, projectId, taskId);
    const round = await repos.poker.findOpenRound(taskId);
    return { round: round ? await this.toDto(repos, access, round) : null };
  }

  async start(projectId: string, userId: string, taskId: string): Promise<PokerStateDto> {
    const { repos } = this.deps.uow;
    const access = await requireProjectAccess(repos, projectId, userId, "poker.start");
    await this.requireTask(repos, projectId, taskId);
    if (await repos.poker.findOpenRound(taskId)) throw new ConflictError("Dla tego zadania trwa już estymacja.");
    let round: PokerRoundRow;
    try {
      round = await repos.poker.createRound({ projectId, taskId, startedById: userId });
    } catch (error) {
      // The partial unique index guarantees one open round per task, even under a race.
      if (isUniqueViolation(error)) throw new ConflictError("Dla tego zadania trwa już estymacja.");
      throw error;
    }
    await this.publish(projectId, taskId);
    return { round: await this.toDto(repos, access, round) };
  }

  async vote(projectId: string, userId: string, taskId: string, roundId: string, rawInput: PokerVoteInput): Promise<PokerStateDto> {
    const input = pokerVoteSchema.parse(rawInput);
    const { repos } = this.deps.uow;
    const access = await requireProjectAccess(repos, projectId, userId, "poker.vote");
    const round = await this.requireRound(repos, taskId, roundId);
    if (round.status !== "voting") throw new ConflictError("Karty zostały już odkryte. Głosowanie w tej rundzie jest zamknięte.");
    await repos.poker.upsertVote(round.id, userId, input.value);
    await this.publish(projectId, taskId);
    return { round: await this.toDto(repos, access, round) };
  }

  async reveal(projectId: string, userId: string, taskId: string, roundId: string): Promise<PokerStateDto> {
    const { repos } = this.deps.uow;
    const access = await requireProjectAccess(repos, projectId, userId, "poker.vote");
    const round = await this.requireRound(repos, taskId, roundId);
    this.assertControl(access, round);
    if (round.status !== "voting") throw new ConflictError("Karty w tej rundzie są już odkryte.");
    const votes = await repos.poker.listVotes(round.id);
    if (votes.length === 0) throw new ConflictError("Nikt jeszcze nie zagłosował.");
    const revealed = await repos.poker.updateRound(round.id, { status: "revealed", revealedAt: this.deps.now() });
    await this.publish(projectId, taskId);
    return { round: await this.toDto(repos, access, revealed) };
  }

  /** Saves the agreed estimate on the task and closes the round. */
  async accept(projectId: string, userId: string, taskId: string, roundId: string, rawInput: AcceptEstimateInput): Promise<PokerStateDto> {
    const input = acceptEstimateSchema.parse(rawInput);
    const { repos } = this.deps.uow;
    const access = await requireProjectAccess(repos, projectId, userId, "poker.vote");
    const round = await this.requireRound(repos, taskId, roundId);
    this.assertControl(access, round);
    if (round.status !== "revealed") throw new ConflictError("Najpierw odkryj karty, a potem zatwierdź estymację.");
    await this.deps.uow.transaction(async (tx) => {
      await tx.poker.updateRound(round.id, { status: "accepted", finalEstimate: input.estimate, closedAt: this.deps.now() });
      await tx.tasks.update(taskId, { estimate: input.estimate });
    });
    await this.publish(projectId, taskId, true);
    return { round: null };
  }

  async cancel(projectId: string, userId: string, taskId: string, roundId: string): Promise<PokerStateDto> {
    const { repos } = this.deps.uow;
    const access = await requireProjectAccess(repos, projectId, userId, "poker.vote");
    const round = await this.requireRound(repos, taskId, roundId);
    this.assertControl(access, round);
    if (round.status !== "voting" && round.status !== "revealed") throw new ConflictError("Ta runda jest już zakończona.");
    await repos.poker.updateRound(round.id, { status: "cancelled", closedAt: this.deps.now() });
    await this.publish(projectId, taskId, true);
    return { round: null };
  }

  /** Discards the revealed round and immediately starts a fresh one (re-vote after discussion). */
  async revote(projectId: string, userId: string, taskId: string, roundId: string): Promise<PokerStateDto> {
    const { repos } = this.deps.uow;
    const access = await requireProjectAccess(repos, projectId, userId, "poker.vote");
    const round = await this.requireRound(repos, taskId, roundId);
    this.assertControl(access, round);
    if (round.status !== "revealed") throw new ConflictError("Ponowne głosowanie jest możliwe po odkryciu kart.");
    const next = await this.deps.uow.transaction(async (tx) => {
      await tx.poker.updateRound(round.id, { status: "cancelled", closedAt: this.deps.now() });
      return tx.poker.createRound({ projectId, taskId, startedById: round.startedById ?? userId });
    });
    await this.publish(projectId, taskId);
    return { round: await this.toDto(repos, access, next) };
  }

  private assertControl(access: ProjectAccess, round: PokerRoundRow): void {
    if (!canControlPokerRound({ userId: access.userId, role: access.role }, round.startedById)) throw new ForbiddenError(NO_CONTROL);
  }

  private async publish(projectId: string, taskId: string, boardChanged = false): Promise<void> {
    await this.deps.events.publish({ projectId, topic: boardChanged ? "board" : "poker", entityId: taskId });
  }

  private async requireTask(repos: Repositories, projectId: string, taskId: string): Promise<void> {
    if (!(await repos.tasks.findById(projectId, taskId))) throw new NotFoundError(TASK_NOT_FOUND);
  }

  private async requireRound(repos: Repositories, taskId: string, roundId: string): Promise<PokerRoundRow> {
    const round = await repos.poker.findRound(taskId, roundId);
    if (!round) throw new NotFoundError("Nie znaleziono rundy estymacji.");
    return round;
  }

  /** Builds the round as seen by one user: other people's cards stay hidden until the reveal. */
  private async toDto(repos: Repositories, access: ProjectAccess, round: PokerRoundRow): Promise<PokerRoundDto> {
    const [members, votes] = await Promise.all([repos.projects.listMembers(round.projectId), repos.poker.listVotes(round.id)]);
    const revealed = round.status === "revealed" || round.status === "accepted";
    const voteByUser = new Map(votes.filter((v) => isPokerCard(v.value)).map((v) => [v.userId, v.value as PokerCard]));
    const starter = members.find((m) => m.userId === round.startedById);

    return {
      id: round.id,
      taskId: round.taskId,
      status: round.status,
      startedById: round.startedById,
      startedByName: starter?.name ?? null,
      finalEstimate: round.finalEstimate,
      createdAt: round.createdAt.toISOString(),
      canControl: canControlPokerRound({ userId: access.userId, role: access.role }, round.startedById),
      myVote: voteByUser.get(access.userId) ?? null,
      participants: members.map((m) => ({
        userId: m.userId,
        name: m.name,
        hasVoted: voteByUser.has(m.userId),
        vote: revealed ? (voteByUser.get(m.userId) ?? null) : null,
      })),
      summary: revealed ? summarizeVotes([...voteByUser.values()]) : null,
    };
  }
}

function isUniqueViolation(error: unknown): boolean {
  const code = (error as { code?: string; cause?: { code?: string } } | null)?.code ?? (error as { cause?: { code?: string } })?.cause?.code;
  return code === "23505";
}
