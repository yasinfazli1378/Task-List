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

## 3. LayoutModel + first VirtualList (no scroll anchoring yet)

**Done**
- `LayoutModel`: measured heights (by id) + estimates `a + b * sentences` in the Fenwick
  tree. `onLayout` measurements are batched and applied once per `requestAnimationFrame`.
- Estimate calibration: after the first 12 measured rows, a least-squares fit of
  height vs sentence count re-estimates all unmeasured rows. This runs while the user is at
  the top, so nothing visible moves. Total height went from a guess to ~5.81M px (~116 px/row on web).
- `computeWindow`: visible rows + one screen of overscan each side, hard cap of 100.
  Visible rows always win when trimming. 5 tests, including 50k rows of 1 px.
- `VirtualList`: top spacer, rows in normal flow (keyed by id), bottom spacer. `setRange`
  bails out when the range didn't change, so most scroll events don't render.
- Debug overlay: mounted count comes from row effects (real mounts), not from the range.

**Decision: off-screen updates don't touch layout**
- I first planned to invalidate a row's cached height when its item changes. But
  changing the height of an unmounted row *above* the viewport changes the top spacer and
  moves the visible content. With 20 updates/sec that would be constant jitter.
- Instead, an unmounted row keeps its old height. Every mount triggers `onLayout`, so it
  gets re-measured when it comes back anyway. I removed nothing yet; `subscribeChanges` in the
  store is currently unused.

**Checks on web** (scripted, by setting `scrollTop` on the ScrollView's div)
- Jumps to 5k, 50k, 1M, 2.9M, 5M px and the end: max mounted **23**, row renders ≈
  mounts (182 renders / 178 measured), so mounted rows weren't re-rendered by scrolling.
- Expanding row #2: height 130 → 254 px, **1** row render. Collapsing: +3 renders, likely
  the 2 extra rows mounted because more fit on screen (not verified).

**Problem found: content jumps when scrolling up into unmeasured rows**
- Test: start at an unvisited offset, scroll up 150 px × 25 steps, and track where the
  previous top row ends up vs where it should be.
  - Browser scroll anchoring off (`overflow-anchor: none`): total **4068 px** of
    unexpected movement, max **875 px** in one step.
  - Browser anchoring on (default): total **114 px**, max **57 px**. The browser
    adjusted `scrollTop` itself in 23 of 25 steps.
- Why: rows mounting above get their real height, which differs from the estimate, so
  everything below moves. Scrolling down doesn't have this problem because the changes are below.
- Important: **the browser hides this problem, but native has no CSS scroll anchoring.** On a
  phone it would look like the "off" case. So web with default settings is misleading here.
- Next: implement my own anchoring (or try `maintainVisibleContentPosition` on native), and
  test web with browser anchoring disabled so it behaves like native.
- Note: I clicked in the page a few times during these runs, which may have added noise.
- Not tested on a phone yet.

## 4. Scroll anchoring

**Approach**
- The list records the first visible row index (`anchorIndex`) on every scroll event.
- `setMeasured` now updates the tree immediately instead of once per frame. If the row is
  above the anchor, the visible content has just moved by `newHeight - oldHeight`, so the
  list scrolls by the same amount.
- Deltas from one layout pass are summed and applied in a single `scrollTo` via
  `queueMicrotask`. On web, `onLayout` comes from a ResizeObserver, which runs after layout
  but before paint, so the correction lands in the same frame and the jump is never painted.
- Only the re-render (spacers) is still batched per frame.
- Rows at or below the anchor don't trigger corrections, so expanding a visible row pushes
  the content below it, as expected.
- Web: browser scroll anchoring is now turned off (`overflow-anchor: none`), so web tests
  our anchoring instead of the browser's.

**Result on web** (same scroll-up test as section 3, browser anchoring off)

| Start offset | Step | Total unexpected movement | Max in one step |
|---|---|---|---|
| 3.5M px | 150 px | 5 px | 1 px |
| 1.5M px | 150 px | 5 px | 1 px |
| 4.5M px | 600 px | 6 px | 1 px |

- Before (section 3, anchoring off): 4068 px total, 875 px max. The 1 px left over is
  probably rounding (`scrollTop` vs fractional heights). Not investigated.
- 143 corrections during the three runs.

**Side note**
- Total estimated height was 8.52M px in this session vs 5.81M before. The browser pane
  was narrower this time, so text wrapped more and calibration produced larger estimates.
  Estimates depend on width, and calibration only runs once, so a rotation or resize would
  make estimates wrong (still corrected by measurement + anchoring).

**Known risks, not tested yet**
- On native, `onLayout` arrives asynchronously after the frame is drawn, so the jump may be
  visible for a frame or two before the correction.
- `scrollTo` uses the JS-side `scrollY`, which on native lags behind the real position
  during a fast scroll. Scrolling to `stale + delta` could pull the list backwards.
- On iOS, a programmatic `scrollTo` during momentum may stop the fling.
- An alternative to try on native: `maintainVisibleContentPosition`, which does this
  adjustment on the UI thread.

## 5. Live updates, prepend, and a UI pass

**Live updates**
- `useLiveUpdates`: `setInterval` every 50 ms calls `store.updateRandom()`. No React state
  is involved, so only the subscribed row (if mounted) re-renders.
- Random updates almost never hit a mounted row: 100 updates in 5 s hit 0 of the ~8
  mounted rows, which is about what you'd expect (8/50k). So I added `store.update(id)` and
  tested the case that matters directly:
  - 20 updates on mounted rows in 1 s: **exactly 20 row re-renders**, 1 new mount, and 8
    list renders. The list renders come from updates that changed a row's height, so the
    spacers had to be recalculated. List renders don't re-render rows (`memo` + stable props).
- Height changes from updates go through the normal `onLayout` → anchoring path.

**Prepend 100**
- `LayoutModel` handles the order change: it remembers the anchor row's id, rebuilds the
  tree, and reports `dy` = how far that row moved (the sum of the 100 new estimates).
- The list adds `dy` to `scrollY` and recomputes the window in the same render. The actual
  `scrollTo` happens in `useLayoutEffect`, after the bigger spacer is committed. Scrolling
  before the commit would show the wrong content for a frame.
- At the top (`scrollY <= 1`) there's no anchoring, so the new items become visible.
- Results on web (position of the first visible row, before → after):
  - 150k px: `#539 -44.5 → -44.5`
  - 6 more trials at 0.9M–3.1M px, 3 with live updates on and 3 off: max 1 px difference
  - At the top: first row changes to the new item, `scrollTop` stays 0
- **Unexplained:** in two earlier runs (at ~300k and 900k px) the visible row moved by
  ~535–561 px after a prepend. I couldn't reproduce it in the 7 runs above. Those runs
  happened while the page was also being clicked manually, which is a possible cause but
  not proven. To recheck on a phone.

**Also seen**
- Setting `scrollTop` to 300000 once ended at 279652 after anchor corrections, which is a
  ~20k px difference. Most jumps land within ~400 px. Not investigated yet, but it matters for
  jump-to-index.
- One fresh load showed the list at `scrollTop 348` instead of 0. A second fresh load
  stayed at 0 for 2 s. Probably the browser restoring scroll on reload; not investigated.

**UI pass (requested)**
- Card-style rows, a dark header with buttons (+100 on top, live updates toggle), and the
  debug counters as small stat chips. Visual design isn't assessed, but the counters are
  easier to read in the screen recording.
- The row now measures an outer `View` (which includes the card margin), not the `Pressable`.
