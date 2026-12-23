import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Eye, EyeOff, Lock, Mail, Phone, UserRound } from 'lucide-react-native';

import { api } from '../api';
import { useAuth } from '../auth/AuthContext';
import { Logo, PrimaryButton, TextField } from '../components/ui';
import { colors, errorText } from '../theme';

export default function VendorRegisterScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { register } = useAuth();
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [otp, setOtp] = useState('');
  const [otpSentTo, setOtpSentTo] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const set = (key) => (value) => {
    setForm((current) => ({ ...current, [key]: value }));
    if (key === 'email') setOtpSentTo('');
  };

  const payload = () => ({
    name: form.name.trim(),
    email: form.email.trim(),
    phone: form.phone.trim(),
    password: form.password,
  });

  const sendOtp = async () => {
    setError('');
    setInfo('');
    if (!form.name.trim() || !form.email.trim() || !form.phone.trim() || form.password.length < 6) {
      setError('Enter your name, email, phone, and a password of at least 6 characters.');
      return;
    }
    setSending(true);
    try {
      const { data } = await api.post('/api/auth/vendor-send-otp/', payload(), { timeout: 90000 });
      const sentTo = data.email || form.email.trim();
      setOtpSentTo(sentTo);
      if (data.code) {
        setOtp(String(data.code));
        setInfo(
          `Code for ${sentTo}: ${data.code}. Enter it below (also check Spam — mail may come from *@t-sender-sib.com, not Gmail).`,
        );
      } else {
        setInfo(
          data.inbox_hint
            ? `Verification code sent to ${sentTo}. ${data.inbox_hint}`
            : `Verification code sent to ${sentTo}.`,
        );
      }
    } catch (err) {
      setError(errorText(err, 'Could not send the verification code.'));
    } finally {
      setSending(false);
    }
  };

  const submit = async () => {
    setError('');
    if (!otpSentTo) {
      setError('Send the verification code to your email first.');
      return;
    }
    if (otp.trim().length < 6) {
      setError('Enter the 6-digit code from your email.');
      return;
    }
    setLoading(true);
    try {
      await register({ ...payload(), otp: otp.trim() });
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
              <Text style={styles.sub}>List Your Laptop for Sale</Text>
              <Text style={styles.label}>Full Name</Text>
              <TextField icon={<UserRound size={18} color="#6D78F6" />} value={form.name} onChangeText={set('name')} placeholder="Enter your full name" />
              <Text style={styles.label}>Email Address</Text>
              <TextField icon={<Mail size={18} color="#6D78F6" />} value={form.email} onChangeText={set('email')} autoCapitalize="none" keyboardType="email-address" placeholder="Enter Email Id" />
              <Text style={styles.label}>Phone Number</Text>
              <TextField icon={<Phone size={18} color="#6D78F6" />} value={form.phone} onChangeText={set('phone')} keyboardType="phone-pad" placeholder="Enter Phone Number" />
              <Text style={styles.label}>Password</Text>
              <TextField
                icon={<Lock size={18} color="#6D78F6" />}
                value={form.password}
                onChangeText={set('password')}
                secureTextEntry={!showPassword}
                placeholder="Create Strong Password"
                right={(
                  <Pressable onPress={() => setShowPassword((value) => !value)} hitSlop={8}>
                    {showPassword ? <EyeOff size={18} color="#94A3B8" /> : <Eye size={18} color="#94A3B8" />}
                  </Pressable>
                )}
              />
              <Text style={styles.label}>Email verification code</Text>
              <TextField
                icon={<Mail size={18} color="#6D78F6" />}
                value={otp}
                onChangeText={setOtp}
                keyboardType="number-pad"
                placeholder="Enter 6-digit OTP"
                maxLength={6}
              />
              {info ? <Text style={styles.info}>{info}</Text> : null}
              {error ? <Text style={styles.error}>{error}</Text> : null}
              <View style={{ height: 16 }} />
              <PrimaryButton
                label={otpSentTo ? 'Resend OTP' : 'Send OTP'}
                onPress={sendOtp}
                loading={sending}
                color={colors.orange}
              />
              <View style={{ height: 10 }} />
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
  info: { color: '#15803D', textAlign: 'center', marginTop: 12, fontSize: 13 },
  error: { color: colors.danger, textAlign: 'center', marginTop: 12, fontSize: 13 },
  footer: { textAlign: 'center', marginTop: 16, color: '#475569' },
  link: { color: colors.indigo, fontWeight: '800' },
});
