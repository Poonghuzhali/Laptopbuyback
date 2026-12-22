import { useEffect, useRef, useState } from 'react';
import { useIsFocused } from '@react-navigation/native';
import { Image, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Store, UserRound } from 'lucide-react-native';

import { colors } from '../theme';

const SLIDES = [
  {
    key: 'vendor',
    role: 'vendor',
    badge: 'Vendor',
    badgeBg: colors.peach,
    badgeColor: colors.orange,
    titleA: 'Manage Your',
    titleB: 'Laptop Business',
    subtitle: 'List products, manage stock, track orders and grow your sales — all in one place.',
    image: require('../../assets/brand/vendor-hero.png'),
  },
  {
    key: 'employee',
    role: 'employee',
    badge: 'EMPLOYEE',
    badgeBg: colors.blueSoft,
    badgeColor: colors.employee,
    titleA: 'Explore. Assist.',
    titleB: 'Sell More Laptops.',
    subtitle: 'Browse laptops, check availability, manage customer orders and track your sales — anytime, anywhere.',
    image: require('../../assets/brand/employee-hero.png'),
  },
];

const LOOP = [SLIDES[SLIDES.length - 1], ...SLIDES, SLIDES[0]];

function realIndex(index) {
  if (index <= 0) return SLIDES.length - 1;
  if (index >= LOOP.length - 1) return 0;
  return index - 1;
}

export default function OnboardingScreen({ navigation }) {
  const focused = useIsFocused();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const scroller = useRef(null);
  const indexRef = useRef(1);
  const timer = useRef(null);
  const [page, setPage] = useState(1);

  const stop = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  };

  const start = () => {
    stop();
    if (!focused) return;
    timer.current = setInterval(() => {
      // Keep autoplay on the real slides even if no momentum event fires.
      const next = (indexRef.current % SLIDES.length) + 1;
      indexRef.current = next;
      setPage(next);
      scroller.current?.scrollTo({ x: next * width, animated: true });
    }, 3500);
  };

  useEffect(() => {
    if (!focused) return;
    const id = setTimeout(() => {
      scroller.current?.scrollTo({ x: indexRef.current * width, animated: false });
    }, 0);
    start();
    return () => {
      clearTimeout(id);
      stop();
    };
  }, [width, focused]);

  const settle = (offset) => {
    let index = Math.round(offset / width);
    if (index <= 0) {
      index = SLIDES.length;
      scroller.current?.scrollTo({ x: index * width, animated: false });
    } else if (index >= LOOP.length - 1) {
      index = 1;
      scroller.current?.scrollTo({ x: index * width, animated: false });
    }
    indexRef.current = index;
    setPage(index);
  };

  const active = SLIDES[realIndex(page)];

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />
      <ScrollView
        ref={scroller}
        horizontal
        pagingEnabled
        bounces={false}
        showsHorizontalScrollIndicator={false}
        onScrollBeginDrag={stop}
        onScrollEndDrag={start}
        onMomentumScrollEnd={(event) => {
          settle(event.nativeEvent.contentOffset.x);
          start();
        }}
      >
        {LOOP.map((slide, index) => (
          <View key={`${slide.key}-${index}`} style={[styles.page, { width, paddingTop: insets.top + 18 }]}>
            <View style={[styles.badge, { backgroundColor: slide.badgeBg }]}>
              {slide.role === 'vendor'
                ? <Store size={14} color={slide.badgeColor} />
                : <UserRound size={14} color={slide.badgeColor} />}
              <Text style={[styles.badgeText, { color: slide.badgeColor }, slide.role === 'employee' && styles.badgeCaps]}>
                {slide.badge}
              </Text>
            </View>
            <Text style={styles.titleA}>{slide.titleA}</Text>
            <Text style={styles.titleB}>{slide.titleB}</Text>
            <Text style={styles.subtitle}>{slide.subtitle}</Text>
            <Image source={slide.image} style={styles.art} resizeMode="contain" />
          </View>
        ))}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <Pressable
          style={styles.cta}
          onPress={() => {
            stop();
            navigation.navigate('Login', { role: active.role });
          }}
        >
          <Text style={styles.ctaText}>Get Started  →</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  page: { flex: 1, paddingHorizontal: 24, backgroundColor: '#fff' },
  badge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  badgeText: { fontWeight: '800', fontSize: 13 },
  badgeCaps: { letterSpacing: 0.6, fontSize: 12 },
  titleA: { marginTop: 22, fontSize: 34, lineHeight: 40, fontWeight: '800', color: colors.navy },
  titleB: { fontSize: 34, lineHeight: 40, fontWeight: '800', color: colors.orange },
  subtitle: { marginTop: 14, color: colors.muted, fontSize: 15, lineHeight: 22, maxWidth: 340 },
  art: { flex: 1, width: '100%', marginTop: 8, marginBottom: 8 },
  footer: { paddingHorizontal: 22, backgroundColor: '#fff' },
  cta: {
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.orange,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaText: { color: '#fff', fontSize: 17, fontWeight: '800' },
});
