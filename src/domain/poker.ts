import { POKER_DECK, STORY_POINTS, type PokerCard, type StoryPoints } from "./model";

/**
 * Planning poker result calculation.
 *
 * Given the revealed cards, computes the numbers the team discusses: average, median, spread,
 * the distribution of cards, whether the team reached consensus and a suggested final estimate.
 */

export interface PokerSummary {
  totalVotes: number;
  /** Votes with a numeric card (everything except "?"). */
  numericVotes: number;
  unsureVotes: number;
  average: number | null;
  median: number | null;
  min: number | null;
  max: number | null;
  /**
   * Distance between the lowest and highest card measured in deck steps
   * (3 and 8 are two steps apart: 3 -> 5 -> 8). Null when there are no numeric votes.
   */
  spreadSteps: number | null;
  /** All numeric votes are the same card and nobody voted "?". */
  consensus: boolean;
  /** The votes are far apart (three or more deck steps): worth a discussion and a re-vote. */
  wideSpread: boolean;
  /** Deck card closest to the average (ties round up), null without numeric votes. */
  suggested: StoryPoints | null;
  distribution: Array<{ card: PokerCard; count: number }>;
}

export const WIDE_SPREAD_STEPS = 3;

export function isPokerCard(value: string): value is PokerCard {
  return (POKER_DECK as readonly string[]).includes(value);
}

export function summarizeVotes(cards: readonly PokerCard[]): PokerSummary {
  const numeric = cards.filter((c) => c !== "?").map(Number).sort((a, b) => a - b);
  const unsureVotes = cards.length - numeric.length;

  const distribution = POKER_DECK.map((card) => ({ card, count: cards.filter((c) => c === card).length })).filter(
    (entry) => entry.count > 0,
  );

  if (numeric.length === 0) {
    return {
      totalVotes: cards.length,
      numericVotes: 0,
      unsureVotes,
      average: null,
      median: null,
      min: null,
      max: null,
      spreadSteps: null,
      consensus: false,
      wideSpread: false,
      suggested: null,
      distribution,
    };
  }

  const sum = numeric.reduce((acc, value) => acc + value, 0);
  const average = round(sum / numeric.length, 2);
  const mid = Math.floor(numeric.length / 2);
  const median = numeric.length % 2 === 1 ? numeric[mid]! : (numeric[mid - 1]! + numeric[mid]!) / 2;
  const min = numeric[0]!;
  const max = numeric[numeric.length - 1]!;
  const spreadSteps = deckIndex(max) - deckIndex(min);

  return {
    totalVotes: cards.length,
    numericVotes: numeric.length,
    unsureVotes,
    average,
    median,
    min,
    max,
    spreadSteps,
    consensus: unsureVotes === 0 && min === max,
    wideSpread: spreadSteps >= WIDE_SPREAD_STEPS,
    suggested: nearestStoryPoints(sum / numeric.length),
    distribution,
  };
}

/** Returns the deck value closest to `value`; when exactly between two cards, the higher one. */
export function nearestStoryPoints(value: number): StoryPoints {
  let best: StoryPoints = STORY_POINTS[0];
  for (const candidate of STORY_POINTS) {
    if (Math.abs(candidate - value) <= Math.abs(best - value)) best = candidate;
  }
  return best;
}

function deckIndex(points: number): number {
  return (STORY_POINTS as readonly number[]).indexOf(points);
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}
