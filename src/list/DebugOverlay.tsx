import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LayoutModel } from '../layout/LayoutModel';
import { ItemStore } from '../store/ItemStore';
import { colors } from '../theme';
import { stats } from './stats';

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.value}>{value}</Text>
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

/** Polls the counters 4x per second. Its own renders don't touch the list. */
export function DebugOverlay({ store, layout }: { store: ItemStore; layout: LayoutModel }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 250);
    return () => clearInterval(t);
  }, []);

  const reRenders = stats.rowRenders - stats.mountsTotal;
  return (
    <View style={styles.bar} pointerEvents="none">
      <Stat label="mounted" value={`${stats.mounted} / max ${stats.maxMounted}`} />
      <Stat label="range" value={`${stats.first}–${stats.last}`} />
      <Stat label="items" value={store.length.toLocaleString()} />
      <Stat label="measured" value={layout.measuredCount} />
      <Stat label="updates (on screen)" value={`${stats.updates} (${stats.updatesMounted})`} />
      <Stat label="row re-renders" value={reRenders} />
      <Stat label="anchor fixes" value={stats.anchorCorrections} />
      <Stat label="list renders" value={stats.listRenders} />
      {stats.lastJump && (
        <Stat
          label="last jump"
          value={`#${stats.lastJump.index} · ${stats.lastJump.tries} retries · ${stats.lastJump.ms} ms · ±${stats.lastJump.error}px`}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingHorizontal: 12,
    paddingBottom: 10,
    backgroundColor: colors.header,
  },
  stat: {
    backgroundColor: '#24262f',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  value: { color: colors.ok, fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  label: { color: '#9aa0ad', fontSize: 9, textTransform: 'uppercase', letterSpacing: 0.5 },
});
