import { getAddress, ZeroAddress } from 'ethers';
import type { WalletCollectionResponse } from './types';

export function publicWallet(value: string) {
  const input = value.trim();
  if (!/^0x[\da-f]{40}$/i.test(input) || input === ZeroAddress) return '';
  try {
    return getAddress(input);
  } catch {
    return '';
  }
}

export async function readCollection(
  load: (cursor: number) => Promise<WalletCollectionResponse>,
  current: () => boolean,
  partial?: (page: WalletCollectionResponse) => void,
) {
  const first = await load(1);
  const items = new Map<string, WalletCollectionResponse['items'][number]>();
  let cursor = 1,
    page = first;
  while (current()) {
    for (const item of page.items)
      items.set((item.contractAddress || '').toLowerCase() + ':' + item.tokenId, item);
    const snapshot = { ...first, nextCursor: page.nextCursor, items: [...items.values()] };
    if (!page.nextCursor || items.size >= first.total) return { ...snapshot, nextCursor: null };
    partial?.(snapshot);
    if (page.nextCursor <= cursor) throw Error('Collection page did not advance.');
    cursor = page.nextCursor;
    page = await load(cursor);
  }
}
