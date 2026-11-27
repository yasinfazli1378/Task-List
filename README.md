# Virtual List

A single-screen Expo app that renders 50,000 locally generated items with variable heights,
using a virtualization engine written from scratch (no FlatList, FlashList or other list library).

- **Live web build:** https://virtual-list.expo.app
- **Initial plan:** [APPROACH.md](APPROACH.md) (committed before any implementation)
- **Engineering log:** [ENGINEERING_LOG.md](ENGINEERING_LOG.md)
- **Screen recording:** _TODO: add link_

## Running it

Requirements: a current Node.js LTS and npm (developed with Node 24). For a phone: the **Expo Go** app, on the same Wi-Fi as the
computer.

```bash
npm install
npm start          # dev server; scan the QR code with Expo Go (iOS: Camera app)
npm run web        # or open in a browser at http://localhost:8081
npm test           # unit tests (Jest)
npm run bench      # Fenwick tree vs prefix-array benchmark
```

Notes:
- Expo Go (SDK 58) asks you to be signed in to the same Expo account in Expo Go and in the
  CLI (`npx expo login`).
- On Windows PowerShell with script execution disabled, use `npm.cmd` / `npx.cmd`.

## What's on screen

- **+100 on top**: inserts 100 new items at the start of the list.
- **Live updates**: toggles 20 random item updates per second (on by default).
- **Index + Jump / Random**: scrolls to any index, including items never rendered.
- **Tap a row**: expand/collapse.
- **Stat chips**: `mounted` (current / max, counted from real mounts and unmounts), mounted
  `range`, item count, rows `measured` so far, and live `updates` (how many hit a mounted row).

## How it works (short)

| Part | File | Role |
|---|---|---|
| ItemStore | `src/store/ItemStore.ts` | Data outside React: id order, lazily generated items, expanded set, per-id subscriptions |
| Row hooks | `src/store/hooks.ts` | `useSyncExternalStore` per id, so an update re-renders one row |
| FenwickTree | `src/layout/FenwickTree.ts` | Row heights; O(log n) offset, update, and "row at y" |
| LayoutModel | `src/layout/LayoutModel.ts` | Measured heights (by id) + estimates, calibration, anchoring deltas |
| computeWindow | `src/layout/computeWindow.ts` | Visible rows + overscan, hard cap of 100 |
| VirtualList | `src/list/VirtualList.tsx` | ScrollView with top spacer, rows in flow, bottom spacer; anchoring; jump-to-index |

Key decisions (details and reasoning in the log):
- Rows are keyed by **item id**, and expanded state lives in the store, so identity and state
  survive unmounting and prepends.
- Unmeasured rows use an estimate `a + b × sentences`, fitted by least squares after the
  first screen is measured.
- **Scroll anchoring** is done in JS: when a row above the first visible row changes height,
  the list scrolls by the same delta. The browser's own CSS anchoring is turned off on web,
  because it hid the problem that native would show.
- **Prepend** shifts the scroll position by the height of the inserted rows after the new
  spacer is committed (`useLayoutEffect`), unless the user is at the top.
- **Jump to index** scrolls to the estimate, keeps the target anchored while rows measure,
  then re-checks once layout is quiet (up to 5 retries).

## Performance measurements

**Web**: dev bundle, Chromium (desktop browser pane), scripted tests reading the DOM.

| Measurement | Result |
|---|---|
| Max mounted rows (full-list scroll, 30 random jumps) | 23 (cap: 100) |
| Scroll up into unmeasured rows, our anchoring on | max 1 px unexpected movement (was 875 px without anchoring) |
| 20 updates on mounted rows | exactly 20 row re-renders |
| 100 random updates (~8 rows mounted) | 0 row re-renders |
| Prepend 100 mid-list (7 trials) | visible row moved ≤ 1 px |
| 30 random jumps | 30/30 visible, ≤ 2 retries, settle median 138 ms, max 243 ms |
| Store creation, 50k ids (lazy) | 0.7 ms (eager generation: ~300 ms) |
| Fenwick tree, 10k height updates + lookups on 50k rows (Node) | 21–29 ms (prefix array: 534–592 ms) |

**iPhone (Expo Go, dev bundle)**: _TODO: device model, iOS version, UI/JS FPS, max mounted,
results of the scroll-up / fling / prepend / jump tests._

## Requirements status

**Completed (verified on web)**
- 50,000 items, never all mounted
- Dynamic heights, no fixed row height, nothing measured in advance
- At most 100 mounted rows, enforced in `computeWindow` and checked with a real mount counter
- Expand / collapse with preserved state
- Prepend 100 items with visual position kept (or new items shown when at the top)
- 20 updates per second without re-rendering unrelated rows
- Jump to any index, including never-rendered items
- Item identity and expanded state preserved across all operations

**Partially completed**
- Smooth scrolling in both directions: verified on web. Not yet measured on a phone. On
  native, `onLayout` arrives after the frame is drawn and `scrollTo` uses a possibly stale JS
  scroll position, so a short visible jump or an interrupted fling on iOS is possible
  (`maintainVisibleContentPosition` is the planned experiment).
- Native performance measurements: pending (see TODO above).

**Known issues / not done**
- Two early prepend runs on web moved the view by ~550 px. Not reproducible afterwards and
  not explained (see log, section 5).
- Jump-to-index doesn't detect the user scrolling during the ~250 ms settle phase.
- Estimates are calibrated once. A width change (rotation) leaves them less accurate; this
  is still corrected by measurement + anchoring.
- No view recycling: rows mount/unmount as they enter and leave the window.

## AI usage

I used **Claude Code** (Anthropic) throughout: for drafting APPROACH.md, writing most of the
code and tests, and writing up the engineering log from the measurements.

How the output was validated:
- **Unit tests** (16, Jest): the Fenwick tree against a naive implementation on random data,
  the window cap (including 50k rows of 1 px), and store behaviour (prepend, notifications).
- **Benchmarks** to back the data-structure choice, not just assert it.
- **Scripted browser tests** that measure real DOM positions: anchoring drift, prepend
  position, jump accuracy, re-render counts. The log records failures and unexplained results too.
- **Manual testing on an iPhone** with Expo Go (results: see the TODO above).
- Each step was run and checked before it was committed, so the commit history shows the
  order in which things were built and verified.
