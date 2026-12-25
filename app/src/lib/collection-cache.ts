import * as FileSystem from 'expo-file-system/legacy';
import { id } from 'ethers';
import { createCollectionCache } from './collection';

// Keep large collections out of AsyncStorage and let the OS reclaim the files.
function directory() {
  if (!FileSystem.cacheDirectory) throw Error('Cache directory unavailable');
  return FileSystem.cacheDirectory + 'kairo-collections-v1/';
}

// Public lookups can visit many wallets. Bound disk use without scanning on reads.
async function trim(folder: string) {
  const files = (await FileSystem.readDirectoryAsync(folder)).filter((file) => file.endsWith('.json'));
  if (files.length <= 16) return;
  const entries = await Promise.all(files.map(async (file) => {
    const uri = folder + file;
    const info = await FileSystem.getInfoAsync(uri);
    return { uri, time: info.exists ? info.modificationTime : 0 };
  }));
  for (const entry of entries.sort((a, b) => b.time - a.time).slice(16)) {
    await FileSystem.deleteAsync(entry.uri, { idempotent: true });
  }
}

export const collections = createCollectionCache({
  read: (key) => FileSystem.readAsStringAsync(directory() + id(key) + '.json'),
  async write(key, json) {
    const folder = directory();
    await FileSystem.makeDirectoryAsync(folder, { intermediates: true });
    const to = folder + id(key) + '.json';
    const from = to + '.tmp';
    try {
      await FileSystem.writeAsStringAsync(from, json);
      await FileSystem.moveAsync({ from, to });
    } catch (error) {
      await FileSystem.deleteAsync(from, { idempotent: true }).catch(() => {});
      throw error;
    }
    void trim(folder).catch(() => {});
  },
});
