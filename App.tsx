import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Button, StyleSheet, Text, View } from 'react-native';
import { generateItem } from './src/data/generate';
import { ItemStore } from './src/store/ItemStore';

const ITEM_COUNT = 50_000;

const t0 = performance.now();
const store = new ItemStore(ITEM_COUNT);
const storeMs = performance.now() - t0;

// Temporary diagnostics screen: checks the store and measures what eager generation would cost.
export default function App() {
  const [eagerMs, setEagerMs] = useState<number | null>(null);

  const benchmarkEager = () => {
    const start = performance.now();
    let chars = 0;
    for (let id = 0; id < ITEM_COUNT; id++) chars += generateItem(id).body.length;
    setEagerMs(performance.now() - start);
    console.log(`eager generation: ${ITEM_COUNT} items, ${chars} body chars`);
  };

  const sample = store.getItem(store.idAt(0));

  return (
    <View style={styles.container}>
      <Text>Items: {store.length}</Text>
      <Text>Store created in {storeMs.toFixed(1)} ms (lazy)</Text>
      <Text>Materialized: {store.materializedCount}</Text>
      <Text>
        Eager generation of all items: {eagerMs === null ? 'not run' : `${eagerMs.toFixed(0)} ms`}
      </Text>
      <Button title="Benchmark eager generation" onPress={benchmarkEager} />
      <Text style={styles.sample}>
        #{sample.id} {sample.title}: {sample.body}
      </Text>
      <StatusBar style="auto" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 16,
  },
  sample: { marginTop: 16, color: '#555' },
});
