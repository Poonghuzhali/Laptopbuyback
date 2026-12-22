import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bell, ClipboardList, History, Home, ShieldCheck, ShoppingBag, UserRound } from 'lucide-react-native';

import { useAuth } from '../auth/AuthContext';
import { WhatsAppButton } from '../components/WhatsAppButton';
import { colors } from '../theme';
import OnboardingScreen from '../screens/OnboardingScreen';
import LoginScreen from '../screens/LoginScreen';
import VendorRegisterScreen from '../screens/VendorRegisterScreen';
import VerifyAccountScreen from '../screens/VerifyAccountScreen';
import ForgotPasswordScreen from '../screens/ForgotPasswordScreen';
import HomeScreen from '../screens/vendor/HomeScreen';
import SellFlow from '../screens/vendor/SellFlow';
import RequestsScreen from '../screens/vendor/RequestsScreen';
import RequestDetailScreen from '../screens/vendor/RequestDetailScreen';
import { FinalPriceScreen, PaymentDetailsScreen, PaymentProcessScreen } from '../screens/vendor/PriceScreens';
import { AlertsScreen, ChatScreen, VendorProfileScreen } from '../screens/vendor/MoreScreens';
import {
  EmployeeHomeScreen,
  EmployeeProfileScreen,
  EmployeeRequestsScreen,
  HistoryScreen,
  VerificationScreen,
} from '../screens/employee/EmployeeScreens';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const navTheme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: colors.page },
};

function OrangeTabBar({ state, descriptors, navigation }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {state.routes.map((route, index) => {
        const focused = state.index === index;
        const { options } = descriptors[route.key];
        const Icon = options.icon || Home;
        return (
          <Pressable
            key={route.key}
            style={styles.tab}
            onPress={() => {
              const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
            }}
          >
            <View style={[styles.bubble, focused && styles.bubbleOn]}>
              <Icon color={focused ? colors.orange : '#fff'} size={focused ? 22 : 20} />
            </View>
            <Text style={styles.tabLabel}>{options.title || route.name}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function RequestStack(Main) {
  return function Wrapped() {
    return (
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Main" component={Main} />
        <Stack.Screen name="RequestDetail" component={RequestDetailScreen} />
        <Stack.Screen name="FinalPrice" component={FinalPriceScreen} />
        <Stack.Screen name="PaymentProcess" component={PaymentProcessScreen} />
        <Stack.Screen name="PaymentDetails" component={PaymentDetailsScreen} />
        <Stack.Screen name="Chat" component={ChatScreen} />
      </Stack.Navigator>
    );
  };
}

const VendorHomeStack = RequestStack(HomeScreen);
const VendorRequestsStack = RequestStack(RequestsScreen);

function VendorTabs() {
  return (
    <View style={{ flex: 1 }}>
      <Tab.Navigator screenOptions={{ headerShown: false }} tabBar={(props) => <OrangeTabBar {...props} />}>
        <Tab.Screen name="Home" component={VendorHomeStack} options={{ title: 'Home', icon: Home }} />
        <Tab.Screen name="Sell" component={SellFlow} options={{ title: 'Sell', icon: ShoppingBag }} />
        <Tab.Screen name="Requests" component={VendorRequestsStack} options={{ title: 'Requests', icon: ClipboardList }} />
        <Tab.Screen name="Alerts" component={AlertsScreen} options={{ title: 'Alerts', icon: Bell }} />
        <Tab.Screen name="Profile" component={VendorProfileScreen} options={{ title: 'Profile', icon: UserRound }} />
      </Tab.Navigator>
      <WhatsAppButton floating />
    </View>
  );
}

function EmployeeTabs() {
  return (
    <Tab.Navigator screenOptions={{ headerShown: false }} tabBar={(props) => <OrangeTabBar {...props} />}>
      <Tab.Screen name="Home" component={EmployeeHomeScreen} options={{ title: 'Home', icon: Home }} />
      <Tab.Screen name="Requests" component={EmployeeRequestsScreen} options={{ title: 'Requests', icon: ClipboardList }} />
      <Tab.Screen name="Verification" component={VerificationScreen} options={{ title: 'Verification', icon: ShieldCheck }} />
      <Tab.Screen name="History" component={HistoryScreen} options={{ title: 'History', icon: History }} />
      <Tab.Screen name="Profile" component={EmployeeProfileScreen} options={{ title: 'Profile', icon: UserRound }} />
    </Tab.Navigator>
  );
}

function KycStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Verify" component={VerifyAccountScreen} />
    </Stack.Navigator>
  );
}

function AuthStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Onboarding" component={OnboardingScreen} />
      <Stack.Screen name="Login" component={LoginScreen} />
      <Stack.Screen name="Register" component={VendorRegisterScreen} />
      <Stack.Screen name="Forgot" component={ForgotPasswordScreen} />
    </Stack.Navigator>
  );
}

export default function AppNavigator() {
  const { ready, session, needsKyc } = useAuth();
  if (!ready) {
    return (
      <View style={styles.boot}>
        <ActivityIndicator color="#fff" size="large" />
        <Text style={styles.bootText}>Vetri Buyback</Text>
      </View>
    );
  }
  return (
    <NavigationContainer theme={navTheme}>
      {session && needsKyc ? <KycStack /> : session?.role === 'employee' ? <EmployeeTabs /> : session ? <VendorTabs /> : <AuthStack />}
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: colors.orange,
    paddingTop: 8,
  },
  tab: { flex: 1, alignItems: 'center', gap: 2 },
  bubble: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  bubbleOn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#fff',
    marginTop: -22,
    borderWidth: 4,
    borderColor: colors.orange,
  },
  tabLabel: { color: '#fff', fontSize: 11, fontWeight: '700' },
  boot: { flex: 1, backgroundColor: colors.orange, alignItems: 'center', justifyContent: 'center', gap: 12 },
  bootText: { color: '#fff', fontSize: 28, fontWeight: '800' },
});
