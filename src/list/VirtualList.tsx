import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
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

interface Props {
  store: ItemStore;
  layout: LayoutModel;
}

/**
 * Layout inside the ScrollView:
 *   [top spacer = offset(first)] [rows first..last, normal flow] [bottom spacer]
 * Rows in flow means an expanding row pushes the rows below it natively; only the spacers
 * depend on estimates.
 */
export function VirtualList({ store, layout }: Props) {
  const scrollRef = useRef<ScrollViewInstance>(null);
  const scrollY = useRef(0);
  const viewportH = useRef(0);
  const pendingShift = useRef(0);
  const scrollAfterCommit = useRef(false);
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
