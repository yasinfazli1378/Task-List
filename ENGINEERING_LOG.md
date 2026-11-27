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
