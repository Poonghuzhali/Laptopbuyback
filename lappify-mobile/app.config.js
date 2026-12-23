/** @type {import('expo/config').ExpoConfig} */

const DEFAULT_API_URL = 'https://lappify-api.onrender.com';
const DEFAULT_ADMIN_URL = 'https://lappify-web.onrender.com';

export default {
  expo: {
    name: 'Vetri Buyback',
    slug: 'lappify',
    version: '1.0.3',
    orientation: 'portrait',
    icon: './assets/icon.png',
    userInterfaceStyle: 'light',
    backgroundColor: '#F25C19',
    ios: {
      supportsTablet: true,
    },
    android: {
      package: 'com.lappify.buyback',
      usesCleartextTraffic: true,
      permissions: ['INTERNET', 'ACCESS_NETWORK_STATE'],
      adaptiveIcon: {
        backgroundColor: '#E6F4FE',
        foregroundImage: './assets/android-icon-foreground.png',
        backgroundImage: './assets/android-icon-background.png',
        monochromeImage: './assets/android-icon-monochrome.png',
      },
    },
    web: {
      favicon: './assets/favicon.png',
    },
    plugins: ['expo-secure-store', 'expo-font'],
    extra: {
      apiUrl: (process.env.EXPO_PUBLIC_API_URL || DEFAULT_API_URL).replace(/\/$/, ''),
      adminUrl: (process.env.EXPO_PUBLIC_ADMIN_URL || DEFAULT_ADMIN_URL).replace(/\/$/, ''),
      eas: {
        projectId: '880ac9fa-f59d-4aa5-91de-f561a96fe14a',
      },
    },
    owner: 'poonghuzhali',
  },
};