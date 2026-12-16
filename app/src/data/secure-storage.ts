// Where the app keeps the profile link: the phone's Keychain (iPhone) or Keystore (Android), through expo-secure-store.
//
// Kept to the few lines that touch the phone, so everything with a rule in it lives in profile-store.ts, where plain
// Node can test it. `legacyStore` is the ordinary storage the first version used; profile-store.ts moves anything found
// there into the Keychain and deletes it.

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import type { SecretStore } from './profile-store';

// Readable only while the phone is unlocked, and never copied to a new phone through a backup: someone who restores a
// backup has to bring their link in again, which is the safer way round for something that works like a password.
const WRITE = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

const keychain: SecretStore = {
  getItem: (key) => SecureStore.getItemAsync(key),
  setItem: (key, value) => SecureStore.setItemAsync(key, value, WRITE),
  removeItem: (key) => SecureStore.deleteItemAsync(key),
};

// A browser has no Keychain, so the web build (only used to preview the app on a computer) falls back to ordinary storage.
const isWeb = Platform.OS === 'web';

export const secretStore: SecretStore = isWeb ? AsyncStorage : keychain;
export const legacyStore: SecretStore | undefined = isWeb ? undefined : AsyncStorage;
