/** @type {import('expo/config').ExpoConfig} */
export default {
  expo: {
    name: 'Vetri Buyback',
    slug: 'lappify',
    version: '1.0.0',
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
      apiUrl: process.env.EXPO_PUBLIC_API_URL ?? '',
      adminUrl: process.env.EXPO_PUBLIC_ADMIN_URL ?? '',
      eas: {
        projectId: '880ac9fa-f59d-4aa5-91de-f561a96fe14a',
      },
    },
    owner: 'poonghuzhali',
  },
};