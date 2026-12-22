import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';

import { api } from '../../api';
import { VendorLogoutButton } from '../../components/VendorLogoutButton';
import { OrangeHeader } from '../../components/ui';
import { colors, inr } from '../../theme';
import { RequestCard } from './RequestCard';

const TABS = [
  ['all', 'All'],
  ['active', 'Active'],
  ['completed', 'Completed'],
];

export default function RequestsScreen({ navigation, route }) {
  const initial = route.params?.tab || 'all';
  const [tab, setTab] = useState(initial);
  const [rows, setRows] = useState([]);
  const [totalPaid, setTotalPaid] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async (nextTab = tab) => {
    const { data } = await api.get('/api/mobile/buybacks/', { params: { tab: nextTab } });
    setRows(data.results || []);
    setTotalPaid(data.total_paid || 0);
    setError('');
  }, [tab]);

  useFocusEffect(useCallback(() => {
    const next = route.params?.tab || tab;
    if (route.params?.tab && route.params.tab !== tab) setTab(route.params.tab);
    load(next).catch(() => setError('Could not load requests.'));
  }, [route.params?.tab, tab, load]));

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <OrangeHeader title="My Requests" right={<VendorLogoutButton />} />
      <View style={styles.tabs}>
        {TABS.map(([key, label]) => (
          <Pressable key={key} style={[styles.tab, tab === key && styles.tabOn]} onPress={() => { setTab(key); load(key).catch(() => setError('Could not load requests.')); }}>
            <Text style={[styles.tabText, tab === key && styles.tabTextOn]}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 120 }}
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.orange} onRefresh={async () => { setRefreshing(true); await load().catch(() => {}); setRefreshing(false); }} />}
      >
        {tab === 'completed' ? (
          <View style={styles.summary}>
            <Text style={styles.summaryText}>Showing {rows.length} completed requests</Text>
            <Text style={styles.paid}>Total Paid: {inr(totalPaid)}</Text>
          </View>
        ) : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {rows.length === 0 && !error ? <Text style={styles.empty}>No requests in this tab yet. Sell a laptop to create one.</Text> : null}
        {rows.map((item) => (
          <RequestCard key={item.id} item={item} onPress={() => navigation.navigate('RequestDetail', { id: item.id })} />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.page },
  tabs: { flexDirection: 'row', backgroundColor: '#fff', margin: 16, marginBottom: 0, borderRadius: 24, padding: 4 },
  tab: { flex: 1, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: colors.orange },
  tabText: { fontWeight: '700', color: colors.slate },
  tabTextOn: { color: '#fff' },
  summary: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  summaryText: { color: colors.muted },
  paid: { color: colors.green, fontWeight: '800' },
  empty: { color: colors.muted, textAlign: 'center', marginTop: 30 },
  error: { color: colors.danger, marginBottom: 8 },
});
