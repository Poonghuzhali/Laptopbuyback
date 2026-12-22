import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

const memory = new Map();

async function secureGet(key) {
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function secureSet(key, value) {
  try {
    await SecureStore.setItemAsync(key, value);
    return true;
  } catch {
    return false;
  }
}

async function secureDelete(key) {
  try {
    await SecureStore.deleteItemAsync(key);
  } catch {
    // Web and some simulators reject the secure store. AsyncStorage still holds the session.
  }
}

export async function getItem(key) {
  if (memory.has(key)) return memory.get(key);
  const secure = await secureGet(key);
  if (secure != null) {
    memory.set(key, secure);
    return secure;
  }
  const fallback = await AsyncStorage.getItem(key);
  if (fallback != null) memory.set(key, fallback);
  return fallback;
}

export async function setItem(key, value) {
  memory.set(key, value);
  const stored = await secureSet(key, value);
  if (!stored) await AsyncStorage.setItem(key, value);
  else await AsyncStorage.setItem(key, value);
}

export async function deleteItem(key) {
  memory.delete(key);
  await secureDelete(key);
  await AsyncStorage.removeItem(key);
}
