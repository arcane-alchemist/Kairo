import type { CollectibleItem, KairoEvent } from './types';

export function eventState(event: Pick<KairoEvent, 'startsAt' | 'endsAt'>, now = Date.now() / 1000) {
  if (event.endsAt < now) return 'Past event';
  if (event.startsAt <= now) return 'Happening now';
  return 'Upcoming';
}

export function isPublicPastEvent(event: KairoEvent, now = Date.now() / 1000) {
  return event.listed !== false && event.approval !== 'pending' && event.approval !== 'rejected' && eventState(event, now) === 'Past event';
}

export function matchesEvent(
  event: KairoEvent,
  { search = '', category = 'All events', date = '', role = '', period = 'active' }: { search?: string; category?: string; date?: string; role?: string; period?: string } = {},
  now = Date.now() / 1000
) {
  return (
    (period === 'all' || event.endsAt >= now) &&
    (category === 'All events' || event.category === category) &&
    (!role || (event.roles || ['Attendee']).includes(role)) &&
    (!date || new Date(event.startsAt * 1000).toLocaleDateString('en-CA') === date) &&
    `${event.title} ${event.campus || ''} ${event.club} ${event.organizer} ${event.category} ${(event.roles || ['Attendee']).join(' ')} ${new Date(event.startsAt * 1000).toLocaleDateString()}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );
}

export function profileStats(items: CollectibleItem[]) {
  const verified = items.filter(item => item.attendanceVerified);
  return {
    participations: verified.length,
    events: new Set(verified.map(item => item.groupId || item.id)).size,
    roles: [...new Set(verified.map(item => item.role))],
    organizations: [...new Set(verified.map(item => item.club))],
  };
}

export function filterCollection(
  items: CollectibleItem[],
  { search = '', year = '', role = '', organization = '', sort = 'newest' }: { search?: string; year?: string; role?: string; organization?: string; sort?: string } = {}
) {
  return items
    .filter(
      item =>
        `${item.title} ${item.club} ${item.role} ${item.tokenId}`.toLowerCase().includes(search.toLowerCase()) &&
        (!year || (item.startsAt && String(new Date(item.startsAt * 1000).getFullYear()) === year)) &&
        (!role || item.role === role) &&
        (!organization || item.club === organization)
    )
    .sort((a, b) =>
      sort === 'name'
        ? a.title.localeCompare(b.title)
        : (sort === 'oldest' ? 1 : -1) * ((a.issuedAt || a.startsAt || 0) - (b.issuedAt || b.startsAt || 0))
    );
}

export function groupCollection<T extends { id: number; groupId?: string | null }>(items: T[]) {
  const events = new Map<string, { event: T; badges: T[] }>();
  for (const item of items) {
    const key = String(item.groupId || item.id);
    if (!events.has(key)) events.set(key, { event: item, badges: [] });
    events.get(key)!.badges.push(item);
  }
  return [...events.values()];
}

export function formatDate(seconds: number | null | undefined) {
  if (!seconds) return 'Date unavailable';
  return new Date(seconds * 1000).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatTime(seconds: number | null | undefined) {
  if (!seconds) return '';
  return new Date(seconds * 1000).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

export function shortAddress(value: string | null | undefined) {
  if (!value) return '';
  return `${value.slice(0, 6)}…${value.slice(-4)}`;
}

export function collectionMilestones(items: CollectibleItem[]) {
  const owned = items.filter(item => item.ownershipVerified && item.contractAddress);
  const tokens = new Set(owned.map(item => item.contractAddress!.toLowerCase() + ':' + item.tokenId));
  const count = tokens.size;
  return { count, unlocked: [1, 5, 10, 25].filter(n => count >= n) };
}
