import * as SecureStore from 'expo-secure-store';
import type {
  ClaimRecord,
  KairoConfig,
  KairoEvent,
  KairoSession,
  NfcSessionState,
  OrganizerDashboard,
  PoapRequestRow,
  PublicationRow,
  QrSessionState,
  WalletCollectionResponse,
} from './types';

export const API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_URL || 'https://kairo.aakritigupta7227.workers.dev'
).replace(/\/+$/, '');
const API_ORIGIN = (() => {
  try {
    return new URL(API_BASE_URL).origin;
  } catch {
    return 'https://kairo.aakritigupta7227.workers.dev';
  }
})();

// Older Workers issue a short-lived HttpOnly session. Android owns that cookie.
const COOKIE_SESSION = 'http-only';
const SESSION_KEY = 'kairo_device_session';

export class KairoApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, message: string, code = 'REQUEST_FAILED') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

let generation = 0;
let access: { token: string; expires: number } | undefined;
let refreshing: Promise<string | null> | undefined;

function resetAccess() {
  generation++;
  access = undefined;
  refreshing = undefined;
}

async function restoreAccess(version: number) {
  const refreshToken = await SecureStore.getItemAsync(SESSION_KEY);
  if (!refreshToken || refreshToken === COOKIE_SESSION) return refreshToken;
  const started = Date.now();
  const result = await apiRequest<{ accessToken: string }>('/auth/refresh', { body: { refreshToken } });
  if (generation !== version) throw new Error('Session changed.');
  access = { token: result.accessToken, expires: started + 540000 };
  return access.token;
}

function getAccess() {
  if (access && Date.now() < access.expires) return access.token;
  const version = generation;
  refreshing ??= restoreAccess(version).finally(() => {
    if (generation === version) refreshing = undefined;
  });
  return refreshing;
}

// A failed DNS lookup happens before a connection is made. Never replay a claim,
// wallet signature or refresh after an ambiguous timeout or transport failure.
function lookupFailed(error: unknown) {
  return /UnknownHostException|unable to resolve host|ENOTFOUND|EAI_AGAIN|getaddrinfo/i.test(String(error));
}

async function fetchKairo(path: string, options: RequestInit) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fetch(API_BASE_URL + '/api' + path, options);
    } catch (error) {
      const dns = lookupFailed(error);
      const safe =
        options.method === 'GET' ||
        path === '/auth/challenge' ||
        (dns && ['/auth/verify', '/auth/refresh'].includes(path));
      if (!safe || options.signal?.aborted || attempt >= 2 || (!dns && !(error instanceof TypeError)))
        throw error;
      await new Promise((resolve) => setTimeout(resolve, (attempt === 0 ? 400 : 1400) + Math.random() * 200));
    }
  }
}

export async function apiRequest<T = unknown>(
  path: string,
  options: { method?: 'GET' | 'POST' | 'DELETE'; body?: unknown; timeoutMs?: number } = {},
): Promise<T> {
  const method = options.method || (options.body !== undefined ? 'POST' : 'GET');
  const anonymous =
    path === '/events' || path === '/config' || (path.startsWith('/auth/') && path !== '/auth/me');
  const token = anonymous ? null : await getAccess();
  if (!token && path === '/auth/me') throw new KairoApiError(401, 'Sign in to Kairo.');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 20000);

  try {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      Origin: API_ORIGIN,
    };
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (token && token !== COOKIE_SESSION) headers.Authorization = 'Bearer ' + token;

    const res = await fetchKairo(path, {
      method,
      credentials:
        token === COOKIE_SESSION || path === '/auth/verify' || path === '/auth/logout' ? 'include' : 'omit',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });

    const text = await res.text();
    let payload: any = null;
    try {
      payload = text ? JSON.parse(text) : {};
    } catch {
      payload = null;
    }

    if (!res.ok) {
      if (res.status === 429)
        throw new KairoApiError(
          429,
          'Too many requests on this network. Wait a minute before retrying or switch to mobile data.',
        );
      if (res.status === 401 && token === access?.token) access = undefined;
      throw new KairoApiError(
        res.status,
        payload?.error || `Request failed (${res.status})`,
        payload?.code || 'REQUEST_FAILED',
      );
    }

    if (payload === null) {
      throw new KairoApiError(502, 'Kairo returned an unexpected response.');
    }

    return payload as T;
  } catch (err: any) {
    if (err instanceof KairoApiError) throw err;
    if (err?.name === 'AbortError') {
      throw new KairoApiError(408, 'The request timed out. Check your connection and try again.', 'TIMEOUT');
    }
    if (lookupFailed(err))
      throw new KairoApiError(
        0,
        'Your network can’t find Kairo. Switch between Wi-Fi and mobile data, then try again.',
        'DNS_ERROR',
      );
    throw new KairoApiError(0, 'Couldn’t reach Kairo. Check your connection and try again.', 'NETWORK_ERROR');
  } finally {
    clearTimeout(timeout);
  }
}

export const kairoApi = {
  getConfig: () => apiRequest<KairoConfig>('/config'),
  getHealth: () => apiRequest<any>('/health'),
  getEvents: () => apiRequest<KairoEvent[]>('/events'),
  getEvent: (id: number) => apiRequest<KairoEvent>(`/events/${id}`),

  authChallenge: (wallet: string) =>
    apiRequest<{ id: string; message: string }>('/auth/challenge', { body: { wallet, mobile: true } }),
  authVerify: async (id: string, signature: string, wallet: string) => {
    const result = await apiRequest<{ wallet: string; refreshToken?: string }>('/auth/verify', {
      body: { id, signature },
    });
    if (result.wallet.toLowerCase() !== wallet.toLowerCase()) {
      throw new Error('Kairo could not confirm this device. Check the mobile API version.');
    }
    await SecureStore.setItemAsync(SESSION_KEY, result.refreshToken ?? COOKIE_SESSION);
    resetAccess();
  },
  authMe: () => apiRequest<KairoSession>('/auth/me'),
  authLogout: async () => {
    const refreshToken = await SecureStore.getItemAsync(SESSION_KEY);
    await SecureStore.deleteItemAsync(SESSION_KEY);
    resetAccess();
    if (refreshToken === COOKIE_SESSION) await apiRequest('/auth/logout', { body: {} }).catch(() => {});
    else if (refreshToken) await apiRequest('/auth/revoke', { body: { refreshToken } }).catch(() => {});
  },

  uploadArtwork: (input: {
    name: string;
    description: string;
    role?: string;
    image?: string;
    video?: string;
  }) =>
    apiRequest<{ image: string; uri: string; animationUrl?: string }>('/artwork', {
      body: input,
      timeoutMs: 45000,
    }),

  getOrganizerEvents: (page = 0) =>
    apiRequest<{ events: KairoEvent[]; hasMore: boolean; publications: PublicationRow[] }>(
      `/organizer/events?page=${page}`,
    ),
  publishEvent: (payload: Record<string, unknown>) =>
    apiRequest<{ id: string; status: string }>('/organizer/events', { body: payload }),
  getPublication: (id: string) =>
    apiRequest<{
      id: string;
      status: string;
      txHash: string | null;
      error: string | null;
      events: { id: number; roles: string }[];
    }>(`/publications/${id}`),
  moderateEvent: (namespace: 'organizer' | 'admin', id: number, payload: Record<string, unknown>) =>
    apiRequest<{ status: string }>(`/${namespace}/events/${id}`, { body: payload }),

  getAdminEvents: (page = 0) =>
    apiRequest<{ events: KairoEvent[]; hasMore: boolean; publications: PublicationRow[] }>(
      `/admin/events?page=${page}`,
    ),
  getAdminAudit: (page = 0) => apiRequest<{ rows: any[]; hasMore: boolean }>(`/admin/audit?page=${page}`),
  getAdminSystem: () => apiRequest<any>('/admin/system'),

  getEventDashboard: (id: number) => apiRequest<OrganizerDashboard>(`/events/${id}/dashboard`),
  getEventTransactions: (id: number, page = 0) =>
    apiRequest<{ rows: any[]; hasMore: boolean }>(`/events/${id}/transactions?page=${page}`),
  getEventLinks: (id: number, page = 0) =>
    apiRequest<{ rows: any[]; hasMore: boolean }>(`/events/${id}/links?page=${page}`),
  issueEventLinks: (id: number, csvText: string) =>
    apiRequest<{ links: { email: string; role: string; link: string }[]; merged: number }>(
      `/events/${id}/links`,
      { body: { csv: csvText } },
    ),
  linkAction: (linkId: string, action: 'revoke' | 'regenerate' | 'delete-email') =>
    apiRequest<{ link?: string; revoked?: boolean; deleted?: boolean }>(`/links/${linkId}/${action}`, {
      body: {},
    }),
  deleteEventEmails: (id: number) =>
    apiRequest<{ deleted: boolean }>(`/events/${id}/delete-emails`, { body: {} }),

  redeemToken: (token: string) =>
    apiRequest<{ event: KairoEvent; state: string }>('/redeem', { body: { token } }),
  redeemClaim: (token: string) =>
    apiRequest<{ ticket: string; wallet: string; status: string }>('/redeem/claim', {
      body: { permanentConsent: true, token },
    }),

  claimEvent: (
    id: number,
    payload: { permanentConsent: true; publicLink?: boolean; qr?: string; nfcChallenge?: string },
  ) =>
    apiRequest<{ ticket: string; wallet: string; status: string }>(`/events/${id}/claim`, { body: payload }),
  getClaim: (ticketId: string) => apiRequest<ClaimRecord>(`/claims/${ticketId}`),
  retryClaim: (ticketId: string) => apiRequest<{ status: string }>(`/claims/${ticketId}/retry`, { body: {} }),

  getMyRequests: (page = 0) =>
    apiRequest<{ rows: PoapRequestRow[]; hasMore: boolean }>(`/my/requests?page=${page}`),
  getEventRequests: (id: number, page = 0, mine = false) =>
    apiRequest<{ rows: PoapRequestRow[]; hasMore: boolean }>(
      `/events/${id}/requests?page=${page}${mine ? '&mine=1' : ''}`,
    ),
  reviewPoapRequest: (eventId: number, requestId: string, decision: 'accept' | 'reject') =>
    apiRequest<{ status: string }>(`/admin/events/${eventId}/requests/${requestId}/${decision}`, {
      body: {},
    }),
  directAdminMint: (eventId: number, wallet: string) =>
    apiRequest<{ ticket: string; wallet: string; status: string }>(`/admin/events/${eventId}/mint`, {
      body: { wallet },
    }),

  getWalletCollection: (wallet: string, cursor = 1) =>
    apiRequest<WalletCollectionResponse>(
      `/wallet-collection?wallet=${encodeURIComponent(wallet)}&cursor=${cursor}`,
    ),

  // Rotating QR Attendance Sessions
  startQrSession: (eventId: number, options: { rotationSeconds?: number; durationSeconds?: number } = {}) =>
    apiRequest<QrSessionState>(`/events/${eventId}/qr/session`, { body: options }),
  getQrSession: (eventId: number) => apiRequest<QrSessionState>(`/events/${eventId}/qr/session`),
  stopQrSession: (eventId: number) =>
    apiRequest<{ active: boolean }>(`/events/${eventId}/qr/session/stop`, { body: {} }),
  getEventQr: (eventId: number) =>
    apiRequest<{ token: string; expiresAt: number; sessionId?: string; rotationSeconds?: number }>(
      `/events/${eventId}/qr`,
    ),

  // NFC Attendance Sessions
  startNfcSession: (eventId: number, options: { durationSeconds?: number } = {}) =>
    apiRequest<NfcSessionState>(`/events/${eventId}/nfc/session`, { body: options }),
  getNfcSession: (eventId: number) => apiRequest<NfcSessionState>(`/events/${eventId}/nfc/session`),
  rotateNfcChallenge: (eventId: number) =>
    apiRequest<NfcSessionState>(`/events/${eventId}/nfc/challenge`, { body: {} }),
  stopNfcSession: (eventId: number) =>
    apiRequest<{ active: boolean }>(`/events/${eventId}/nfc/session/stop`, { body: {} }),
};
