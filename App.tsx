import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import { LayoutModel } from './src/layout/LayoutModel';
import { DebugOverlay } from './src/list/DebugOverlay';
import { VirtualList } from './src/list/VirtualList';
import { ItemStore } from './src/store/ItemStore';

const ITEM_COUNT = 50_000;

// Module-level singletons: created once, never recreated by renders.
const store = new ItemStore(ITEM_COUNT);
const layout = new LayoutModel(store);

export default function App() {
  return (
    <View style={styles.container}>
      <DebugOverlay store={store} layout={layout} />
      <VirtualList store={store} layout={layout} />
      <StatusBar style="auto" />
    </View>
  );
}

const styles = StyleSheet.create({
  // paddingTop keeps the overlay below the phone's status bar (safe-area handling skipped on purpose).
  container: { flex: 1, backgroundColor: '#fff', paddingTop: 40 },
});
