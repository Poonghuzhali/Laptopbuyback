import { Linking, Pressable, StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';

const WHATSAPP_NUMBER = '919486953325';

export function openVendorWhatsApp() {
  const text = encodeURIComponent('Hello, I need details about Vetri Buyback.');
  Linking.openURL(`https://wa.me/${WHATSAPP_NUMBER}?text=${text}`).catch(() => {});
}

export function WhatsAppButton({ floating = false }) {
  const size = floating ? 58 : 52;
  return (
    <Pressable
      onPress={openVendorWhatsApp}
      style={[styles.logo, floating && styles.float, { width: size, height: size, borderRadius: size / 2 }]}
      accessibilityLabel="WhatsApp"
    >
      <Svg width={size - 16} height={size - 16} viewBox="0 0 24 24">
        <Path
          fill="#fff"
          fillRule="evenodd"
          d="M20.52 3.48A11.87 11.87 0 0 0 12.04 0C5.5 0 .16 5.33.16 11.89c0 2.1.55 4.14 1.59 5.95L0 24l6.3-1.65a11.9 11.9 0 0 0 5.74 1.46h.01c6.55 0 11.89-5.34 11.89-11.9 0-3.18-1.24-6.16-3.42-8.43zM12.05 21.15h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.26c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.12 1.03 6.99 2.9a9.82 9.82 0 0 1 2.89 7c0 5.45-4.44 9.88-9.89 9.88zm5.42-7.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.39-1.47-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35z"
        />
      </Svg>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  logo: {
    marginTop: 14,
    alignSelf: 'center',
    backgroundColor: '#25D366',
    alignItems: 'center',
    justifyContent: 'center',
  },
  float: {
    position: 'absolute',
    right: 16,
    bottom: 92,
    marginTop: 0,
    elevation: 6,
    shadowColor: '#128C7E',
    shadowOpacity: 0.35,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
});
