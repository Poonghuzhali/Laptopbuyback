import { Pressable, StyleSheet } from 'react-native';
import { LogOut } from 'lucide-react-native';

import { useAuth } from '../auth/AuthContext';
import { colors } from '../theme';

export function VendorLogoutButton() {
  const { logout } = useAuth();
  return (
    <Pressable onPress={logout} accessibilityLabel="Logout" hitSlop={8} style={styles.button}>
      <LogOut color={colors.orange} size={16} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
