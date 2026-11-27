import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import {
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { computeWindow, Range, sameRange } from '../layout/computeWindow';
import { LayoutModel } from '../layout/LayoutModel';
import { ItemStore } from '../store/ItemStore';
import { Row } from './Row';
import { stats } from './stats';

const MAX_MOUNTED = 100;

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
  const scrollY = useRef(0);
  const viewportH = useRef(0);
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
      layout.subscribe(() => {
        forceRender();
        updateRange();
      }),
    [layout, updateRange],
  );

  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      scrollY.current = e.nativeEvent.contentOffset.y;
      stats.scrollY = scrollY.current;
      updateRange();
    },
    [updateRange],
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
