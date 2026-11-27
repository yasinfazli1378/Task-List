// Plain mutable counters for the debug overlay. Written by rows/list, read by the overlay
// on a timer, so updating them never causes a React render.
export const stats = {
  /** Row components currently mounted (counted in effects, not computed from the range). */
  mounted: 0,
  maxMounted: 0,
  /** Ids of mounted rows, to tell whether a live update hit a visible row. */
  mountedIds: new Set<number>(),
  /** Total Row mounts since start. rowRenders - mountsTotal = re-renders. */
  mountsTotal: 0,
  /** Total Row renders since start. */
  rowRenders: 0,
  /** VirtualList renders since start. */
  listRenders: 0,
  first: 0,
  last: -1,
  scrollY: 0,
  /** Scroll corrections applied by our anchoring. */
  anchorCorrections: 0,
  /** Live updates applied, and how many of them hit a mounted row. */
  updates: 0,
  updatesMounted: 0,
  /** Result of the last jump-to-index: re-scroll attempts, time to settle, final error (px). */
  lastJump: null as null | { index: number; tries: number; ms: number; error: number },
};
