import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { Check, MapPin, UserRound } from 'lucide-react-native';

import { api } from '../../api';
import { VendorLogoutButton } from '../../components/VendorLogoutButton';
import { OrangeHeader, PrimaryButton } from '../../components/ui';
import { colors, inr } from '../../theme';

export default function RequestDetailScreen({ navigation, route }) {
  const [item, setItem] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const { data } = await api.get(`/api/mobile/buybacks/${route.params.id}/`);
      setItem(data);
      setError('');
    } catch {
      setError('Could not open this request.');
    }
  }, [route.params?.id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const current = item?.progress?.find((row) => row.state === 'current');

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <OrangeHeader
        title="Request Details"
        onBack={() => navigation.goBack()}
        right={(
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {item?.kyc_status === 'verified' ? <Text style={styles.kyc}>KYC Verified</Text> : null}
            <VendorLogoutButton />
          </View>
        )}
      />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120 }}>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {item ? (
          <>
            <View style={styles.card}>
              <Text style={styles.model}>{item.model}</Text>
              <View style={styles.specGrid}>
                {[
                  ['Brand', item.brand],
                  ['Model', item.model],
                  ['Processor', item.processor || '—'],
                  ['RAM', item.ram || '—'],
                  ['Storage', item.storage || item.ram_storage || '—'],
                  ['Color', item.color || '—'],
                ].map(([label, value]) => (
                  <View key={label} style={styles.spec}>
                    <Text style={styles.specLabel}>{label}</Text>
                    <Text style={styles.specValue}>{value}</Text>
                  </View>
                ))}
              </View>
              <View style={styles.split}>
                <View>
                  <Text style={styles.specLabel}>Estimated Value</Text>
                  <Text style={styles.money}>{inr(item.amount)}</Text>
                </View>
                <View>
                  <Text style={styles.specLabel}>Submitted Date</Text>
                  <Text style={styles.specValue}>{item.submitted_label}</Text>
                </View>
              </View>
            </View>
            <View style={styles.card}>
              <Text style={styles.section}>Request Progress</Text>
              {item.progress.map((row) => (
                <View key={row.label} style={styles.progressRow}>
                  <View style={[styles.dot, row.state === 'done' && styles.dotDone, row.state === 'current' && styles.dotCurrent]}>
                    {row.state === 'done' ? <Check size={12} color="#fff" /> : null}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.progressLabel, row.state === 'current' && { color: colors.orange }]}>{row.label}</Text>
                    {row.at ? <Text style={styles.specLabel}>{row.at}</Text> : null}
                  </View>
                </View>
              ))}
            </View>
            {current ? (
              <View style={styles.notice}>
                <UserRound color={colors.orange} size={18} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.progressLabel}>{current.label}</Text>
                  <Text style={styles.specLabel}>{item.assigned_name ? `${item.assigned_name} is assigned to this request.` : 'We will update this step as the team reviews your laptop.'}</Text>
                </View>
              </View>
            ) : null}
            {item.seller_address ? (
              <View style={styles.notice}>
                <MapPin color={colors.orange} size={18} />
                <Text style={styles.specValue}>{item.seller_address}</Text>
              </View>
            ) : null}
            {item.final_price || item.workflow_status === 'final_price_pending' || item.workflow_status === 'price_revision' ? (
              <PrimaryButton label="View Final Price" onPress={() => navigation.navigate('FinalPrice', { id: item.id })} />
            ) : null}
            {item.seller_response === 'accepted' ? (
              <View style={{ height: 10 }} />
            ) : null}
            {item.seller_response === 'accepted' || item.payment ? (
              <PrimaryButton label="Payment Details" onPress={() => navigation.navigate(item.payment?.status === 'paid' ? 'PaymentDetails' : 'PaymentProcess', { id: item.id })} />
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.page },
  kyc: { color: colors.green, backgroundColor: '#ECFDF3', overflow: 'hidden', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 4, fontSize: 11, fontWeight: '800' },
  card: { backgroundColor: '#fff', borderRadius: 18, padding: 14, marginBottom: 12 },
  model: { fontSize: 18, fontWeight: '800', color: colors.navy, marginBottom: 8 },
  specGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  spec: { width: '50%', marginBottom: 8 },
  specLabel: { color: '#94A3B8', fontSize: 12 },
  specValue: { color: colors.navy, fontWeight: '700', marginTop: 2 },
  split: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: '#F1F5F9', paddingTop: 10, marginTop: 6 },
  money: { fontSize: 20, fontWeight: '800', color: colors.navy },
  section: { fontWeight: '800', fontSize: 16, color: colors.navy, marginBottom: 8 },
  progressRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  dot: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#E2E8F0', alignItems: 'center', justifyContent: 'center' },
  dotDone: { backgroundColor: colors.green },
  dotCurrent: { backgroundColor: colors.orange },
  progressLabel: { fontWeight: '800', color: colors.navy },
  notice: { backgroundColor: '#FFF1EB', borderRadius: 16, padding: 12, flexDirection: 'row', gap: 8, marginBottom: 12 },
  error: { color: colors.danger },
});
