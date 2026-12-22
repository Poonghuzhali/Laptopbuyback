import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Eye, EyeOff, Lock, Mail, Store, UserRound } from 'lucide-react-native';

import { useAuth } from '../auth/AuthContext';
import { Logo, PrimaryButton, TextField } from '../components/ui';
import { colors, errorText } from '../theme';

export default function LoginScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const { login } = useAuth();
  const [role, setRole] = useState(route.params?.role === 'employee' ? 'employee' : 'vendor');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const vendor = role === 'vendor';

  const submit = async () => {
    setError('');
    if (!identifier.trim() || !password) {
      setError(vendor ? 'Enter your mobile number or email and password.' : 'Enter your username and password.');
      return;
    }
    setLoading(true);
    try {
      await login(role, identifier.trim(), password);
    } catch (err) {
      setError(errorText(err, 'Sign in failed.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }} keyboardShouldPersistTaps="handled" bounces={false}>
          <View style={[styles.hero, { paddingTop: insets.top + 12 }]}>
            <Logo width={230} />
            <Text style={styles.welcome}>Welcome Back</Text>
            <Text style={styles.heroSub}>Sign in to manage stock, orders & field diagnostics</Text>
            <View style={styles.switcher}>
              <Pressable style={[styles.tab, vendor && styles.tabOn]} onPress={() => { setRole('vendor'); setError(''); }}>
                <Store size={16} color={vendor ? '#fff' : '#64748B'} />
                <Text style={[styles.tabText, vendor && styles.tabTextOn]}>Vendor Partner</Text>
              </Pressable>
              <Pressable style={[styles.tab, !vendor && styles.tabOn]} onPress={() => { setRole('employee'); setError(''); }}>
                <UserRound size={16} color={!vendor ? '#fff' : '#64748B'} />
                <Text style={[styles.tabText, !vendor && styles.tabTextOn]}>Field Employee</Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.cardWrap}>
            <View style={styles.card}>
            <BlurView pointerEvents="none" intensity={24} tint="light" style={StyleSheet.absoluteFill} />
            <View style={styles.cardBody}>
              <Text style={styles.cardTitle}>Welcome Back</Text>
              <Text style={styles.cardSub}>Login to continue your journey</Text>
              <Text style={styles.label}>{vendor ? 'Mobile Number / Email' : 'User Name'}</Text>
              <TextField
                icon={<Mail size={18} color="#6D78F6" />}
                value={identifier}
                onChangeText={setIdentifier}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType={vendor ? 'email-address' : 'default'}
                placeholder="Enter your details"
              />
              <Text style={styles.label}>Password</Text>
              <TextField
                icon={<Lock size={18} color="#6D78F6" />}
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                placeholder="Enter Password"
                right={(
                  <Pressable onPress={() => setShowPassword((value) => !value)} hitSlop={8}>
                    {showPassword ? <EyeOff size={18} color="#94A3B8" /> : <Eye size={18} color="#94A3B8" />}
                  </Pressable>
                )}
              />
              <Pressable style={styles.forgotWrap} onPress={() => navigation.navigate('Forgot', { role, identifier })}>
                <Text style={styles.forgot}>Forgot Password?</Text>
              </Pressable>
              {error ? <Text style={styles.error}>{error}</Text> : null}
              <PrimaryButton label="Login" onPress={submit} loading={loading} color={colors.indigo} />
              {vendor ? (
                  <Text style={styles.footer}>
                    Don't have an account?{' '}
                    <Text style={styles.link} onPress={() => navigation.navigate('Register')}>Create Account</Text>
                  </Text>
              ) : <View style={{ height: 8 }} />}
            </View>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.orange },
  hero: { alignItems: 'center', paddingHorizontal: 24 },
  welcome: { marginTop: 8, color: '#fff', fontSize: 32, fontWeight: '800' },
  heroSub: { marginTop: 6, color: 'rgba(255,255,255,0.92)', textAlign: 'center', fontSize: 14, lineHeight: 20 },
  switcher: {
    marginTop: 22,
    alignSelf: 'stretch',
    backgroundColor: '#fff',
    borderRadius: 30,
    padding: 5,
    flexDirection: 'row',
    gap: 4,
  },
  tab: { flex: 1, height: 46, borderRadius: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  tabOn: { backgroundColor: colors.orange },
  tabText: { color: '#64748B', fontWeight: '700', fontSize: 13.5 },
  tabTextOn: { color: '#fff' },
  cardWrap: { marginTop: 18, marginHorizontal: 16 },
  card: {
    borderRadius: 28,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.94)',
  },
  cardBody: { paddingHorizontal: 20, paddingTop: 26, paddingBottom: 22 },
  cardTitle: { textAlign: 'center', fontSize: 28, fontWeight: '800', color: '#1F2937' },
  cardSub: { textAlign: 'center', marginTop: 6, marginBottom: 8, color: '#94A3B8', fontSize: 14 },
  label: { color: '#334155', fontSize: 13.5, fontWeight: '700', marginBottom: 8, marginTop: 14 },
  forgotWrap: { alignSelf: 'flex-end', marginTop: 10, marginBottom: 14 },
  forgot: { color: colors.orange, fontWeight: '700', fontSize: 13 },
  error: { color: colors.danger, fontSize: 13, marginBottom: 10, textAlign: 'center' },
  footer: { textAlign: 'center', marginTop: 16, color: '#475569', fontSize: 14 },
  link: { color: colors.indigo, fontWeight: '800' },
});
