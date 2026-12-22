import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronRight, Laptop } from 'lucide-react-native';

import { Chip, ProgressBar } from '../../components/ui';
import { colors, inr } from '../../theme';

export function RequestCard({ item, onPress }) {
  const chip = item.chip || { label: 'In Review', tone: 'slate', step: 1, steps: 4, value_label: 'Estimated Value' };
  return (
    <Pressable style={styles.card} onPress={onPress}>
      <View style={styles.row}>
        <View style={styles.thumb}>
          <Laptop size={22} color={colors.navy} />
        </View>
        <View style={{ flex: 1 }}>
          <View style={styles.titleRow}>
            <Text style={styles.model} numberOfLines={1}>{item.model}</Text>
            <Text style={styles.price}>{inr(item.amount)}</Text>
          </View>
          <Text style={styles.meta}>{item.request_id}   •   {item.date_label}</Text>
          <Chip label={chip.label} tone={chip.tone} />
        </View>
        <View style={styles.valueCol}>
          <ChevronRight size={16} color="#CBD5E1" />
          <Text style={styles.valueLabel}>{chip.value_label}</Text>
        </View>
      </View>
      <ProgressBar step={chip.step} steps={chip.steps} />
      <Text style={styles.stepText}>{chip.step} / {chip.steps}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  row: { flexDirection: 'row', gap: 12 },
  thumb: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  model: { flex: 1, fontWeight: '800', color: colors.navy, fontSize: 15 },
  price: { fontWeight: '800', color: colors.navy },
  meta: { color: '#94A3B8', fontSize: 12, marginVertical: 4 },
  valueCol: { alignItems: 'flex-end', justifyContent: 'space-between' },
  valueLabel: { color: '#94A3B8', fontSize: 11, textAlign: 'right', width: 70 },
  stepText: { alignSelf: 'flex-end', marginTop: 4, color: '#94A3B8', fontSize: 12, fontWeight: '700' },
});
