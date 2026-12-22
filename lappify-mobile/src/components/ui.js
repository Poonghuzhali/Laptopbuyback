import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronDown, ChevronLeft } from 'lucide-react-native';

import { colors } from '../theme';

export function Logo({ width = 220 }) {
  return (
    <View style={{ width, alignItems: 'center' }}>
      <Text style={{ color: '#fff', fontSize: 32, fontWeight: '800', textAlign: 'center' }}>Vetri Buyback</Text>
      <Text style={{ color: 'rgba(255,255,255,0.9)', fontSize: 11, fontWeight: '700', letterSpacing: 1, marginTop: 2 }}>
        LAPTOP SALES & SERVICE
      </Text>
    </View>
  );
}

export function OrangeHeader({ title, onBack, right, light = true }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
      {onBack ? (
        <Pressable onPress={onBack} hitSlop={12} style={styles.headerSide}>
          <ChevronLeft color="#fff" size={26} />
        </Pressable>
      ) : <View style={styles.headerSide} />}
      <Text style={styles.headerTitle} numberOfLines={1}>{title}</Text>
      <View style={styles.headerRight}>{right}</View>
      {light ? null : null}
    </View>
  );
}

export function FieldLabel({ children }) {
  return <Text style={styles.fieldLabel}>{children}</Text>;
}

export function TextField({ icon, right, ...props }) {
  return (
    <View style={styles.field}>
      {icon}
      <TextInput
        placeholderTextColor={colors.placeholder}
        style={styles.input}
        {...props}
      />
      {right}
    </View>
  );
}

export function SelectBox({ label, value, placeholder = 'Select', options, onChange }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ flex: 1 }}>
      {label ? <FieldLabel>{label}</FieldLabel> : null}
      <Pressable style={styles.select} onPress={() => setOpen(true)}>
        <Text style={[styles.selectText, !value && { color: colors.placeholder }]} numberOfLines={1}>
          {value || placeholder}
        </Text>
        <ChevronDown size={16} color="#94A3B8" />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            <Text style={styles.sheetTitle}>{label || placeholder}</Text>
            <ScrollView style={{ maxHeight: 360 }}>
              {options.map((option) => (
                <Pressable
                  key={option}
                  style={styles.sheetRow}
                  onPress={() => {
                    onChange(option);
                    setOpen(false);
                  }}
                >
                  <Text style={[styles.sheetRowText, option === value && { color: colors.orange, fontWeight: '800' }]}>{option}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

export function PrimaryButton({ label, onPress, loading, color = colors.orange, icon, disabled, outline = false }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [styles.button, {
        backgroundColor: outline ? '#fff' : color,
        borderWidth: outline ? 1.5 : 0,
        borderColor: color,
        opacity: disabled ? 0.55 : pressed ? 0.9 : 1,
      }]}
    >
      {loading ? <ActivityIndicator color={outline ? color : '#fff'} /> : (
        <Text style={[styles.buttonText, outline && { color }]}>{label}{icon ? `  ${icon}` : ''}</Text>
      )}
    </Pressable>
  );
}

export function Chip({ label, tone = 'orange' }) {
  const palette = {
    orange: { bg: '#FFF4E8', text: '#D97706' },
    green: { bg: '#ECFDF3', text: '#15803D' },
    slate: { bg: '#F1F5F9', text: '#475569' },
    red: { bg: '#FEF2F2', text: '#DC2626' },
  }[tone] || { bg: '#FFF4E8', text: '#D97706' };
  return (
    <View style={[styles.chip, { backgroundColor: palette.bg }]}>
      <View style={[styles.chipDot, { backgroundColor: palette.text }]} />
      <Text style={[styles.chipText, { color: palette.text }]}>{label}</Text>
    </View>
  );
}

export function ProgressBar({ step = 1, steps = 4 }) {
  const width = `${Math.max(6, Math.min(100, (step / steps) * 100))}%`;
  return (
    <View style={styles.track}>
      <View style={[styles.trackFill, { width }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: colors.orange,
    paddingBottom: 14,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerSide: { width: 36, alignItems: 'flex-start' },
  headerRight: { minWidth: 36, alignItems: 'flex-end', justifyContent: 'center' },
  headerTitle: { flex: 1, textAlign: 'center', color: '#fff', fontSize: 20, fontWeight: '800' },
  fieldLabel: { color: '#334155', fontSize: 13.5, fontWeight: '700', marginBottom: 8, marginTop: 12 },
  field: {
    minHeight: 52,
    borderRadius: 14,
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: '#EEF2F6',
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  input: { flex: 1, color: colors.navy, fontSize: 15, paddingVertical: 12 },
  select: {
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#E6EBF2',
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  selectText: { flex: 1, color: colors.navy, fontWeight: '600', fontSize: 13 },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.35)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16, paddingBottom: 28 },
  sheetTitle: { fontSize: 16, fontWeight: '800', color: colors.navy, marginBottom: 8 },
  sheetRow: { paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  sheetRowText: { fontSize: 15, color: colors.navy, fontWeight: '600' },
  button: { height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  chip: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5 },
  chipDot: { width: 7, height: 7, borderRadius: 4 },
  chipText: { fontSize: 12, fontWeight: '700' },
  track: { height: 6, borderRadius: 6, backgroundColor: '#F3D5C8', overflow: 'hidden', marginTop: 10 },
  trackFill: { height: '100%', backgroundColor: colors.orange, borderRadius: 6 },
});
