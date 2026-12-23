import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Eye, EyeOff, Lock, Mail, Phone, UserRound } from 'lucide-react-native';

import { useAuth } from '../auth/AuthContext';
import { Logo, PrimaryButton, TextField } from '../components/ui';
import { colors, errorText } from '../theme';

const EMAIL_RE = /^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$/;
const PHONE_RE = /^[6-9]\d{9}$/;

const PASSWORD_RULES = [
  { id: 'len', label: 'At least 8 characters', test: (value) => value.length >= 8 },
  { id: 'upper', label: 'One uppercase letter', test: (value) => /[A-Z]/.test(value) },
  { id: 'lower', label: 'One lowercase letter', test: (value) => /[a-z]/.test(value) },
  { id: 'num', label: 'One number', test: (value) => /\d/.test(value) },
  { id: 'special', label: 'One special character (!@#$%^&*)', test: (value) => /[^A-Za-z0-9]/.test(value) },
];

function digitsOnly(value) {
  return String(value || '').replace(/\D/g, '');
}

export default function VendorRegisterScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { register } = useAuth();
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', confirm: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const set = (key) => (value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setError('');
  };

  const rules = useMemo(
    () => PASSWORD_RULES.map((rule) => ({ ...rule, ok: rule.test(form.password) })),
    [form.password],
  );

  const localError = () => {
    if (form.name.trim().length < 2) return 'Enter your full name.';
    if (!EMAIL_RE.test(form.email.trim())) return 'Enter a valid email address (example: name@gmail.com).';
    const mobile = digitsOnly(form.phone);
    const national = mobile.length === 12 && mobile.startsWith('91') ? mobile.slice(2) : mobile;
    if (!PHONE_RE.test(national)) return 'Enter a valid 10-digit Indian mobile number.';
    const failed = rules.find((rule) => !rule.ok);
    if (failed) return `Password: ${failed.label.toLowerCase()}.`;
    if (form.confirm !== form.password) return 'Passwords do not match.';
    return '';
  };

  const submit = async () => {
    const problem = localError();
    if (problem) {
      setError(problem);
      return;
    }
    setLoading(true);
    try {
      await register({
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        password: form.password,
        confirm_password: form.confirm,
      });
    } catch (err) {
      setError(errorText(err, 'Could not create the account.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 28 }} keyboardShouldPersistTaps="handled">
          <View style={[styles.hero, { paddingTop: insets.top + 18 }]}>
            <Logo width={210} />
          </View>
          <View style={styles.cardWrap}>
            <View style={styles.card}>
            <BlurView pointerEvents="none" intensity={24} tint="light" style={StyleSheet.absoluteFill} />
            <View style={styles.cardBody}>
              <Text style={styles.title}>Your Laptop Business{'\n'}Starts Here</Text>
              <Text style={styles.sub}>Create an account with a valid email and password</Text>
              <Text style={styles.label}>Full Name</Text>
              <TextField icon={<UserRound size={18} color="#6D78F6" />} value={form.name} onChangeText={set('name')} placeholder="Enter your full name" />
              <Text style={styles.label}>Email Address</Text>
              <TextField icon={<Mail size={18} color="#6D78F6" />} value={form.email} onChangeText={set('email')} autoCapitalize="none" keyboardType="email-address" placeholder="name@gmail.com" />
              <Text style={styles.label}>Phone Number</Text>
              <TextField icon={<Phone size={18} color="#6D78F6" />} value={form.phone} onChangeText={set('phone')} keyboardType="phone-pad" placeholder="10-digit mobile number" />
              <Text style={styles.label}>Password</Text>
              <TextField
                icon={<Lock size={18} color="#6D78F6" />}
                value={form.password}
                onChangeText={set('password')}
                secureTextEntry={!showPassword}
                placeholder="Create a strong password"
                right={(
                  <Pressable onPress={() => setShowPassword((value) => !value)} hitSlop={8}>
                    {showPassword ? <EyeOff size={18} color="#94A3B8" /> : <Eye size={18} color="#94A3B8" />}
                  </Pressable>
                )}
              />
              <View style={styles.rules}>
                {rules.map((rule) => (
                  <Text key={rule.id} style={[styles.rule, rule.ok && styles.ruleOk]}>
                    {rule.ok ? '✓' : '•'} {rule.label}
                  </Text>
                ))}
              </View>
              <Text style={styles.label}>Confirm Password</Text>
              <TextField
                icon={<Lock size={18} color="#6D78F6" />}
                value={form.confirm}
                onChangeText={set('confirm')}
                secureTextEntry={!showConfirm}
                placeholder="Re-enter password"
                right={(
                  <Pressable onPress={() => setShowConfirm((value) => !value)} hitSlop={8}>
                    {showConfirm ? <EyeOff size={18} color="#94A3B8" /> : <Eye size={18} color="#94A3B8" />}
                  </Pressable>
                )}
              />
              {error ? <Text style={styles.error}>{error}</Text> : null}
              <View style={{ height: 16 }} />
              <PrimaryButton label="Create Account" onPress={submit} loading={loading} color={colors.indigo} />
              <Text style={styles.footer}>
                Already have an account?{' '}
                <Text style={styles.link} onPress={() => navigation.navigate('Login', { role: 'vendor' })}>Login</Text>
              </Text>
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
  hero: { alignItems: 'center' },
  cardWrap: { marginTop: 12, marginHorizontal: 16 },
  card: {
    borderRadius: 28,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.94)',
  },
  cardBody: { paddingHorizontal: 20, paddingTop: 22, paddingBottom: 20 },
  title: { textAlign: 'center', fontSize: 26, lineHeight: 32, fontWeight: '800', color: '#1F2937' },
  sub: { textAlign: 'center', marginTop: 8, color: '#94A3B8', fontSize: 14 },
  label: { color: '#334155', fontSize: 13.5, fontWeight: '700', marginBottom: 8, marginTop: 12 },
  rules: { marginTop: 8, gap: 3 },
  rule: { color: '#94A3B8', fontSize: 12 },
  ruleOk: { color: '#15803D', fontWeight: '700' },
  error: { color: colors.danger, textAlign: 'center', marginTop: 12, fontSize: 13 },
  footer: { textAlign: 'center', marginTop: 16, color: '#475569' },
  link: { color: colors.indigo, fontWeight: '800' },
});
