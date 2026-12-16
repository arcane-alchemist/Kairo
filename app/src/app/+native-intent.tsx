import { parseScan, attendanceId } from '../lib/scan';
import { API_BASE_URL } from '../lib/api';

export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  try {
    if (!path) return '/';
    if (path.includes('wallet-return')) return '/';
    const link = parseScan(path.startsWith('/') ? API_BASE_URL + path : path, API_BASE_URL);
    if (link?.kind === 'redeem') return `/redeem/${link.token}`;
    if (link?.kind === 'event') return `/event/${link.eventId}`;
    if (link?.kind === 'qr') return `/event/${link.eventId}?qr=${encodeURIComponent(link.qrToken)}`;
    const claimMatch = path.match(/claim\/([a-f0-9-]{36})\/(\d+)/);
    if (claimMatch) return `/claim/${claimMatch[1]}?eventId=${claimMatch[2]}`;
    const nfcMatch = path.match(/nfc\?c=([^&]+)/);
    if (nfcMatch) {
      const token = decodeURIComponent(nfcMatch[1]);
      if (attendanceId(token, 'nfc')) return `/scan-nfc?c=${encodeURIComponent(token)}`;
    }
    return '/';
  } catch {
    return '/';
  }
}
