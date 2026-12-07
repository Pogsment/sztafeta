import { describe, expect, it } from "vitest";
import { isPokerCard, nearestStoryPoints, summarizeVotes } from "@/domain/poker";

describe("summarizeVotes", () => {
  it("detects consensus when everybody picked the same card", () => {
    const summary = summarizeVotes(["5", "5", "5"]);
    expect(summary).toMatchObject({ consensus: true, average: 5, median: 5, suggested: 5, spreadSteps: 0, wideSpread: false });
  });

  it("computes average, median, min, max and the deck spread", () => {
    const summary = summarizeVotes(["3", "5", "8", "13"]);
    expect(summary.average).toBe(7.25);
    expect(summary.median).toBe(6.5);
    expect(summary.min).toBe(3);
    expect(summary.max).toBe(13);
    expect(summary.spreadSteps).toBe(3);
    expect(summary.wideSpread).toBe(true);
    expect(summary.consensus).toBe(false);
    expect(summary.suggested).toBe(8);
  });

  it("ignores the question mark in the numbers but reports it and breaks consensus", () => {
    const summary = summarizeVotes(["8", "?", "8"]);
    expect(summary).toMatchObject({ totalVotes: 3, numericVotes: 2, unsureVotes: 1, average: 8, consensus: false });
  });

  it("handles a round with only question marks", () => {
    const summary = summarizeVotes(["?", "?"]);
    expect(summary).toMatchObject({ average: null, suggested: null, consensus: false, spreadSteps: null });
  });

  it("reports the distribution in deck order", () => {
    expect(summarizeVotes(["8", "2", "8", "?"]).distribution).toEqual([
      { card: "2", count: 1 },
      { card: "8", count: 2 },
      { card: "?", count: 1 },
    ]);
  });
});

describe("nearestStoryPoints", () => {
  it("rounds to the closest card", () => {
    expect(nearestStoryPoints(6)).toBe(5);
    expect(nearestStoryPoints(11)).toBe(13);
    expect(nearestStoryPoints(100)).toBe(21);
    expect(nearestStoryPoints(0)).toBe(1);
  });

  it("rounds ties up", () => {
    expect(nearestStoryPoints(4)).toBe(5);
    expect(nearestStoryPoints(2.5)).toBe(3);
  });
});

describe("isPokerCard", () => {
  it("accepts only deck values", () => {
    expect(isPokerCard("13")).toBe(true);
    expect(isPokerCard("?")).toBe(true);
    expect(isPokerCard("4")).toBe(false);
  });
});
