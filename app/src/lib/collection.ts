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

type Snapshot = {
  key: string;
  saved: number;
  data: WalletCollectionResponse;
};

type CollectionStorage = {
  read: (key: string) => Promise<string>;
  write: (key: string, json: string) => Promise<void>;
};

const FRESH_MS = 5 * 60_000;
const MAX_AGE_MS = 7 * 24 * 60 * 60_000;

function complete(data: WalletCollectionResponse, chainId: number) {
  return data?.chainId === chainId && data.nextCursor === null &&
    Array.isArray(data.items) && data.items.length === data.total &&
    data.items.every((badge) => badge?.ownershipVerified === true &&
      typeof badge.tokenId === 'string' && typeof badge.title === 'string' &&
      typeof badge.image === 'string' && typeof badge.role === 'string' &&
      typeof badge.club === 'string' && Array.isArray(badge.history));
}

// Cache only public display data. Authorization, claim status and signing never use it.
export function createCollectionCache(storage: CollectionStorage, now = Date.now) {
  let recent: Snapshot | undefined;
  const revisions = new Map<string, { dirty: boolean }>();
  const inflight = new Map<string, Promise<WalletCollectionResponse | undefined>>();

  function invalidate(wallet: string) {
    const address = wallet.toLowerCase();
    revisions.set(address, { dirty: true });
    for (const key of inflight.keys()) {
      if (key.endsWith('|' + address)) inflight.delete(key);
    }
  }

  async function load(
    scope: { api: string; wallet: string; chainId: number; contract: string },
    fetchPage: (cursor: number) => Promise<WalletCollectionResponse>,
    display: (data: WalletCollectionResponse) => void,
    force = false,
  ) {
    const wallet = scope.wallet.toLowerCase();
    const key = [scope.api, scope.chainId, scope.contract.toLowerCase(), wallet].join('|');
    const version = revisions.get(wallet);
    const current = () => revisions.get(wallet) === version;
    let cached = recent?.key === key ? recent : undefined;
    if (!cached) {
      try {
        const saved: Snapshot = JSON.parse(await storage.read(key));
        if (saved.key === key && Number.isFinite(saved.saved) && complete(saved.data, scope.chainId))
          cached = saved;
      } catch {
        // Missing, evicted or malformed files are cache misses.
      }
    }
    if (!current()) return;
    const age = cached ? now() - cached.saved : Infinity;
    if (age < 0 || age > MAX_AGE_MS) cached = undefined;
    if (cached) {
      recent = cached;
      display(cached.data);
      const ttl = cached.data.pending || !cached.data.total ? 15_000 : FRESH_MS;
      if (!force && !version?.dirty && age < ttl) return;
    }

    let request = inflight.get(key);
    if (!request) {
      request = readCollection(fetchPage, current, cached ? undefined : display).then(async (data) => {
        if (!data || !current()) return;
        if (!complete(data, scope.chainId)) throw Error('Incomplete collection');
        const snapshot = { key, saved: now(), data };
        recent = snapshot;
        try {
          await storage.write(key, JSON.stringify(snapshot));
        } catch {
          // A full disk should not prevent viewing a successful response.
        }
        return current() ? data : undefined;
      });
      inflight.set(key, request);
    }
    try {
      const data = await request;
      if (data && current()) {
        if (version) version.dirty = false;
        display(data);
      }
    } finally {
      if (inflight.get(key) === request) inflight.delete(key);
    }
  }
  return { load, invalidate };
}
