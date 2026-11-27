# Engineering Log

Entries are appended in order and not rewritten afterwards.

## 1. Data generator + ItemStore

**Done**
- Seeded PRNG (mulberry32). Each item is derived from its own id, so the list is reproducible.
- `ItemStore` keeps `order` (ids), an item cache, the expanded set, and per-id listeners.
  Rows will read through `useSyncExternalStore` (`src/store/hooks.ts`).
- Jest (`jest-expo`) with 7 tests: determinism, prepend keeps ids/identity/expanded state,
  an update notifies exactly one listener, unsubscribe works.

**Decision: lazy item generation (not in APPROACH.md)**
- Items are generated the first time they're read, then cached. Only ids exist up front.
- For height estimates I only need the sentence count. It's the PRNG's first draw, so
  `sentenceCountFor(id)` gets it without building the item.
- Measured on web (dev bundle, desktop Chromium in the Claude desktop app's browser pane):
  - store with 50k ids: **0.7 ms**
  - eager generation of all 50k items: **~300 ms** (two runs: 297 ms, 318 ms)
- Not measured on a phone yet. It will likely be slower there, which makes the lazy
  approach more important.
- Trade-off: the first read of an item costs a little generation work during scroll.
  Small per row, but worth watching in profiles.

**Problems**
- `npx expo install ... -- --save-dev` put the Jest packages in `dependencies`. Moved them
  to `devDependencies` by hand.
- TypeScript 6 didn't pick up `@types/jest` automatically, so `tsc` failed on `it`/`expect`.
  Fixed with `"types": ["jest"]` in tsconfig.

## 2. Fenwick tree

**Done**
- `src/layout/FenwickTree.ts`: O(n) build, O(log n) `set`, `prefixSum` and `indexAt(y)`.
  `indexAt` walks the tree top-down instead of binary searching over `prefixSum`
  (O(log n) instead of O(log² n)).
- 4 tests against a naive O(n) implementation: random sizes (1 to 1000), mixed
  integer/fractional heights, row-boundary cases, and offsets past the end.

**Benchmark** (`npm run bench`, Node/Jest on desktop, not a phone; 50k rows,
10k ops of one height change + one lookup)

| | run 1 | run 2 | run 3 | run 4 |
|---|---|---|---|---|
| Fenwick tree | 27 ms | 25 ms | 21 ms | 29 ms |
| Prefix array (patch i..end) | 574 ms | 578 ms | 534 ms | 592 ms |

- About 20–25× faster. In frame-budget terms: if ~100 rows measure in one frame, the
  prefix array costs ~5.7 ms of a 16 ms frame, the Fenwick tree ~0.25 ms. Build time is
  the same for both (3–4 ms for 50k), so a rebuild on prepend is fine.
- The timer in the jest-expo environment only gives whole milliseconds, so these numbers
  are rough. They're good enough to compare the two approaches, not for absolute timings.

**Open risk**
- `set` applies deltas, so floating-point error can build up over many updates. Not seen
  in tests (6-digit precision held). If it shows up, rebuilding the tree occasionally would fix it.
