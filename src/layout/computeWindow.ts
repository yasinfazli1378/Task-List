export interface Range {
  first: number;
  /** Inclusive. last < first means empty. */
  last: number;
}

interface Positions {
  count: number;
  indexAt(y: number): number;
}

/**
 * Which rows to mount for a scroll position.
 * Visible rows always win; overscan rows above/below fill the remaining budget,
 * so the result never exceeds maxRows no matter how small the rows are.
 */
export function computeWindow(
  layout: Positions,
  scrollY: number,
  viewportHeight: number,
  overscanPx: number,
  maxRows: number,
): Range {
  if (layout.count === 0 || maxRows <= 0) return { first: 0, last: -1 };

  const y = Math.max(0, scrollY);
  const visFirst = layout.indexAt(y);
  const visLast = layout.indexAt(y + viewportHeight);

  if (visLast - visFirst + 1 >= maxRows) {
    return { first: visFirst, last: visFirst + maxRows - 1 };
  }

  const first = layout.indexAt(Math.max(0, y - overscanPx));
  const last = layout.indexAt(y + viewportHeight + overscanPx);

  const spare = maxRows - (visLast - visFirst + 1);
  const above = visFirst - first;
  const below = last - visLast;
  if (above + below <= spare) return { first, last };

  // Over budget: split the spare rows, giving one side's leftovers to the other.
  const aboveAllowed = Math.min(above, Math.max(spare - below, Math.floor(spare / 2)));
  const belowAllowed = Math.min(below, spare - aboveAllowed);
  return { first: visFirst - aboveAllowed, last: visLast + belowAllowed };
}

export const sameRange = (a: Range, b: Range) => a.first === b.first && a.last === b.last;
