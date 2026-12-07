/**
 * Ordering of tasks inside a board column using fractional positions.
 *
 * Every task stores a floating-point `position`. Moving a task between two neighbours only
 * rewrites that one task: it gets the midpoint of the neighbours' positions. When two
 * neighbours get too close to split (after many moves into the same gap) the column is
 * rebalanced, i.e. renumbered with evenly spaced positions.
 */

export const POSITION_STEP = 1024;
/** Below this gap the midpoint would lose precision, so the column is renumbered instead. */
export const MIN_POSITION_GAP = 1e-6;

export type PositionResult = { kind: "position"; position: number } | { kind: "rebalance" };

/**
 * Computes the position for an item inserted at `targetIndex` into a column whose other items
 * (already excluding the moved item) have the given positions, sorted ascending.
 */
export function positionForIndex(sortedPositions: readonly number[], targetIndex: number): PositionResult {
  const index = clamp(Math.trunc(targetIndex), 0, sortedPositions.length);
  const before = index > 0 ? sortedPositions[index - 1] : undefined;
  const after = index < sortedPositions.length ? sortedPositions[index] : undefined;

  if (before === undefined && after === undefined) return { kind: "position", position: POSITION_STEP };
  if (before === undefined) return { kind: "position", position: after! - POSITION_STEP };
  if (after === undefined) return { kind: "position", position: before + POSITION_STEP };
  if (after - before < MIN_POSITION_GAP * 2) return { kind: "rebalance" };
  return { kind: "position", position: before + (after - before) / 2 };
}

/** Position for a new item appended at the end of a column. */
export function positionAfterLast(sortedPositions: readonly number[]): number {
  const last = sortedPositions[sortedPositions.length - 1];
  return last === undefined ? POSITION_STEP : last + POSITION_STEP;
}

/** Evenly spaced positions for `count` items: 1024, 2048, ... */
export function evenlySpacedPositions(count: number): number[] {
  return Array.from({ length: count }, (_, i) => (i + 1) * POSITION_STEP);
}

/**
 * Pure helper used by the board UI for optimistic updates: moves `id` from its current place
 * to `targetIndex` of `targetColumn` and returns new column arrays (ids only).
 */
export function moveBetweenColumns<C extends string>(
  columns: Readonly<Record<C, readonly string[]>>,
  id: string,
  targetColumn: C,
  targetIndex: number,
): Record<C, string[]> {
  const next = {} as Record<C, string[]>;
  for (const key of Object.keys(columns) as C[]) {
    next[key] = columns[key].filter((itemId) => itemId !== id);
  }
  const target = next[targetColumn];
  target.splice(clamp(targetIndex, 0, target.length), 0, id);
  return next;
}

/**
 * The board may show a filtered subset of a column. After a drop, `visibleOrder` is the new
 * order of the visible ids (including the moved one); this translates the drop position into
 * an index among *all* other tasks of the column (`fullColumn`, without the moved task):
 * right after the visible task above it, or right before the visible task below it.
 */
export function indexInFullColumn(fullColumn: readonly string[], visibleOrder: readonly string[], movedId: string): number {
  const at = visibleOrder.indexOf(movedId);
  const above = at > 0 ? visibleOrder[at - 1] : undefined;
  if (above !== undefined && fullColumn.includes(above)) return fullColumn.indexOf(above) + 1;
  const below = at >= 0 ? visibleOrder[at + 1] : undefined;
  if (below !== undefined && fullColumn.includes(below)) return fullColumn.indexOf(below);
  return fullColumn.length;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
