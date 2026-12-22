import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Lock, Mail } from 'lucide-react-native';

import { api } from '../api';
import { OrangeHeader, PrimaryButton, TextField } from '../components/ui';
import { colors, errorText } from '../theme';

export default function ForgotPasswordScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const [identifier, setIdentifier] = useState(route.params?.identifier || '');
  const [password, setPassword] = useState('');
  const [issued, setIssued] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const requestToken = async () => {
    setError('');
    setLoading(true);
    try {
      const { data } = await api.post('/api/auth/forgot-password/', { identifier: identifier.trim(), username: identifier.trim() });
      setIssued(data);
      setMessage('Account confirmed. Choose a new password.');
    } catch (err) {
      setError(errorText(err, 'No account matches those details.'));
    } finally {
      setLoading(false);
    }
  };

  const reset = async () => {
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await api.post('/api/auth/reset-password/', {
        username: issued.username,
        reset_token: issued.reset_token,
        new_password: password,
      });
      navigation.navigate('Login', { role: route.params?.role || 'vendor' });
    } catch (err) {
      setError(errorText(err, 'Could not reset the password.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <OrangeHeader title="Forgot Password" onBack={() => navigation.goBack()} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.body, { paddingBottom: insets.bottom + 20 }]}>
          <Text style={styles.copy}>
            {route.params?.role === 'employee'
              ? 'Enter the username created for you in the admin portal.'
              : 'Enter the email or mobile number on your vendor account.'}
          </Text>
          <Text style={styles.label}>{route.params?.role === 'employee' ? 'User Name' : 'Mobile Number / Email'}</Text>
          <TextField icon={<Mail size={18} color="#6D78F6" />} value={identifier} onChangeText={setIdentifier} autoCapitalize="none" placeholder="Enter your details" />
          {issued ? (
            <>
              <Text style={styles.label}>New Password</Text>
              <TextField icon={<Lock size={18} color="#6D78F6" />} value={password} onChangeText={setPassword} secureTextEntry placeholder="At least 6 characters" />
            </>
          ) : null}
          {message ? <Text style={styles.ok}>{message}</Text> : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <View style={{ height: 18 }} />
          <PrimaryButton label={issued ? 'Update Password' : 'Continue'} onPress={issued ? reset : requestToken} loading={loading} color={colors.indigo} />
          <Pressable onPress={() => navigation.goBack()} style={{ marginTop: 16 }}>
            <Text style={styles.back}>Back to login</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.page },
  body: { padding: 20 },
  copy: { color: colors.muted, lineHeight: 20, marginBottom: 8 },
  label: { color: '#334155', fontSize: 13.5, fontWeight: '700', marginBottom: 8, marginTop: 14 },
  ok: { color: colors.green, marginTop: 12 },
  error: { color: colors.danger, marginTop: 12 },
  back: { textAlign: 'center', color: colors.indigo, fontWeight: '700' },
});
