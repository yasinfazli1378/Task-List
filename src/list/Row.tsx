import { memo, useCallback, useEffect } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import { LayoutModel } from '../layout/LayoutModel';
import { useExpanded, useItem } from '../store/hooks';
import { ItemStore } from '../store/ItemStore';
import { stats } from './stats';

interface Props {
  id: number;
  store: ItemStore;
  layout: LayoutModel;
}

/**
 * One list row. Props are only the id and two stable singletons, so the list re-rendering
 * (new range, new spacers) doesn't re-render mounted rows. A row re-renders only when its
 * own item or expanded flag changes.
 */
export const Row = memo(function Row({ id, store, layout }: Props) {
  const item = useItem(store, id);
  const expanded = useExpanded(store, id);
  stats.rowRenders++;

  useEffect(() => {
    stats.mounted++;
    stats.maxMounted = Math.max(stats.maxMounted, stats.mounted);
    return () => {
      stats.mounted--;
    };
  }, []);

  const onLayout = useCallback(
    (e: LayoutChangeEvent) => layout.setMeasured(id, e.nativeEvent.layout.height),
    [layout, id],
  );
  const toggle = useCallback(() => store.toggleExpanded(id), [store, id]);

  return (
    <Pressable onLayout={onLayout} onPress={toggle} style={styles.row}>
      <View style={styles.header}>
        <Text style={styles.title}>
          #{id} {item.title}
        </Text>
        <Text style={styles.value}>{item.value}</Text>
      </View>
      <Text style={styles.body}>{item.body}</Text>
      {item.tags.length > 0 && <Text style={styles.tags}>{item.tags.join(' · ')}</Text>}
      {expanded && (
        <View style={styles.details}>
          <Text>Version {item.version}</Text>
          <Text>{item.body}</Text>
          <Text style={styles.hint}>Tap to collapse</Text>
        </View>
      )}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#ccc',
    backgroundColor: '#fff',
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  title: { fontWeight: '600', flexShrink: 1 },
  value: { fontVariant: ['tabular-nums'], color: '#0a7' },
  body: { color: '#333', lineHeight: 20 },
  tags: { marginTop: 6, color: '#888', fontSize: 12 },
  details: { marginTop: 8, padding: 8, backgroundColor: '#f3f6ff', gap: 4 },
  hint: { color: '#888', fontSize: 12 },
});
