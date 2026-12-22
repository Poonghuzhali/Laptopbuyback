import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Bell, Check, ChevronRight, Clock, FileText, HelpCircle, Laptop, LogOut, MapPin, Phone, Search, Shield, UserRound } from 'lucide-react-native';

import { api } from '../../api';
import { useAuth } from '../../auth/AuthContext';
import { VendorLogoutButton } from '../../components/VendorLogoutButton';
import { OrangeHeader, PrimaryButton } from '../../components/ui';
import { colors, errorText, firstName, greeting } from '../../theme';

export function EmployeeHomeScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { session, logout } = useAuth();
  const [payload, setPayload] = useState(null);

  const load = useCallback(async () => {
    const { data } = await api.get('/api/mobile/employee/home/');
    setPayload(data);
  }, []);
  useFocusEffect(useCallback(() => { load().catch(() => {}); }, [load]));

  const stats = payload?.stats || { assigned: 0, pending: 0, completed: 0, price_revision: 0 };
  const work = (payload?.results || []).slice(0, 4);

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <View style={[styles.top, { paddingTop: insets.top + 10 }]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.brand}>Vetri Buyback</Text>
          <Text style={styles.brandSub}>LAPTOP BUYBACK PLATFORM</Text>
        </View>
        <View style={styles.bell}>
          <Bell color={colors.orange} size={18} />
        </View>
        <Pressable onPress={logout} accessibilityLabel="Logout" hitSlop={8} style={styles.bell}>
          <LogOut color={colors.orange} size={16} />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120 }}>
        <Text style={styles.hello}>{greeting()}</Text>
        <Text style={styles.name}>{session?.user?.name || 'there'}</Text>
        <Text style={styles.muted}>Here's your verification workload</Text>
        <Text style={styles.section}>Work Overview</Text>
        <View style={styles.grid}>
          <Stat label="Assigned Requests" value={stats.assigned} onPress={() => navigation.getParent()?.navigate('Requests')} />
          <Stat label="Pending Verification" value={stats.pending} highlight />
          <Stat label="Verification Completed" value={stats.completed} onPress={() => navigation.getParent()?.navigate('History')} />
          <Stat label="Price Revision Requests" value={stats.price_revision} />
        </View>
        <Text style={styles.section}>Assigned Work</Text>
        {work.length === 0 ? <Text style={styles.muted}>No laptops are assigned to you yet. Assignments from the admin portal appear here.</Text> : null}
        {work.map((item) => (
          <View key={item.id} style={styles.card}>
            <View style={styles.row}>
              <Laptop color={colors.navy} size={20} />
              <View style={{ flex: 1 }}>
                <Text style={styles.meta}>{item.request_id}</Text>
                <Text style={styles.itemTitle}>{item.model}</Text>
                <Text style={styles.muted}>{item.seller_name}</Text>
              </View>
              <Text style={styles.tag}>{item.chip?.label}</Text>
            </View>
            <Pressable style={styles.start} onPress={() => navigation.getParent()?.navigate('Verification', { id: item.id })}>
              <Text style={styles.startLabel}>Start Verification  ›</Text>
            </Pressable>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

function Stat({ label, value, highlight, onPress }) {
  return (
    <Pressable style={[styles.stat, highlight && styles.statHot]} onPress={onPress}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={[styles.statValue, highlight && { color: colors.orange }]}>{value}</Text>
    </Pressable>
  );
}

export function EmployeeRequestsScreen({ navigation }) {
  const [tab, setTab] = useState('assigned');
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState([]);
  const load = useCallback(async () => {
    const { data } = await api.get('/api/mobile/employee/home/');
    setRows(data.results || []);
  }, []);
  useFocusEffect(useCallback(() => { load().catch(() => {}); }, [load]));
  const filtered = rows.filter((row) => {
    const text = `${row.request_id} ${row.model} ${row.seller_name}`.toLowerCase();
    if (query && !text.includes(query.toLowerCase())) return false;
    if (tab === 'assigned') return row.workflow_status !== 'completed' && row.status !== 'completed';
    if (tab === 'review') return ['price_revision', 'under_admin_review', 'final_price_pending', 'acceptance'].includes(row.workflow_status);
    return true;
  });
  const counts = {
    assigned: rows.filter((row) => row.workflow_status !== 'completed').length,
    review: rows.filter((row) => ['price_revision', 'under_admin_review', 'final_price_pending', 'acceptance'].includes(row.workflow_status)).length,
  };
  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <OrangeHeader title="Requests" right={<VendorLogoutButton />} />
      <View style={styles.tabs}>
        {[
          ['assigned', `Assigned (${counts.assigned})`],
          ['review', `In Review (${counts.review})`],
          ['all', 'All'],
        ].map(([key, label]) => (
          <Pressable key={key} style={[styles.tab, tab === key && styles.tabOn]} onPress={() => setTab(key)}>
            <Text style={[styles.tabText, tab === key && styles.tabTextOn]}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.search}>
        <Search size={16} color="#94A3B8" />
        <TextInput value={query} onChangeText={setQuery} placeholder="Search by ID, model, or customer..." placeholderTextColor="#94A3B8" style={{ flex: 1, color: colors.navy }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120 }}>
        {filtered.length === 0 ? <Text style={styles.muted}>No matching assignments.</Text> : null}
        {filtered.map((item) => (
          <View key={item.id} style={styles.card}>
            <Text style={styles.itemTitle}>{item.model}</Text>
            <Text style={styles.meta}>{item.request_id} • {item.chip?.label}</Text>
            <Text style={styles.muted}><UserRound size={12} color={colors.muted} />  {item.seller_name}</Text>
            {item.seller_address ? <Text style={styles.muted}><MapPin size={12} color={colors.muted} />  {item.seller_address}</Text> : null}
            {item.scheduled_label ? <Text style={styles.muted}><Clock size={12} color={colors.muted} />  {item.scheduled_label}</Text> : null}
            <View style={styles.actions}>
              {item.seller_phone ? <Text style={styles.call}><Phone size={14} color={colors.navy} />  {item.seller_phone}</Text> : <View />}
              <Pressable onPress={() => navigation.getParent()?.navigate('Verification', { id: item.id })}>
                <Text style={styles.startText}>Start Verification ›</Text>
              </Pressable>
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

export function VerificationScreen({ route, navigation }) {
  const passedId = route.params?.id;
  const [rows, setRows] = useState([]);
  const [selected, setSelected] = useState(passedId || null);
  const [status, setStatus] = useState('verified');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    const { data } = await api.get('/api/mobile/employee/home/');
    const list = data.results || [];
    setRows(list);
    setSelected((current) => current || passedId || list[0]?.id || null);
  }, [passedId]);
  useFocusEffect(useCallback(() => { load().catch(() => {}); }, [load]));
  const item = rows.find((row) => row.id === selected) || rows[0];

  const submit = async () => {
    if (!item) return;
    setLoading(true);
    setError('');
    try {
      await api.post(`/api/mobile/employee/verify/${item.id}/`, { status, message });
      navigation.getParent()?.navigate('History');
    } catch (err) {
      setError(errorText(err, 'Could not submit the verification.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <OrangeHeader title="Verification" onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined} right={<VendorLogoutButton />} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 130 }}>
        <Text style={styles.muted}>Update the verification details and submit any issues if found.</Text>
        {!item ? <Text style={styles.muted}>Nothing is waiting for verification.</Text> : (
          <>
            <View style={styles.card}>
              <Text style={styles.tag}>{item.chip?.label}</Text>
              <Text style={styles.itemTitle}>{item.request_id}</Text>
              <Text style={styles.muted}>{item.model}</Text>
              <Text style={styles.muted}>{item.seller_name}</Text>
              <View style={styles.specRow}>
                {[['Brand', item.brand], ['Model', item.model], ['Condition', item.grade || 'Good']].map(([label, value]) => (
                  <View key={label} style={{ flex: 1 }}>
                    <Text style={styles.meta}>{label}</Text>
                    <Text style={styles.itemTitle}>{value || '—'}</Text>
                  </View>
                ))}
              </View>
            </View>
            {rows.length > 1 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
                {rows.map((row) => (
                  <Pressable key={row.id} style={[styles.pick, selected === row.id && styles.pickOn]} onPress={() => setSelected(row.id)}>
                    <Text style={[styles.tabText, selected === row.id && styles.tabTextOn]}>{row.request_id}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            ) : null}
            <Text style={styles.section}>Update Verification</Text>
            <Text style={styles.itemTitle}>Verification Status</Text>
            <View style={styles.statusRow}>
              {[
                ['verified', 'Verified'],
                ['needs_revision', 'Needs Revision'],
                ['issue_found', 'Issue Found'],
              ].map(([key, label]) => (
                <Pressable key={key} style={[styles.statusBtn, status === key && styles.statusOn]} onPress={() => setStatus(key)}>
                  <Text style={[styles.statusText, status === key && { color: '#fff' }]}>{label}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.itemTitle}>Issue Message (if any)</Text>
            <TextInput
              value={message}
              onChangeText={(value) => setMessage(value.slice(0, 500))}
              placeholder="Type the issue details here..."
              placeholderTextColor="#94A3B8"
              multiline
              style={styles.area}
            />
            <Text style={styles.counter}>{message.length}/500</Text>
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <PrimaryButton label="Submit Update" onPress={submit} loading={loading} />
          </>
        )}
      </ScrollView>
    </View>
  );
}

export function HistoryScreen() {
  const [tab, setTab] = useState('completed');
  const [rows, setRows] = useState([]);
  useFocusEffect(useCallback(() => {
    api.get('/api/mobile/employee/home/').then(({ data }) => setRows(data.results || [])).catch(() => {});
  }, []));
  const visible = rows.filter((row) => (tab === 'completed' ? row.workflow_status === 'verification_completed' || row.workflow_status === 'completed' || row.status === 'completed' : true));
  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <OrangeHeader title="History" right={<VendorLogoutButton />} />
      <View style={styles.tabs}>
        {[['completed', 'Completed'], ['all', 'All']].map(([key, label]) => (
          <Pressable key={key} style={[styles.tab, tab === key && styles.tabOn]} onPress={() => setTab(key)}>
            <Text style={[styles.tabText, tab === key && styles.tabTextOn]}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120 }}>
        {visible.length === 0 ? <Text style={styles.muted}>Completed verifications will be listed here.</Text> : null}
        {visible.map((item) => (
          <View key={item.id} style={styles.history}>
            <Laptop color={colors.navy} size={18} />
            <View style={{ flex: 1 }}>
              <Text style={styles.itemTitle}>{item.model}</Text>
              <Text style={styles.meta}>{item.request_id} • {item.date_label}</Text>
            </View>
            <Text style={styles.done}><Check size={12} color={colors.green} /> {item.chip?.label || 'Done'}</Text>
            <ChevronRight color="#CBD5E1" size={16} />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

export function EmployeeProfileScreen() {
  const { session, logout } = useAuth();
  const user = session?.user || {};
  const joined = user.joined_on ? new Date(user.joined_on).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <OrangeHeader title="Profile" right={<VendorLogoutButton />} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 130 }}>
        <View style={styles.card}>
          <View style={styles.avatar}><Text style={styles.avatarText}>{firstName(user.name).slice(0, 1)}</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{user.name}</Text>
            <Text style={styles.muted}>{user.job_role || 'Field Verification Executive'}</Text>
            <Text style={styles.live}>● Active Employee</Text>
          </View>
        </View>
        <Info label="Employee ID" value={user.employee_code || '—'} />
        <Info label="Department" value="Field Operations" />
        <Info label="Joined On" value={joined} />
        <Menu icon={UserRound} label="Account" copy="Update your personal details" />
        <Menu icon={Bell} label="Notifications" copy="Manage your alerts and preferences" />
        <Menu icon={Shield} label="Security" copy="Password and security settings" />
        <Menu icon={HelpCircle} label="Help / Support" copy="Get assistance and support" />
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
    <View style={styles.info}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={styles.itemTitle}>{value}</Text>
    </View>
  );
}

function Menu({ icon: Icon, label, copy }) {
  return (
    <View style={styles.menu}>
      <Icon color={colors.orange} size={18} />
      <View style={{ flex: 1 }}>
        <Text style={styles.itemTitle}>{label}</Text>
        <Text style={styles.muted}>{copy}</Text>
      </View>
      <ChevronRight color="#CBD5E1" size={16} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.page },
  top: { backgroundColor: colors.orange, paddingHorizontal: 16, paddingBottom: 16, flexDirection: 'row', alignItems: 'center', gap: 10 },
  bell: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  brand: { color: '#fff', fontSize: 18, fontWeight: '800' },
  brandSub: { color: 'rgba(255,255,255,0.8)', fontSize: 10, letterSpacing: 1 },
  hello: { color: colors.muted },
  name: { fontSize: 26, fontWeight: '800', color: colors.navy },
  muted: { color: colors.muted, marginTop: 2 },
  section: { marginTop: 16, marginBottom: 8, fontSize: 18, fontWeight: '800', color: colors.navy },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  stat: { width: '48%', backgroundColor: '#fff', borderRadius: 16, padding: 14 },
  statHot: { backgroundColor: '#FFF1EB' },
  statValue: { fontSize: 28, fontWeight: '800', color: colors.navy, marginTop: 6 },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 14, marginBottom: 10 },
  row: { flexDirection: 'row', gap: 10 },
  meta: { color: '#94A3B8', fontSize: 12 },
  itemTitle: { fontWeight: '800', color: colors.navy },
  tag: { color: colors.orange, fontWeight: '800', fontSize: 12 },
  start: { marginTop: 10, alignSelf: 'flex-end', backgroundColor: colors.orange, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8 },
  startLabel: { color: '#fff', fontWeight: '800' },
  startText: { color: colors.orange, fontWeight: '800' },
  tabs: { flexDirection: 'row', margin: 16, marginBottom: 0, backgroundColor: '#fff', borderRadius: 24, padding: 4 },
  tab: { flex: 1, height: 38, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: colors.orange },
  tabText: { fontWeight: '700', color: colors.slate, fontSize: 12 },
  tabTextOn: { color: '#fff' },
  search: { margin: 16, marginBottom: 0, backgroundColor: '#fff', borderRadius: 14, paddingHorizontal: 12, height: 46, flexDirection: 'row', alignItems: 'center', gap: 8 },
  actions: { marginTop: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  call: { color: colors.navy, fontWeight: '700' },
  specRow: { flexDirection: 'row', marginTop: 10 },
  statusRow: { flexDirection: 'row', gap: 8, marginVertical: 10 },
  statusBtn: { flex: 1, borderRadius: 14, borderWidth: 1, borderColor: '#E2E8F0', paddingVertical: 10, alignItems: 'center', backgroundColor: '#fff' },
  statusOn: { backgroundColor: colors.orange, borderColor: colors.orange },
  statusText: { fontWeight: '800', color: colors.navy, fontSize: 11 },
  area: { minHeight: 110, backgroundColor: '#fff', borderRadius: 14, padding: 12, textAlignVertical: 'top', color: colors.navy, marginTop: 8 },
  counter: { alignSelf: 'flex-end', color: '#94A3B8', marginBottom: 10 },
  error: { color: colors.danger, marginBottom: 8 },
  pick: { borderRadius: 14, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: '#fff', marginRight: 8 },
  pickOn: { backgroundColor: colors.orange },
  history: { backgroundColor: '#fff', borderRadius: 16, padding: 12, marginBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 8 },
  done: { color: colors.green, fontWeight: '800', fontSize: 12 },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#FFF1EB', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.orange, fontSize: 22, fontWeight: '800' },
  live: { color: colors.orange, fontWeight: '800', marginTop: 4 },
  info: { marginTop: 10, backgroundColor: '#fff', borderRadius: 14, padding: 14, flexDirection: 'row', justifyContent: 'space-between' },
  menu: { marginTop: 10, backgroundColor: '#fff', borderRadius: 14, padding: 14, flexDirection: 'row', gap: 10, alignItems: 'center' },
  logout: { marginTop: 16, height: 52, borderRadius: 16, backgroundColor: '#FFF1EB', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  logoutText: { color: colors.orange, fontWeight: '800' },
});
