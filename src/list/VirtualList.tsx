import {
  Ref,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
} from 'react';
import {
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  ScrollView,
  ScrollViewInstance,
  StyleSheet,
  View,
} from 'react-native';
import { computeWindow, Range, sameRange } from '../layout/computeWindow';
import { LayoutModel } from '../layout/LayoutModel';
import { ItemStore } from '../store/ItemStore';
import { Row } from './Row';
import { stats } from './stats';

const MAX_MOUNTED = 100;
/** Within this distance of the top, a prepend shows the new items instead of anchoring. */
const AT_TOP_PX = 1;

/** Frames without any layout activity before a jump is checked. */
const JUMP_QUIET_FRAMES = 3;
const JUMP_MAX_TRIES = 5;

export interface VirtualListHandle {
  scrollToIndex(index: number): void;
}

interface Props {
  store: ItemStore;
  layout: LayoutModel;
  ref?: Ref<VirtualListHandle>;
}

interface Jump {
  id: number;
  index: number;
  tries: number;
  quiet: number;
  start: number;
}

/**
 * Layout inside the ScrollView:
 *   [top spacer = offset(first)] [rows first..last, normal flow] [bottom spacer]
 * Rows in flow means an expanding row pushes the rows below it natively; only the spacers
 * depend on estimates.
 */
export function VirtualList({ store, layout, ref }: Props) {
  const scrollRef = useRef<ScrollViewInstance>(null);
  const scrollY = useRef(0);
  const viewportH = useRef(0);
  const pendingShift = useRef(0);
  const scrollAfterCommit = useRef(false);
  const jump = useRef<Jump | null>(null);
  /** Bumped on every layout change or anchor correction; lets a jump detect "settled". */
  const activity = useRef(0);
  const [range, setRange] = useState<Range>({ first: 0, last: -1 });
  // Re-render when layout changes (measurements, prepend) so spacers are recomputed.
  const [, forceRender] = useReducer((x: number) => x + 1, 0);
  stats.listRenders++;

  const updateRange = useCallback(() => {
    if (viewportH.current === 0) return;
    const next = computeWindow(
      layout,
      scrollY.current,
      viewportH.current,
      viewportH.current, // overscan: one screen above and below
      MAX_MOUNTED,
    );
    // Functional update: bail out (no render) when the range didn't change.
    setRange((prev) => (sameRange(prev, next) ? prev : next));
  }, [layout]);

  useEffect(
    () =>
      layout.subscribe((kind) => {
        activity.current++;
        if (kind === 'order') {
          // Prepend. Away from the top, follow the anchor row so the visible content stays
          // put. At the top, stay at 0 so the new items become visible.
          if (scrollY.current > AT_TOP_PX) {
            scrollY.current += layout.lastOrderShift.dy;
            stats.scrollY = scrollY.current;
            scrollAfterCommit.current = true;
          }
          layout.anchorIndex = layout.indexAt(scrollY.current);
        }
        forceRender();
        updateRange();
      }),
    [layout, updateRange],
  );

  // The prepend scroll must happen after the new spacer is committed, not before; otherwise
  // the old content would be scrolled for a frame. Layout effects run after the commit and,
  // on web, before paint.
  useLayoutEffect(() => {
    if (!scrollAfterCommit.current) return;
    scrollAfterCommit.current = false;
    stats.anchorCorrections++;
    scrollRef.current?.scrollTo({ y: scrollY.current, animated: false });
  });

  // Scroll anchoring: rows above the first visible row changed height, so the visible
  // content moved by dy. Scroll by the same amount to put it back. Several rows usually
  // measure in the same layout pass, so the deltas are summed and applied once (microtask,
  // which on web still runs before the browser paints).
  useEffect(() => {
    layout.setShiftListener((dy) => {
      activity.current++;
      if (pendingShift.current === 0) {
        queueMicrotask(() => {
          const shift = pendingShift.current;
          pendingShift.current = 0;
          if (shift === 0) return;
          scrollY.current += shift;
          stats.scrollY = scrollY.current;
          stats.anchorCorrections++;
          scrollRef.current?.scrollTo({ y: scrollY.current, animated: false });
        });
      }
      pendingShift.current += dy;
    });
    return () => layout.setShiftListener(null);
  }, [layout]);

  // Web only: the browser has its own CSS scroll anchoring, which hid the jump problem
  // (see log, section 3). Native has nothing like it, so turn it off to test our own anchoring.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const node = (scrollRef.current as any)?.getScrollableNode?.() as HTMLElement | undefined;
    if (node) node.style.overflowAnchor = 'none';
  }, []);

  // ---- jump to index ----
  // The target may never have been rendered, so its offset is an estimate. Plan:
  // 1. scroll to the estimate and make the target the anchor row;
  // 2. rows around it mount and measure; rows above it changing height are compensated by
  //    the normal anchoring, so the target stays at the top of the viewport;
  // 3. once nothing has changed for a few frames, compare scroll position with the target's
  //    (now better) offset and re-scroll if needed, up to JUMP_MAX_TRIES times.

  /** Scroll position that shows `index` at the top, clamped so we don't scroll past the end. */
  const targetY = useCallback(
    (index: number) =>
      Math.max(0, Math.min(layout.offsetOf(index), layout.totalHeight - viewportH.current)),
    [layout],
  );

  const goToJumpTarget = useCallback(() => {
    const j = jump.current;
    if (!j) return;
    j.index = layout.indexOfId(j.id) ?? j.index; // the target may have moved (prepend)
    scrollY.current = targetY(j.index);
    stats.scrollY = scrollY.current;
    layout.anchorIndex = j.index;
    scrollAfterCommit.current = true;
    forceRender(); // make sure a commit (and the layout effect's scrollTo) happens
    updateRange();
  }, [layout, targetY, updateRange]);

  const settleJump = useCallback(() => {
    let lastActivity = activity.current;
    const tick = () => {
      const j = jump.current;
      if (!j) return;
      if (activity.current !== lastActivity) {
        lastActivity = activity.current;
        j.quiet = 0;
      } else if (++j.quiet >= JUMP_QUIET_FRAMES) {
        const index = layout.indexOfId(j.id) ?? j.index;
        const error = Math.abs(scrollY.current - targetY(index));
        if (error <= 1 || j.tries >= JUMP_MAX_TRIES) {
          stats.lastJump = {
            index,
            tries: j.tries,
            ms: Math.round(performance.now() - j.start),
            error: Math.round(error),
          };
          jump.current = null;
          return;
        }
        j.tries++;
        j.quiet = 0;
        goToJumpTarget();
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, [layout, targetY, goToJumpTarget]);

  useImperativeHandle(
    ref,
    () => ({
      scrollToIndex(index: number) {
        if (layout.count === 0) return;
        const i = Math.max(0, Math.min(Math.floor(index), layout.count - 1));
        const already = jump.current !== null;
        jump.current = { id: store.idAt(i), index: i, tries: 0, quiet: 0, start: performance.now() };
        goToJumpTarget();
        if (!already) settleJump();
      },
    }),
    [layout, store, goToJumpTarget, settleJump],
  );

  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      scrollY.current = e.nativeEvent.contentOffset.y;
      stats.scrollY = scrollY.current;
      layout.anchorIndex = layout.indexAt(scrollY.current);
      updateRange();
    },
    [layout, updateRange],
  );

  const onLayout = useCallback(
    (e: LayoutChangeEvent) => {
      viewportH.current = e.nativeEvent.layout.height;
      updateRange();
    },
    [updateRange],
  );

  const { first, last } = range;
  stats.first = first;
  stats.last = last;
  const order = store.getOrder();
  const ids = order.slice(first, last + 1);
  const top = layout.offsetOf(first);
  const bottom = Math.max(0, layout.totalHeight - layout.offsetOf(last + 1));

  return (
    <ScrollView
      ref={scrollRef}
      style={styles.scroll}
      onScroll={onScroll}
      onLayout={onLayout}
      scrollEventThrottle={16}
    >
      <View style={{ height: top }} />
      {ids.map((id) => (
        <Row key={id} id={id} store={store} layout={layout} />
      ))}
      <View style={{ height: bottom }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
});
