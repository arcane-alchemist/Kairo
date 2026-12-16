import 'react-native-get-random-values';
import * as ExpoCrypto from 'expo-crypto';

if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID !== 'function') {
  globalThis.crypto.randomUUID = () =>
    ExpoCrypto.randomUUID() as `${string}-${string}-${string}-${string}-${string}`;
}
