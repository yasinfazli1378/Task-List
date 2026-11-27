# APPROACH

> Written before implementation. Changes and findings will go into `ENGINEERING_LOG.md`.

## Understanding the problem

Key platform facts I need to account for: native views instead of DOM, scrolling on the UI
thread while my code runs on the JS thread, and async `onLayout` measurement. I'll test
these with small experiments instead of assuming.


Rendering only the visible rows is the easy part. The hard parts:
- **Unknown heights:** offsets are estimates that change as rows get measured, and each
  change can make content jump.
- **Keeping the view stable** during measurement corrections, prepends, expand/collapse and
  live updates.
- **Avoiding re-renders:** 20 updates/sec must re-render only the changed row.

## Architecture

- **ItemStore** (plain TS): `order: id[]`, `items: Map<id, Item>`,
  `expanded: Set<id>`. Each row subscribes to its own id via `useSyncExternalStore`, so an
  update notifies one row only. Expanded state lives here, not in the row, so it survives
  unmounting.
- **LayoutModel** (plain TS): row heights, measured ones cached by id, estimates for the rest.
- **VirtualList:** a `ScrollView` containing a top spacer, at most 100 rows keyed by id, and
  a bottom spacer.

## Algorithms & data structures

- **Fenwick tree** over heights: item offset, height update, and "which index is at scroll
  Y" are each O(log n). A rebuild is O(n), only needed on prepend.
- **Windowing:** on scroll, find the first and last index with overscan, cap the window at
  100 rows, and only set state if the range changed.
- **Measurement:** `onLayout` → update the tree, batched once per frame.
- **Scroll anchoring:** remember the first visible item and its offset from the top. After a
  change, `scrollTo` so it stays in place. First I'll try `maintainVisibleContentPosition`
  on native. Web needs the manual version. No anchoring when at the top.
- **Jump to index:** scroll to the estimate, let rows measure, re-scroll, and repeat until
  the error is < 1 px (max ~5 passes).
- **Live updates:** a 50 ms interval updates one random item, so only that row re-renders.
- **Data:** a seeded random generator, so the list is reproducible. Body length varies
  for different heights.

## Expected challenges

- Blank areas on fast flings, because JS lags behind the native scroll.
- Content jumps when scrolling up into rows that haven't been measured yet.
- `scrollTo` interrupting the user's fling.
- Web behaving differently from native. Final checks happen on a real device.

## Validation

- **Jest tests:** Fenwick tree vs a naive prefix sum; ItemStore prepend/update behaviour.
- **Debug overlay:** a real mounted-row counter, the window range, and per-row render counts.
- **Manual scenarios:** jump to random indices, prepend while scrolled down, expand then
  scroll away and back, scroll while updates run.
- **Performance:** DevTools profiler on web, plus Expo's FPS monitor on a phone in dev and
  production (`--no-dev --minify`) modes.
