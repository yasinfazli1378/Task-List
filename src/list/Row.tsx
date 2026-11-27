import { memo, useCallback, useEffect } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import { LayoutModel } from '../layout/LayoutModel';
import { useExpanded, useItem } from '../store/hooks';
import { ItemStore } from '../store/ItemStore';
import { colors } from '../theme';
import { stats } from './stats';

interface Props {
  id: number;
  store: ItemStore;
  layout: LayoutModel;
}

const TAG_COLORS: Record<string, string> = {
  urgent: '#e5484d',
  new: '#30a46c',
  draft: '#8e8e93',
  archived: '#6e56cf',
};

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
    stats.mountsTotal++;
    stats.mountedIds.add(id);
    stats.maxMounted = Math.max(stats.maxMounted, stats.mounted);
    return () => {
      stats.mounted--;
      stats.mountedIds.delete(id);
    };
  }, [id]);

  const onLayout = useCallback(
    (e: LayoutChangeEvent) => layout.setMeasured(id, e.nativeEvent.layout.height),
    [layout, id],
  );
  const toggle = useCallback(() => store.toggleExpanded(id), [store, id]);

  // The outer View is what gets measured: it includes the card's vertical margin.
  return (
    <View onLayout={onLayout} style={styles.outer}>
      <Pressable
        onPress={toggle}
        style={({ pressed }) => [styles.card, expanded && styles.cardExpanded, pressed && styles.pressed]}
      >
        <View style={styles.header}>
          <Text style={styles.id}>#{id}</Text>
          <Text style={styles.title} numberOfLines={1}>
            {item.title}
          </Text>
          <View style={styles.valuePill}>
            <Text style={styles.value}>{item.value}</Text>
          </View>
        </View>

        <Text style={styles.body}>{item.body}</Text>

        {item.tags.length > 0 && (
          <View style={styles.tags}>
            {item.tags.map((t, i) => (
              <Text key={i} style={[styles.tag, { color: TAG_COLORS[t] ?? colors.accent }]}>
                {t}
              </Text>
            ))}
          </View>
        )}

        {expanded && (
          <View style={styles.details}>
            <Text style={styles.detailsLabel}>Details · version {item.version}</Text>
            <Text style={styles.detailsText}>{item.body}</Text>
          </View>
        )}

        <Text style={styles.hint}>{expanded ? 'Tap to collapse' : 'Tap to expand'}</Text>
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  outer: { paddingHorizontal: 12, paddingVertical: 5 },
  card: {
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  cardExpanded: { borderColor: colors.accent, borderWidth: 1 },
  pressed: { opacity: 0.85 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  id: { color: colors.muted, fontSize: 12, fontVariant: ['tabular-nums'] },
  title: { flex: 1, fontSize: 16, fontWeight: '600', color: colors.text },
  valuePill: {
    backgroundColor: colors.accentSoft,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 2,
  },
  value: { color: colors.accent, fontWeight: '700', fontVariant: ['tabular-nums'] },
  body: { color: colors.textSoft, fontSize: 14, lineHeight: 20 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  tag: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    backgroundColor: colors.bg,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    overflow: 'hidden',
  },
  details: {
    marginTop: 12,
    padding: 12,
    borderRadius: 10,
    backgroundColor: colors.accentSoft,
    gap: 6,
  },
  detailsLabel: { fontSize: 12, fontWeight: '700', color: colors.accent },
  detailsText: { fontSize: 14, lineHeight: 20, color: colors.text },
  hint: { marginTop: 10, fontSize: 12, color: colors.muted },
});
