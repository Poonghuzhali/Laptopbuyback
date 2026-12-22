import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Bell, FileText, Laptop, LogOut, MessageCircle, Search, ShieldCheck, Wallet } from 'lucide-react-native';

import { api } from '../../api';
import { useAuth } from '../../auth/AuthContext';
import { colors, firstName, greeting, inr } from '../../theme';

const BANNERS = [0, 1, 2];

export default function HomeScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { session, logout } = useAuth();
  const [rows, setRows] = useState([]);
  const [alerts, setAlerts] = useState(0);
  const [banner, setBanner] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const [requests, notes] = await Promise.all([
      api.get('/api/mobile/buybacks/', { params: { tab: 'all' } }),
      api.get('/api/mobile/alerts/'),
    ]);
    setRows(requests.data.results || []);
    setAlerts(notes.data.count || 0);
  }, []);

  useFocusEffect(useCallback(() => {
    load().catch(() => {});
    const timer = setInterval(() => setBanner((value) => (value + 1) % BANNERS.length), 3500);
    return () => clearInterval(timer);
  }, [load]));

  const active = rows.find((row) => row.status !== 'completed' && row.workflow_status !== 'completed');
  const goSell = () => navigation.getParent()?.navigate('Sell');

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <View style={[styles.top, { paddingTop: insets.top + 8 }]}>
        <View style={styles.avatar}><Text style={styles.avatarText}>{firstName(session?.user?.name).slice(0, 1)}</Text></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.hello}>{greeting()}</Text>
          <Text style={styles.name}>{session?.user?.name}</Text>
        </View>
        <Pressable style={styles.bell} onPress={() => navigation.getParent()?.navigate('Alerts')} accessibilityLabel="Notifications">
          <Bell color={colors.orange} size={20} />
          {alerts > 0 ? <View style={styles.badge}><Text style={styles.badgeText}>{Math.min(alerts, 9)}</Text></View> : null}
        </Pressable>
        <Pressable style={styles.logout} onPress={logout} accessibilityLabel="Logout">
          <LogOut color={colors.orange} size={18} />
        </Pressable>
      </View>
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 120 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load().catch(() => {}); setRefreshing(false); }} tintColor={colors.orange} />}
      >
        <View style={styles.banner}>
          <View style={{ flex: 1 }}>
            <Text style={styles.bannerTitle}>Sell your laptop{'\n'}<Text style={{ color: colors.orange }}>with confidence</Text></Text>
            <Text style={styles.bannerCopy}>Get a transparent estimate and a secure buyback experience.</Text>
            <Pressable style={styles.sellBtn} onPress={goSell}>
              <Text style={styles.sellText}>Sell My Laptop  →</Text>
            </Pressable>
          </View>
          <View style={styles.bannerArt}>
            <Text style={styles.script}>Better{'\n'}Value{'\n'}for Your{'\n'}Device</Text>
            <Laptop color="#334155" size={54} />
          </View>
          <View style={styles.dots}>
            {BANNERS.map((item) => <View key={item} style={[styles.dot, item === banner && styles.dotOn]} />)}
          </View>
        </View>

        {active ? (
          <Pressable style={styles.active} onPress={() => navigation.navigate('RequestDetail', { id: active.id })}>
            <Text style={styles.activeLabel}>Active Request</Text>
            <View style={styles.activeRow}>
              <View style={styles.thumb}><Laptop size={18} color={colors.navy} /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.model}>{active.model}</Text>
                <Text style={styles.statusDot}>●  {active.chip?.label}</Text>
              </View>
              <Text style={styles.view}>View Request →</Text>
            </View>
            <View style={styles.track}><View style={[styles.fill, { width: `${(active.chip?.step || 1) / (active.chip?.steps || 4) * 100}%` }]} /></View>
            <Text style={styles.fraction}>{active.chip?.step || 1} / {active.chip?.steps || 4}</Text>
          </Pressable>
        ) : null}

        <Text style={styles.section}>Quick Actions</Text>
        <View style={styles.actions}>
          {[
            ['Evaluate\nLaptop', Search, goSell],
            ['My\nRequests', FileText, () => navigation.getParent()?.navigate('Requests')],
            ['Payments', Wallet, () => navigation.getParent()?.navigate('Requests', { screen: 'Main', params: { tab: 'completed' } })],
            ['Chat', MessageCircle, () => navigation.navigate('Chat')],
          ].map(([label, Icon, onPress]) => (
            <Pressable key={label} style={styles.action} onPress={onPress}>
              <Icon color={colors.orange} size={22} />
              <Text style={styles.actionText}>{label}</Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.how}>
          <Text style={styles.section}>How It Works</Text>
          <View style={styles.steps}>
            {[
              ['Evaluate', 'Get your device assessed', Search],
              ['Verify', 'Complete verification', ShieldCheck],
              ['Get Paid', 'Receive your payment', Wallet],
            ].map(([title, copy, Icon], index) => (
              <View key={title} style={styles.step}>
                <View style={styles.stepIcon}><Icon color={colors.orange} size={18} /></View>
                <Text style={styles.stepTitle}>{title}</Text>
                <Text style={styles.stepCopy}>{copy}</Text>
                {index < 2 ? <Text style={styles.arrow}>→</Text> : null}
              </View>
            ))}
          </View>
        </View>
        {active ? <Text style={styles.estimateHint}>Latest quote {inr(active.offer_low)} – {inr(active.offer_high)}</Text> : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.page },
  top: { backgroundColor: colors.orange, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 16, gap: 12 },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.orange, fontWeight: '800', fontSize: 18 },
  hello: { color: 'rgba(255,255,255,0.9)', fontSize: 13 },
  name: { color: '#fff', fontSize: 20, fontWeight: '800' },
  bell: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  logout: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -2, right: -2, backgroundColor: '#EF4444', borderRadius: 8, minWidth: 16, height: 16, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  banner: { backgroundColor: '#FFF8F3', borderRadius: 22, padding: 18, minHeight: 180, flexDirection: 'row', overflow: 'hidden' },
  bannerTitle: { fontSize: 22, lineHeight: 28, fontWeight: '800', color: colors.navy },
  bannerCopy: { marginTop: 8, color: colors.muted, fontSize: 13, lineHeight: 18 },
  sellBtn: { marginTop: 14, alignSelf: 'flex-start', backgroundColor: colors.orange, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 10 },
  sellText: { color: '#fff', fontWeight: '800' },
  bannerArt: { width: 90, alignItems: 'flex-end', justifyContent: 'space-between' },
  script: { color: '#E11D48', fontSize: 12, fontWeight: '700', textAlign: 'right', fontStyle: 'italic' },
  dots: { position: 'absolute', left: 18, bottom: 12, flexDirection: 'row', gap: 5 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#F6C7B4' },
  dotOn: { width: 16, backgroundColor: colors.orange },
  active: { marginTop: 14, backgroundColor: '#fff', borderRadius: 18, padding: 14 },
  activeLabel: { alignSelf: 'flex-start', backgroundColor: '#EFF6FF', color: colors.employee, fontWeight: '800', fontSize: 12, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, overflow: 'hidden' },
  activeRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  thumb: { width: 42, height: 42, borderRadius: 12, backgroundColor: '#F8FAFC', alignItems: 'center', justifyContent: 'center' },
  model: { fontWeight: '800', color: colors.navy },
  statusDot: { color: '#D97706', fontSize: 12, marginTop: 2, fontWeight: '700' },
  view: { color: colors.orange, fontWeight: '800', fontSize: 12 },
  track: { height: 6, backgroundColor: '#F8D7C8', borderRadius: 6, marginTop: 12, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: colors.orange },
  fraction: { alignSelf: 'flex-end', color: '#94A3B8', fontSize: 12, marginTop: 4, fontWeight: '700' },
  section: { marginTop: 18, marginBottom: 10, fontSize: 18, fontWeight: '800', color: colors.navy },
  actions: { flexDirection: 'row', justifyContent: 'space-between' },
  action: { width: '23%', backgroundColor: '#fff', borderRadius: 16, alignItems: 'center', paddingVertical: 14, gap: 6 },
  actionText: { textAlign: 'center', color: colors.navy, fontSize: 11, fontWeight: '700' },
  how: { backgroundColor: '#fff', borderRadius: 18, padding: 14, marginTop: 8 },
  steps: { flexDirection: 'row', justifyContent: 'space-between' },
  step: { width: '30%', alignItems: 'center' },
  stepIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#FFF1EB', alignItems: 'center', justifyContent: 'center' },
  stepTitle: { marginTop: 8, fontWeight: '800', color: colors.navy, fontSize: 13 },
  stepCopy: { textAlign: 'center', color: colors.muted, fontSize: 11, marginTop: 2 },
  arrow: { position: 'absolute', right: -12, top: 10, color: '#F6C7B4' },
  estimateHint: { marginTop: 10, color: colors.muted, textAlign: 'center' },
});
