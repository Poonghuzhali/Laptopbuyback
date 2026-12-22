import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { Check, Laptop, Lock } from 'lucide-react-native';

import { api } from '../../api';
import { VendorLogoutButton } from '../../components/VendorLogoutButton';
import { OrangeHeader, PrimaryButton } from '../../components/ui';
import { colors, errorText, inr } from '../../theme';

function useRequest(id) {
  const [item, setItem] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try {
      const { data } = await api.get(`/api/mobile/buybacks/${id}/`);
      setItem(data);
    } catch (err) {
      setError(errorText(err, 'Could not load this request.'));
    }
  }, [id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  return { item, error, reload: load, setError };
}

export function FinalPriceScreen({ navigation, route }) {
  const { item, error, setError } = useRequest(route.params.id);
  const [loading, setLoading] = useState(false);
  const ready = item && (item.final_price || item.workflow_status === 'final_price_pending' || item.workflow_status === 'price_revision' || item.workflow_status === 'acceptance');
  const finalAmount = item?.final_price || item?.amount;
  const estimated = item?.quoted_price || item?.offer_low;
  const adjustment = item?.final_price ? item.final_price - (item.quoted_price || 0) : 0;

  const respond = async (decision) => {
    setLoading(true);
    setError('');
    try {
      await api.post(`/api/mobile/buybacks/${item.id}/respond/`, { decision });
      navigation.replace(decision === 'accept' ? 'PaymentProcess' : 'RequestDetail', { id: item.id });
    } catch (err) {
      setError(errorText(err, 'Could not save your response.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <OrangeHeader title="Final Price" onBack={() => navigation.goBack()} right={<VendorLogoutButton />} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120 }}>
        <View style={styles.hero}><Laptop size={64} color="#93C5FD" /></View>
        <Text style={styles.centerLabel}>Final Purchase Price</Text>
        <Text style={styles.heroPrice}>{item ? inr(finalAmount) : '—'}</Text>
        <Text style={styles.centerMuted}>Your estimated value was {inr(estimated)}</Text>
        <View style={styles.card}>
          <Text style={styles.section}>Price Details</Text>
          <Row label="Estimated Value" value={inr(estimated)} />
          <Row label="Final Offer" value={inr(finalAmount)} />
          <Row label="Adjustment" value={`${adjustment > 0 ? '+' : ''}${inr(adjustment)}`} danger={adjustment < 0} />
          <View style={styles.info}><Text style={styles.infoText}>This amount is based on the verification report and Admin's assessment.</Text></View>
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <PrimaryButton label="Accept Price" onPress={() => respond('accept')} loading={loading} disabled={!ready || item?.seller_response === 'accepted'} />
        <View style={{ height: 10 }} />
        <View style={{ height: 10 }} />
        <PrimaryButton label="Reject Price" onPress={() => respond('reject')} color={colors.orange} outline disabled={!ready || item?.seller_response} />
        <View style={styles.next}>
          <Text style={styles.section}>Next Step</Text>
          <Text style={styles.infoText}>After you accept the price, payment will be processed and you will be notified once completed.</Text>
        </View>
      </ScrollView>
    </View>
  );
}

export function PaymentProcessScreen({ navigation, route }) {
  const { item } = useRequest(route.params.id);
  const amount = item?.final_price || item?.amount;
  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <OrangeHeader title="Payment Process" onBack={() => navigation.goBack()} right={<VendorLogoutButton />} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120 }}>
        <View style={styles.card}>
          <View style={styles.check}><Check color="#fff" size={28} /></View>
          <Text style={styles.heroTitle}>Offer Accepted!</Text>
          <Text style={styles.centerMuted}>You locked in {inr(amount)} for your {item?.model}.</Text>
          <Text style={styles.lock}><Lock size={12} color={colors.green} />  Locked 24h • Zero Deductions Guarantee</Text>
        </View>
        <View style={styles.card}>
          <Text style={styles.section}>{item?.request_id}</Text>
          <Text style={styles.model}>{item?.model}</Text>
          <Text style={styles.heroPrice}>{inr(amount)}</Text>
          <Row label="Initial Online Estimate" value={inr(item?.quoted_price)} />
          <Row label="Physical Verification Adjustment" value={inr((item?.final_price || item?.quoted_price || 0) - (item?.quoted_price || 0))} />
          <Row label="Final Agreed Settlement" value={inr(amount)} />
        </View>
        <PrimaryButton label="View Payment Details" onPress={() => navigation.navigate('PaymentDetails', { id: route.params.id })} />
      </ScrollView>
    </View>
  );
}

export function PaymentDetailsScreen({ navigation, route }) {
  const { item } = useRequest(route.params.id);
  const payment = item?.payment;
  const paid = payment?.status === 'paid';
  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <OrangeHeader title="Payment Details" onBack={() => navigation.goBack()} right={<VendorLogoutButton />} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120 }}>
        <View style={[styles.banner, !paid && { backgroundColor: '#FFF7ED' }]}>
          <Check color={paid ? colors.green : colors.orange} size={18} />
          <View>
            <Text style={styles.section}>{paid ? 'Payment Completed' : 'Payment Processing'}</Text>
            <Text style={styles.infoText}>{paid ? 'Your payment has been transferred to your account.' : 'The payout is queued after your acceptance.'}</Text>
          </View>
        </View>
        <View style={styles.card}>
          <Row label="Final Amount" value={inr(payment?.amount || item?.final_price || item?.amount)} />
          <Row label="Transaction ID" value={payment?.code || 'Pending'} />
          <Row label="Payment Date" value={payment?.paid_at || '—'} />
          <Row label="Payment Method" value={payment?.method || 'UPI'} />
        </View>
        <Text style={styles.heroTitle}>{paid ? 'Deal Completed!' : 'Payout in progress'}</Text>
        <Text style={styles.centerMuted}>Thank you for choosing Vetri Buyback!</Text>
      </ScrollView>
    </View>
  );
}

function Row({ label, value, danger }) {
  return (
    <View style={styles.row}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={[styles.value, danger && { color: colors.danger }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.page },
  hero: { alignItems: 'center', marginTop: 8 },
  centerLabel: { textAlign: 'center', color: colors.muted, marginTop: 8 },
  heroPrice: { textAlign: 'center', fontSize: 32, fontWeight: '800', color: colors.navy, marginTop: 4 },
  centerMuted: { textAlign: 'center', color: colors.muted, marginTop: 4 },
  card: { backgroundColor: '#fff', borderRadius: 18, padding: 14, marginTop: 14 },
  section: { fontWeight: '800', color: colors.navy, fontSize: 16 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8 },
  muted: { color: colors.muted },
  value: { fontWeight: '800', color: colors.navy },
  info: { backgroundColor: '#F8FAFC', borderRadius: 12, padding: 10, marginTop: 8 },
  infoText: { color: colors.muted, lineHeight: 18 },
  error: { color: colors.danger, textAlign: 'center', marginVertical: 8 },
  rejectHint: { textAlign: 'center', color: colors.orange, fontWeight: '800', marginTop: -46, marginBottom: 18 },
  next: { backgroundColor: '#fff', borderRadius: 16, padding: 14, marginTop: 8 },
  check: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.green, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  heroTitle: { textAlign: 'center', fontSize: 24, fontWeight: '800', color: colors.navy, marginTop: 10 },
  lock: { textAlign: 'center', color: colors.green, fontWeight: '700', marginTop: 8 },
  model: { fontWeight: '800', color: colors.navy, marginTop: 4 },
  banner: { backgroundColor: '#ECFDF3', borderRadius: 16, padding: 14, flexDirection: 'row', gap: 8, alignItems: 'center' },
});
