import { StatusBar } from 'expo-status-bar';
import { useCallback, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { LayoutModel } from './src/layout/LayoutModel';
import { DebugOverlay } from './src/list/DebugOverlay';
import { stats } from './src/list/stats';
import { Toolbar } from './src/list/Toolbar';
import { useLiveUpdates } from './src/list/useLiveUpdates';
import { VirtualList, VirtualListHandle } from './src/list/VirtualList';
import { ItemStore } from './src/store/ItemStore';
import { colors } from './src/theme';

const ITEM_COUNT = 50_000;
const PREPEND_COUNT = 100;

// Module-level singletons: created once, never recreated by renders.
const store = new ItemStore(ITEM_COUNT);
const layout = new LayoutModel(store);

// Dev-only handle for scripted tests in the browser console.
if (__DEV__) (globalThis as any).__vl = { store, layout, stats };

export default function App() {
  const [liveUpdates, setLiveUpdates] = useState(true);
  useLiveUpdates(store, liveUpdates);

  const listRef = useRef<VirtualListHandle>(null);
  if (__DEV__) (globalThis as any).__vl.list = listRef;

  const prepend = useCallback(() => store.prepend(PREPEND_COUNT), []);
  const toggleUpdates = useCallback(() => setLiveUpdates((v) => !v), []);
  const jump = useCallback((index: number) => listRef.current?.scrollToIndex(index), []);
  const itemCount = useCallback(() => store.length, []);

  return (
    <View style={styles.container}>
      <View style={styles.top}>
        <Toolbar
          onPrepend={prepend}
          liveUpdates={liveUpdates}
          onToggleUpdates={toggleUpdates}
          onJump={jump}
          itemCount={itemCount}
        />
        <DebugOverlay store={store} layout={layout} />
      </View>
      <VirtualList ref={listRef} store={store} layout={layout} />
      <StatusBar style="light" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  // paddingTop keeps the header below the phone's status bar (safe-area handling skipped on purpose).
  top: { backgroundColor: colors.header, paddingTop: 40 },
});
