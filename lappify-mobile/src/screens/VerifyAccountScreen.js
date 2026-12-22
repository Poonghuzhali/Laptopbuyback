import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { StatusBar } from 'expo-status-bar';
import * as DocumentPicker from 'expo-document-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CloudUpload, FileText, Info } from 'lucide-react-native';

import { api } from '../api';
import { useAuth } from '../auth/AuthContext';
import { Logo, PrimaryButton } from '../components/ui';
import { colors, errorText } from '../theme';

function UploadBox({ icon, file, onPress }) {
  return (
    <Pressable style={styles.upload} onPress={onPress}>
      {icon}
      <Text style={styles.uploadText}>{file ? file.name : 'Tap to upload'}</Text>
    </Pressable>
  );
}

export default function VerifyAccountScreen() {
  const insets = useSafeAreaInsets();
  const { finishKyc, updateUser, session } = useAuth();
  const [identity, setIdentity] = useState(null);
  const [pan, setPan] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const pick = async (setter) => {
    const result = await DocumentPicker.getDocumentAsync({
      type: ['image/*', 'application/pdf'],
      copyToCacheDirectory: true,
    });
    if (!result.canceled && result.assets?.[0]) setter(result.assets[0]);
  };

  const submit = async () => {
    if (!identity || !pan) {
      setError('Upload both the identity proof and the PAN card.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const { data } = await api.post('/api/mobile/kyc/', { identity: true, pan: true });
      updateUser({ ...session.user, kyc_status: data.kyc_status });
      finishKyc();
    } catch (err) {
      setError(errorText(err, 'Could not submit the documents.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
        <View style={[styles.hero, { paddingTop: insets.top + 16 }]}>
          <Logo width={200} />
        </View>
        <View style={styles.cardWrap}>
          <View style={styles.card}>
          <BlurView pointerEvents="none" intensity={24} tint="light" style={StyleSheet.absoluteFill} />
          <View style={styles.cardBody}>
            <Text style={styles.title}>Verify Your Account</Text>
            <Text style={styles.sub}>Please upload the following documents to list your laptop for sale.</Text>
            <Text style={styles.label}>Identity Proof (Aadhaar Card)</Text>
            <UploadBox icon={<CloudUpload size={28} color="#5B6CFF" />} file={identity} onPress={() => pick(setIdentity)} />
            <Text style={styles.label}>Pan Card</Text>
            <UploadBox icon={<FileText size={28} color="#5B6CFF" />} file={pan} onPress={() => pick(setPan)} />
            <View style={styles.note}>
              <Info size={16} color="#64748B" />
              <Text style={styles.noteText}>Images must be clear and under 5MB.{'\n'}Supported formats: JPG, PNG, PDF.</Text>
            </View>
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <PrimaryButton label="Submit for Approval" onPress={submit} loading={loading} color={colors.indigo} />
            <Pressable onPress={finishKyc} style={{ marginTop: 14 }}>
              <Text style={styles.later}>I'll do this later</Text>
            </Pressable>
          </View>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.orange },
  hero: { alignItems: 'center' },
  cardWrap: { marginHorizontal: 16, marginTop: 8 },
  card: {
    borderRadius: 28,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.94)',
  },
  cardBody: { padding: 20 },
  title: { fontSize: 26, fontWeight: '800', color: colors.navy },
  sub: { marginTop: 8, color: colors.muted, lineHeight: 20 },
  label: { marginTop: 16, marginBottom: 8, fontWeight: '700', color: '#334155' },
  upload: {
    height: 112,
    borderRadius: 16,
    backgroundColor: '#F4F7FF',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  uploadText: { color: '#64748B', fontWeight: '600' },
  note: {
    marginVertical: 16,
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 12,
    flexDirection: 'row',
    gap: 8,
  },
  noteText: { flex: 1, color: '#64748B', fontSize: 12, lineHeight: 18 },
  error: { color: colors.danger, textAlign: 'center', marginBottom: 10 },
  later: { textAlign: 'center', color: colors.indigo, fontWeight: '700' },
});
