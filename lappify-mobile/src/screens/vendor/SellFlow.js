import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Check, CloudUpload, Laptop, Lock, MapPin, ShieldCheck, Star } from 'lucide-react-native';

import { api } from '../../api';
import { useAuth } from '../../auth/AuthContext';
import { VendorLogoutButton } from '../../components/VendorLogoutButton';
import { OrangeHeader, PrimaryButton, SelectBox } from '../../components/ui';
import { colors, errorText, inr } from '../../theme';

const DRAFT_KEY = 'lappify-sell-draft';
const BRANDS = ['Apple', 'Dell', 'HP', 'Lenovo', 'ASUS', 'Acer', 'MSI', 'Samsung', 'Microsoft'];
const PROCESSORS = ['Apple M1', 'Apple M2', 'Apple M3', 'Intel Core i3', 'Intel Core i5', 'Intel Core i7', 'Intel Core i9', 'AMD Ryzen 5', 'AMD Ryzen 7'];
const GENERATIONS = ['2020', '2021', '2022', '2023', '2024', '2025'];
const RAMS = ['4GB', '8GB', '16GB', '32GB'];
const STORAGES = ['128GB SSD', '256GB SSD', '512GB SSD', '1TB SSD'];
const WARRANTIES = ['Under 1 year', '1–2 years', '2–3 years', 'Above 3 years', 'No warranty'];
const SIZES = ['13 inch', '14 inch', '15 inch', '16 inch', '17 inch'];
const WORK = ['Working', 'Not Working', 'Partially Working'];
const YESNO = ['No', 'Yes'];
const AVAIL = ['Available', 'Not Available'];
const HINGES = ['None', 'Slight', 'Moderate', 'Severe'];
const GRAPHICS = ['Integrated', 'Dedicated', 'None'];
const GPU = ['Intel Iris Xe', 'NVIDIA GTX 1650', 'NVIDIA RTX 3050', 'AMD Radeon', 'Apple GPU', 'None'];

const EMPTY = {
  brand: '', processor: '', generation: '', ram: '', storage: '', warranty: '', size: '',
  keyboard: 'Working', speaker: 'Working', wifi: 'Working', fan: 'Working',
  screen_patches: 'No', keyboard_impression: 'No', top_panel: 'No', bottom_panel: 'No', hinges: '',
  charger: 'Available', box: 'Available', graphics: '', graphics_model: '',
  flicker: 'No', black_dots: 'No', cracked: 'No', lines: 'No',
  address: '', upi: '', photo_count: 0,
};

export default function SellFlow({ navigation }) {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState(EMPTY);
  const [quote, setQuote] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [savedHint, setSavedHint] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(DRAFT_KEY).then((raw) => {
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (saved?.draft?.brand) {
        setDraft({ ...EMPTY, ...saved.draft });
        setSavedHint(true);
      }
    }).catch(() => {});
  }, []);

  const patch = (key, value) => setDraft((current) => ({ ...current, [key]: value }));

  const remember = async (nextStep) => {
    await AsyncStorage.setItem(DRAFT_KEY, JSON.stringify({ draft, step: nextStep }));
    setSavedHint(true);
  };

  const estimate = async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.post('/api/mobile/quote/', draft);
      setQuote(data);
      setStep(5);
      await remember(5);
    } catch (err) {
      setError(errorText(err, 'Could not calculate the estimate.'));
    } finally {
      setLoading(false);
    }
  };

  const pickPhotos = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError('Photo access is needed to attach laptop pictures.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      allowsMultipleSelection: true,
      selectionLimit: 6,
      quality: 0.6,
    });
    if (!result.canceled) patch('photo_count', result.assets?.length || 0);
  };

  const submit = async () => {
    if (!draft.address.trim()) {
      setError('Enter the doorstep pickup address.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const { data } = await api.post('/api/mobile/buybacks/', {
        ...draft,
        model: [draft.brand, draft.generation].filter(Boolean).join(' '),
      });
      await AsyncStorage.removeItem(DRAFT_KEY);
      navigation.getParent()?.navigate('Requests', { screen: 'RequestDetail', params: { id: data.id } });
      setStep(0);
      setDraft(EMPTY);
      setQuote(null);
    } catch (err) {
      setError(errorText(err, 'Could not submit the request.'));
    } finally {
      setLoading(false);
    }
  };

  const back = () => {
    if (step === 0) return;
    setError('');
    setStep((value) => value - 1);
  };

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <OrangeHeader
        title={step === 0 ? 'Condition' : step === 1 ? 'Laptop Evaluation' : step >= 5 ? (step === 5 ? 'Estimated Value' : step === 6 ? 'Upload Photos' : 'Sell Your Laptop') : 'Condition'}
        onBack={step ? back : undefined}
        right={(
          <View style={styles.headerActions}>
            {step > 0 && step < 5 ? <Text style={styles.pageNo}>{Math.min(step, 2)}/5</Text> : null}
            <VendorLogoutButton />
          </View>
        )}
      />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 120 }} keyboardShouldPersistTaps="handled">
        {step === 0 && <Intro draft={draft} saved={savedHint} onContinue={() => setStep(1)} />}
        {step === 1 && <Details draft={draft} patch={patch} />}
        {step === 2 && <Pairs title="Physical Checking" badge="2/4" copy="Check the current condition of your laptop." rows={[
          ['Keyboard', 'keyboard', WORK], ['Speaker', 'speaker', WORK], ['Wi-Fi', 'wifi', WORK], ['Fan', 'fan', WORK],
          ['Screen Patches', 'screen_patches', YESNO], ['Keyboard Impression on Screen', 'keyboard_impression', YESNO],
          ['Top / Upper Panel Damage', 'top_panel', YESNO], ['Bottom Panel Damage', 'bottom_panel', YESNO],
          ['Loose Hinges', 'hinges', HINGES], ['Charger', 'charger', AVAIL], ['Box', 'box', AVAIL],
        ]} draft={draft} patch={patch} />}
        {step === 3 && <Pairs title="Graphics" badge="1/4" copy="Check your graphics details" rows={[
          ['Graphics Availability', 'graphics', GRAPHICS], ['Graphics Model', 'graphics_model', GPU],
        ]} draft={draft} patch={patch} />}
        {step === 4 && <Pairs title="Display, Body & Accessories" badge="4/4" copy="Check the display, body condition and accessories." rows={[
          ['Screen Patches', 'screen_patches', YESNO], ['Keyboard Impression on Screen', 'keyboard_impression', YESNO],
          ['Display Flickering?', 'flicker', YESNO], ['Black Dots on Display?', 'black_dots', YESNO],
          ['Screen Cracked / Broken?', 'cracked', YESNO], ['Visible Lines on Screen?', 'lines', YESNO],
        ]} draft={draft} patch={patch} />}
        {step === 5 && quote && <QuoteCard quote={quote} draft={draft} />}
        {step === 6 && <Photos draft={draft} onPick={pickPhotos} />}
        {step === 7 && <Confirm draft={draft} quote={quote} patch={patch} user={session?.user} />}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {step > 0 && (
          <View style={styles.navRow}>
            <Pressable style={styles.backBtn} onPress={back}><Text style={styles.backText}>←  Back</Text></Pressable>
            <View style={{ flex: 1 }}>
              <PrimaryButton
                label={step === 7 ? 'Confirm Request' : 'Continue'}
                icon={step === 7 ? '' : '→'}
                loading={loading}
                onPress={() => {
                  setError('');
                  if (step === 1 && !draft.brand) { setError('Select the laptop brand.'); return; }
                  if (step === 4) { estimate(); return; }
                  if (step === 7) { submit(); return; }
                  const next = step + 1;
                  setStep(next);
                  remember(next);
                }}
              />
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function Intro({ draft, saved, onContinue }) {
  return (
    <View>
      <Text style={styles.kicker}>Get the best value</Text>
      <Text style={styles.heroTitle}>Let's evaluate{'\n'}your laptop</Text>
      <Text style={styles.copy}>Enter a few details about your laptop and we'll calculate an estimated value.</Text>
      <View style={styles.artRow}><Laptop size={72} color="#334155" /></View>
      <View style={styles.stepper}>
        {['Laptop Details', 'Condition', 'Estimated Value', 'Photos', 'KYC & Submit'].map((label, index) => (
          <View key={label} style={styles.stepItem}>
            <View style={[styles.stepBubble, index === 0 && styles.stepBubbleOn]}><Text style={[styles.stepNum, index === 0 && { color: '#fff' }]}>{`0${index + 1}`}</Text></View>
            <Text style={styles.stepLabel}>{label}</Text>
          </View>
        ))}
      </View>
      <PrimaryButton label="Start Evaluation" icon="→" onPress={onContinue} />
      <Text style={styles.minutes}>Usually takes 3–5 minutes</Text>
      <View style={styles.note}>
        <Text style={styles.noteTitle}>Estimated Value is just an estimate</Text>
        <Text style={styles.noteCopy}>The final purchase price may vary after physical inspection and verification.</Text>
      </View>
      <View style={styles.trust}>
        {[['Transparent valuation', ShieldCheck], ['Secure verification', Lock], ['No hidden charges', Check]].map(([label, Icon]) => (
          <View key={label} style={styles.trustItem}><Icon color={colors.navy} size={18} /><Text style={styles.trustText}>{label}</Text></View>
        ))}
      </View>
      {saved && draft.brand ? (
        <View style={styles.draft}>
          <Text style={styles.kicker}>Your Recent Draft</Text>
          <Text style={styles.model}>{draft.brand} {draft.generation}</Text>
          <Text style={styles.copy}>Saved on this phone</Text>
        </View>
      ) : null}
    </View>
  );
}

function Details({ draft, patch }) {
  return (
    <View>
      <Text style={styles.heroTitle}>Let's evaluate{'\n'}your laptop</Text>
      <Text style={styles.copy}>Enter a few details about your laptop and we'll calculate an estimated value.</Text>
      <View style={styles.grid}>
        <SelectBox label="Brand" value={draft.brand} placeholder="Select Brand" options={BRANDS} onChange={(value) => patch('brand', value)} />
        <SelectBox label="Processor" value={draft.processor} placeholder="Select Processor" options={PROCESSORS} onChange={(value) => patch('processor', value)} />
      </View>
      <View style={styles.grid}>
        <SelectBox label="Generation / Series" value={draft.generation} placeholder="Select Generation" options={GENERATIONS} onChange={(value) => patch('generation', value)} />
        <SelectBox label="RAM" value={draft.ram} placeholder="Select RAM" options={RAMS} onChange={(value) => patch('ram', value)} />
      </View>
      <View style={styles.grid}>
        <SelectBox label="Storage" value={draft.storage} placeholder="Select Storage" options={STORAGES} onChange={(value) => patch('storage', value)} />
        <SelectBox label="Warranty / Age" value={draft.warranty} placeholder="Select" options={WARRANTIES} onChange={(value) => patch('warranty', value)} />
      </View>
      <SelectBox label="Laptop Size" value={draft.size} placeholder="Select Size" options={SIZES} onChange={(value) => patch('size', value)} />
    </View>
  );
}

function Pairs({ title, badge, copy, rows, draft, patch }) {
  return (
    <View>
      <View style={styles.sectionHead}>
        <View style={styles.badge}><Text style={styles.badgeText}>{badge}</Text></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.sectionTitle}>{title}</Text>
          <Text style={styles.copy}>{copy}</Text>
        </View>
      </View>
      {rows.map(([label, key, options]) => (
        <View key={key} style={styles.pair}>
          <Text style={styles.pairLabel}>{label}</Text>
          <View style={{ width: 170 }}>
            <SelectBox value={draft[key]} placeholder="Select" options={options} onChange={(value) => patch(key, value)} />
          </View>
        </View>
      ))}
    </View>
  );
}

function QuoteCard({ quote, draft }) {
  return (
    <View>
      <View style={styles.device}>
        <Text style={styles.model}>{draft.brand} {draft.generation || 'Laptop'}</Text>
        <Text style={styles.copy}>{quote.specs_label}</Text>
        <Text style={styles.copy}>{quote.condition_label}</Text>
        <View style={styles.verified}><Text style={styles.verifiedText}>Verified Specs</Text></View>
      </View>
      <View style={styles.payout}>
        <Star color="#fff" size={16} />
        <Text style={styles.payoutKicker}>Quote guaranteed for 7 days</Text>
        <Text style={styles.payoutLabel}>YOUR ESTIMATED PAYOUT</Text>
        <Text style={styles.payoutValue}>{inr(quote.low)}  –  {inr(quote.high)}</Text>
        <Text style={styles.payoutCopy}>Doorstep instant cash or direct UPI transfer upon physical verification.</Text>
        <View style={styles.pills}>
          <Text style={styles.pill}>✓  No Price Haggling</Text>
          <Text style={styles.pill}>✓  Instant Spot Payment</Text>
        </View>
      </View>
      <Text style={styles.sectionTitle}>Quotation Breakdown</Text>
      {quote.breakdown.map((row) => (
        <View key={row.label} style={styles.breakRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.pairLabel}>{row.label}</Text>
            <Text style={styles.copy}>{row.detail}</Text>
          </View>
          <Text style={[styles.amount, row.amount < 0 && { color: colors.danger }, row.amount > 0 && row.kind === 'plus' && { color: colors.green }]}>
            {row.kind === 'included' ? 'Included' : `${row.amount > 0 && row.kind === 'plus' ? '+ ' : ''}${inr(row.amount)}`}
          </Text>
        </View>
      ))}
    </View>
  );
}

function Photos({ draft, onPick }) {
  return (
    <View>
      <Text style={styles.heroTitle}>Upload Laptop Photos</Text>
      <Text style={styles.copy}>Clear photos help our technicians confirm your offer without doorstep deductions or re-negotiations.</Text>
      <Pressable style={styles.photoBox} onPress={onPick}>
        <CloudUpload color="#64748B" size={28} />
        <Text style={styles.pairLabel}>{draft.photo_count ? `${draft.photo_count} photo${draft.photo_count > 1 ? 's' : ''} selected` : 'Upload Photos'}</Text>
      </Pressable>
      <View style={styles.note}>
        <Text style={styles.noteTitle}>Quick Tips: Ensure good lighting • Keep screen turned ON • Avoid blurry angles or camera glare.</Text>
      </View>
      <Text style={styles.copy}>Photos are verified by Vetri Buyback engineers for quote lock-in. Never published or shared publicly.</Text>
    </View>
  );
}

function Confirm({ draft, quote, patch, user }) {
  return (
    <View>
      <Text style={styles.kicker}>FINAL STEP</Text>
      <Text style={styles.heroTitle}>Confirm Pickup & Payout</Text>
      <Text style={styles.copy}>Review your final quote and schedule doorstep pickup.</Text>
      <View style={styles.device}>
        <Text style={styles.model}>{draft.brand} {draft.generation || 'Laptop'}</Text>
        <Text style={styles.copy}>{[draft.processor, draft.ram, draft.storage].filter(Boolean).join(' • ')}</Text>
        <Text style={styles.payoutValueDark}>{quote ? `${inr(quote.low)} – ${inr(quote.high)}` : 'Estimate pending'}</Text>
        <Text style={styles.pillDark}>Locked 7 Days</Text>
      </View>
      <View style={styles.sectionHead}>
        <MapPin color={colors.orange} size={18} />
        <Text style={styles.sectionTitle}>Doorstep Pickup Details</Text>
      </View>
      <Text style={styles.copy}>{user?.name}{user?.phone ? `   •   ${user.phone}` : ''}</Text>
      <Text style={styles.fieldLabel}>Pickup Address</Text>
      <TextInput
        value={draft.address}
        onChangeText={(value) => patch('address', value)}
        placeholder="Type Address here..."
        placeholderTextColor="#94A3B8"
        style={styles.area}
        multiline
      />
      <Text style={styles.fieldLabel}>UPI ID for instant payout</Text>
      <TextInput
        value={draft.upi}
        onChangeText={(value) => patch('upi', value)}
        placeholder="name@bank"
        autoCapitalize="none"
        placeholderTextColor="#94A3B8"
        style={styles.lineInput}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.page },
  pageNo: { color: '#fff', fontWeight: '800' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  kicker: { color: colors.orange, fontWeight: '800', marginBottom: 6 },
  heroTitle: { fontSize: 28, lineHeight: 34, fontWeight: '800', color: colors.navy },
  copy: { color: colors.muted, marginTop: 6, lineHeight: 20 },
  artRow: { alignItems: 'flex-end', marginTop: -40 },
  stepper: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: 18 },
  stepItem: { width: '18%', alignItems: 'center' },
  stepBubble: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' },
  stepBubbleOn: { backgroundColor: colors.orange },
  stepNum: { fontSize: 11, fontWeight: '800', color: colors.navy },
  stepLabel: { marginTop: 4, fontSize: 10, textAlign: 'center', color: colors.muted },
  minutes: { textAlign: 'center', color: colors.muted, marginTop: 10 },
  note: { marginTop: 16, backgroundColor: '#fff', borderRadius: 16, padding: 14 },
  noteTitle: { fontWeight: '800', color: colors.navy },
  noteCopy: { color: colors.muted, marginTop: 4, lineHeight: 18 },
  trust: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 16 },
  trustItem: { width: '32%', alignItems: 'center', gap: 6 },
  trustText: { textAlign: 'center', fontSize: 12, fontWeight: '700', color: colors.navy },
  draft: { marginTop: 16, backgroundColor: '#fff', borderRadius: 16, padding: 14 },
  model: { fontWeight: '800', color: colors.navy, fontSize: 16 },
  grid: { flexDirection: 'row', gap: 10, marginTop: 8 },
  sectionHead: { flexDirection: 'row', gap: 10, alignItems: 'center', marginBottom: 8 },
  badge: { backgroundColor: colors.orange, borderRadius: 16, paddingHorizontal: 8, paddingVertical: 6 },
  badgeText: { color: '#fff', fontWeight: '800', fontSize: 12 },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: colors.navy, marginTop: 8 },
  pair: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#F1F5F9', gap: 8 },
  pairLabel: { flex: 1, color: colors.navy, fontWeight: '700' },
  device: { backgroundColor: '#fff', borderRadius: 16, padding: 14, marginBottom: 12 },
  verified: { alignSelf: 'flex-start', marginTop: 8, backgroundColor: '#ECFDF3', borderRadius: 12, paddingHorizontal: 8, paddingVertical: 4 },
  verifiedText: { color: colors.green, fontWeight: '800', fontSize: 12 },
  payout: { backgroundColor: colors.orange, borderRadius: 22, padding: 18, marginBottom: 12 },
  payoutKicker: { color: '#fff', fontWeight: '700', marginTop: 6 },
  payoutLabel: { color: 'rgba(255,255,255,0.85)', marginTop: 14, letterSpacing: 1, fontSize: 12, fontWeight: '800' },
  payoutValue: { color: '#fff', fontSize: 28, fontWeight: '800', marginTop: 6 },
  payoutValueDark: { color: colors.navy, fontSize: 22, fontWeight: '800', marginTop: 8 },
  payoutCopy: { color: 'rgba(255,255,255,0.92)', marginTop: 6, lineHeight: 18 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  pill: { color: '#fff', backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: 14, overflow: 'hidden', paddingHorizontal: 10, paddingVertical: 6, fontWeight: '700' },
  pillDark: { alignSelf: 'flex-start', marginTop: 8, color: colors.green, fontWeight: '800' },
  breakRow: { flexDirection: 'row', gap: 8, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  amount: { fontWeight: '800', color: colors.navy },
  photoBox: { marginTop: 16, height: 140, borderRadius: 16, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', gap: 8 },
  fieldLabel: { marginTop: 12, marginBottom: 8, fontWeight: '700', color: colors.navy },
  area: { minHeight: 80, borderRadius: 14, backgroundColor: '#fff', padding: 12, textAlignVertical: 'top', color: colors.navy },
  lineInput: { height: 48, borderRadius: 14, backgroundColor: '#fff', paddingHorizontal: 12, color: colors.navy },
  error: { color: colors.danger, marginTop: 12, textAlign: 'center' },
  navRow: { flexDirection: 'row', gap: 10, marginTop: 16, alignItems: 'center' },
  backBtn: { height: 54, paddingHorizontal: 16, borderRadius: 16, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#E2E8F0' },
  backText: { fontWeight: '800', color: colors.navy },
});
