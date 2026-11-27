import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors } from '../theme';

interface Props {
  onPrepend: () => void;
  liveUpdates: boolean;
  onToggleUpdates: () => void;
  onJump: (index: number) => void;
  itemCount: () => number;
}

function Button({ label, onPress, active }: { label: string; onPress: () => void; active?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.button, active && styles.buttonActive, pressed && styles.pressed]}
    >
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
}

export function Toolbar({ onPrepend, liveUpdates, onToggleUpdates, onJump, itemCount }: Props) {
  const [text, setText] = useState('');

  const jump = () => {
    const index = parseInt(text, 10);
    if (!Number.isNaN(index)) onJump(index);
  };
  const jumpRandom = () => {
    const index = Math.floor(Math.random() * itemCount());
    setText(String(index));
    onJump(index);
  };

  return (
    <View style={styles.bar}>
      <View style={styles.titleRow}>
        <Text style={styles.title}>Virtual List</Text>
        <Text style={styles.subtitle}>custom virtualization · 50k rows</Text>
      </View>
      <View style={styles.actions}>
        <Button label="+100 on top" onPress={onPrepend} />
        <Button
          label={liveUpdates ? '● Live updates' : '○ Live updates'}
          onPress={onToggleUpdates}
          active={liveUpdates}
        />
      </View>
      <View style={styles.actions}>
        <TextInput
          value={text}
          onChangeText={setText}
          onSubmitEditing={jump}
          placeholder="Index"
          placeholderTextColor="#6b7080"
          keyboardType="number-pad"
          returnKeyType="go"
          style={styles.input}
        />
        <Button label="Jump" onPress={jump} active />
        <Button label="Random" onPress={jumpRandom} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { backgroundColor: colors.header, paddingHorizontal: 12, paddingTop: 12, paddingBottom: 10, gap: 10 },
  titleRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' },
  title: { color: colors.headerText, fontSize: 20, fontWeight: '800' },
  subtitle: { color: '#9aa0ad', fontSize: 12 },
  actions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' },
  button: {
    backgroundColor: '#2a2c36',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  buttonActive: { backgroundColor: colors.accent },
  pressed: { opacity: 0.7 },
  buttonText: { color: colors.headerText, fontWeight: '600', fontSize: 13 },
  input: {
    flex: 1,
    minWidth: 90,
    backgroundColor: '#2a2c36',
    color: colors.headerText,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
  },
});
