import type { CollectibleItem } from './types';

export function badgeKey(item: CollectibleItem) {
  return (item.contractAddress || '').toLowerCase() + ':' + item.tokenId;
}

// A round visits each collectible once. Avoid an immediate repeat between rounds.
export function drawBadge(items: CollectibleItem[], history: string[], random = Math.random) {
  if (!items.length) return null;
  const remaining = items.filter((item) => !history.includes(badgeKey(item)));
  const previous = history[history.length - 1];
  const pool = remaining.length ? remaining : items.filter((item) => badgeKey(item) !== previous);
  const item = pool[Math.floor(random() * pool.length)] || items[0];
  return { item, history: [...(remaining.length ? history : []), badgeKey(item)] };
}

export function turnTarget(start: number, dx: number, vx: number) {
  const steps = dx / 150 + vx * 0.14;
  return start + (Math.abs(steps) >= 0.35 ? Math.sign(steps) : 0);
}

export function readStars(value: string | null): string[] {
  if (!value) return [];
  const keys: unknown = JSON.parse(value);
  if (!Array.isArray(keys) || !keys.every((key) => typeof key === 'string'))
    throw Error('Invalid saved stars');
  return [...new Set(keys)];
}

export function toggleStar(keys: string[], key: string) {
  return keys.includes(key) ? keys.filter((k) => k !== key) : [key, ...keys];
}

export function starredItems(items: CollectibleItem[], keys: string[]) {
  const available = new Map(items.map((item) => [badgeKey(item), item]));
  return keys.map((key) => available.get(key)).filter((item): item is CollectibleItem => !!item);
}
