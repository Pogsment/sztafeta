import { describe, expect, it } from "vitest";
import {
  MIN_POSITION_GAP,
  POSITION_STEP,
  evenlySpacedPositions,
  indexInFullColumn,
  moveBetweenColumns,
  positionAfterLast,
  positionForIndex,
} from "@/domain/ordering";

describe("positionForIndex", () => {
  it("uses the base step for an empty column", () => {
    expect(positionForIndex([], 0)).toEqual({ kind: "position", position: POSITION_STEP });
  });

  it("places an item before the first one", () => {
    expect(positionForIndex([1024, 2048], 0)).toEqual({ kind: "position", position: 0 });
  });

  it("places an item after the last one", () => {
    expect(positionForIndex([1024, 2048], 2)).toEqual({ kind: "position", position: 3072 });
  });

  it("places an item at the midpoint between two neighbours", () => {
    expect(positionForIndex([1024, 2048, 3072], 1)).toEqual({ kind: "position", position: 1536 });
  });

  it("clamps indexes outside the column", () => {
    expect(positionForIndex([1024], 99)).toEqual({ kind: "position", position: 2048 });
    expect(positionForIndex([1024], -5)).toEqual({ kind: "position", position: 0 });
  });

  it("asks for a rebalance when neighbours are too close", () => {
    expect(positionForIndex([1, 1 + MIN_POSITION_GAP], 1)).toEqual({ kind: "rebalance" });
  });

  it("keeps ordering stable over many inserts into the same gap until a rebalance is needed", () => {
    let low = 0;
    const high = 1;
    let steps = 0;
    for (;;) {
      const result = positionForIndex([low, high], 1);
      if (result.kind === "rebalance") break;
      expect(result.position).toBeGreaterThan(low);
      expect(result.position).toBeLessThan(high);
      low = result.position;
      steps += 1;
    }
    expect(steps).toBeGreaterThan(15);
  });
});

describe("positionAfterLast and evenlySpacedPositions", () => {
  it("appends after the last item", () => {
    expect(positionAfterLast([])).toBe(POSITION_STEP);
    expect(positionAfterLast([5, 10])).toBe(10 + POSITION_STEP);
  });

  it("spaces items evenly", () => {
    expect(evenlySpacedPositions(3)).toEqual([1024, 2048, 3072]);
  });
});

describe("indexInFullColumn", () => {
  const full = ["a", "b", "c", "d"]; // the column without the moved task "x"

  it("places the task right after its visible upper neighbour", () => {
    expect(indexInFullColumn(full, ["b", "x", "d"], "x")).toBe(2);
  });

  it("places the task right before its visible lower neighbour when it is first", () => {
    expect(indexInFullColumn(full, ["x", "c"], "x")).toBe(2);
  });

  it("appends when the task is alone in the filtered view", () => {
    expect(indexInFullColumn(full, ["x"], "x")).toBe(4);
  });

  it("matches plain indexes when nothing is filtered", () => {
    expect(indexInFullColumn(full, ["a", "b", "c", "x", "d"], "x")).toBe(3);
    expect(indexInFullColumn(full, ["x", "a", "b", "c", "d"], "x")).toBe(0);
  });
});

describe("moveBetweenColumns", () => {
  const columns = { todo: ["a", "b", "c"], done: ["d"] };

  it("reorders within a column", () => {
    expect(moveBetweenColumns(columns, "c", "todo", 0)).toEqual({ todo: ["c", "a", "b"], done: ["d"] });
  });

  it("moves an item to another column", () => {
    expect(moveBetweenColumns(columns, "b", "done", 1)).toEqual({ todo: ["a", "c"], done: ["d", "b"] });
  });

  it("does not mutate the input", () => {
    moveBetweenColumns(columns, "a", "done", 0);
    expect(columns).toEqual({ todo: ["a", "b", "c"], done: ["d"] });
  });
});
