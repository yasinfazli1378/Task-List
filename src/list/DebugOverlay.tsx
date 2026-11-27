import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LayoutModel } from '../layout/LayoutModel';
import { ItemStore } from '../store/ItemStore';
import { stats } from './stats';

/** Polls the counters 4x per second. Its own renders don't touch the list. */
export function DebugOverlay({ store, layout }: { store: ItemStore; layout: LayoutModel }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 250);
    return () => clearInterval(t);
  }, []);

  return (
    <View style={styles.box} pointerEvents="none">
      <Text style={styles.text}>
        mounted {stats.mounted} (max {stats.maxMounted}) · range {stats.first}–{stats.last}
      </Text>
      <Text style={styles.text}>
        scrollY {Math.round(stats.scrollY)} / {Math.round(layout.totalHeight)} · items{' '}
        {store.length} · measured {layout.measuredCount}
      </Text>
      <Text style={styles.text}>
        renders: list {stats.listRenders} · rows {stats.rowRenders} · anchor fixes{' '}
        {stats.anchorCorrections}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: '#111', paddingHorizontal: 12, paddingVertical: 6 },
  text: { color: '#0f0', fontFamily: 'monospace', fontSize: 11 },
});
