import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { Bell, ChevronRight, HelpCircle, LogOut, Shield, UserRound } from 'lucide-react-native';

import { api } from '../../api';
import { useAuth } from '../../auth/AuthContext';
import { VendorLogoutButton } from '../../components/VendorLogoutButton';
import { OrangeHeader } from '../../components/ui';
import { colors } from '../../theme';

export function AlertsScreen() {
  const [rows, setRows] = useState([]);
  const load = useCallback(async () => {
    const { data } = await api.get('/api/mobile/alerts/');
    setRows(data.results || []);
  }, []);
  useFocusEffect(useCallback(() => { load().catch(() => {}); }, [load]));
  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <OrangeHeader title="Alerts" right={<VendorLogoutButton />} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120 }}>
        {rows.length === 0 ? <Text style={styles.empty}>You're all caught up. New request updates will show here.</Text> : null}
        {rows.map((row) => (
          <View key={row.id} style={styles.card}>
            <Bell color={row.color || colors.orange} size={18} />
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{row.title}</Text>
              <Text style={styles.body}>{row.body}</Text>
              <Text style={styles.time}>{row.at}{row.request_id ? `  •  ${row.request_id}` : ''}</Text>
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

export function ChatScreen() {
  const [rows, setRows] = useState([]);
  useFocusEffect(useCallback(() => {
    api.get('/api/mobile/alerts/').then(({ data }) => setRows(data.results || [])).catch(() => {});
  }, []));
  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <OrangeHeader title="Chat" right={<VendorLogoutButton />} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120 }}>
        <Text style={styles.lead}>Messages from the Vetri Buyback team about your requests.</Text>
        {rows.length === 0 ? <Text style={styles.empty}>No messages yet.</Text> : null}
        {rows.map((row) => (
          <View key={row.id} style={styles.bubble}>
            <Text style={styles.title}>{row.title}</Text>
            <Text style={styles.body}>{row.body}</Text>
            <Text style={styles.time}>{row.at}</Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

export function VendorProfileScreen() {
  const { session, logout } = useAuth();
  const user = session?.user || {};
  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <OrangeHeader title="Profile" right={<VendorLogoutButton />} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 130 }}>
        <View style={styles.card}>
          <View style={styles.avatar}><Text style={styles.avatarText}>{(user.name || 'V').slice(0, 1)}</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{user.name}</Text>
            <Text style={styles.body}>Vendor Partner</Text>
            <Text style={styles.kyc}>{user.kyc_status === 'approved' ? 'KYC Approved' : 'KYC Pending'}</Text>
          </View>
        </View>
        <Info label="Reference ID" value={user.reference_id || '—'} />
        <Info label="Email" value={user.email || '—'} />
        <Info label="Phone" value={user.phone || '—'} />
        <Info label="City" value={user.city || '—'} />
        <Menu icon={UserRound} label="Account" copy="Your seller profile in the shared Vetri Buyback records" />
        <Menu icon={Bell} label="Notifications" copy="Request and payout alerts" />
        <Menu icon={Shield} label="Security" copy="Password is managed from Forgot Password" />
        <Menu icon={HelpCircle} label="Help / Support" copy="support@lappify.com" />
        <Pressable style={styles.logout} onPress={logout}>
          <LogOut color={colors.orange} size={18} />
          <Text style={styles.logoutText}>Logout</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

function Info({ label, value }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.body}>{label}</Text>
      <Text style={styles.title}>{value}</Text>
    </View>
  );
}

function Menu({ icon: Icon, label, copy }) {
  return (
    <View style={styles.menu}>
      <Icon color={colors.orange} size={18} />
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>{label}</Text>
        <Text style={styles.body}>{copy}</Text>
      </View>
      <ChevronRight color="#CBD5E1" size={16} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.page },
  card: { backgroundColor: '#fff', borderRadius: 18, padding: 14, flexDirection: 'row', gap: 12, alignItems: 'center' },
  avatar: { width: 54, height: 54, borderRadius: 27, backgroundColor: '#FFF1EB', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.orange, fontWeight: '800', fontSize: 22 },
  title: { fontWeight: '800', color: colors.navy },
  body: { color: colors.muted, marginTop: 2 },
  kyc: { marginTop: 6, alignSelf: 'flex-start', color: colors.orange, backgroundColor: '#FFF1EB', overflow: 'hidden', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3, fontSize: 12, fontWeight: '800' },
  infoRow: { marginTop: 10, backgroundColor: '#fff', borderRadius: 14, padding: 14, flexDirection: 'row', justifyContent: 'space-between' },
  menu: { marginTop: 10, backgroundColor: '#fff', borderRadius: 14, padding: 14, flexDirection: 'row', gap: 10, alignItems: 'center' },
  logout: { marginTop: 16, backgroundColor: '#FFF1EB', borderRadius: 16, height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  logoutText: { color: colors.orange, fontWeight: '800' },
  empty: { color: colors.muted, textAlign: 'center', marginTop: 24 },
  lead: { color: colors.muted, marginBottom: 12 },
  bubble: { backgroundColor: '#fff', borderRadius: 16, padding: 14, marginBottom: 10 },
  time: { color: '#94A3B8', marginTop: 6, fontSize: 12 },
});
