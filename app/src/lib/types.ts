export interface WalletNetwork {
  chainId: string;
  chainName: string;
  nativeCurrency: { name: string; symbol: string; decimals: number };
  rpcUrls: string[];
  blockExplorerUrls: string[];
}

export interface KairoConfig {
  chainId: number;
  chainName: string;
  contractAddress: string;
  superAdminAddress: string;
  issuerAddress: string | null;
  publicRpcUrl: string;
  explorerUrl: string;
  mediaBaseUrl: string;
  categories: string[];
  emailRetentionDays: number;
  eventsPerDay: number;
  qrRotationSeconds?: number;
  walletNetwork: WalletNetwork;
}

export interface KairoSession {
  wallet: string;
  admin: boolean;
  superAdmin: boolean;
  adminUnavailable: boolean;
}

export interface KairoEvent {
  id: number;
  groupId: string | null;
  title: string;
  description: string;
  club: string;
  category: string;
  campus: string;
  roles: string[];
  venue: string;
  image: string;
  uri: string;
  animationUrl: string | null;
  startsAt: number;
  endsAt: number;
  mintStartsAt: number;
  mintEndsAt: number;
  dropId: number;
  deleted: boolean;
  status: string;
  approval: 'pending' | 'approved' | 'rejected';
  approximateAttendees: number;
  verified: boolean;
  paused: boolean;
  listed: boolean;
  cap: number;
  organizer: string;
  remaining?: number;
  pendingRequests?: number;
}

export interface CollectibleItem extends Partial<KairoEvent> {
  id: number;
  tokenId: string;
  uri: string;
  title: string;
  description: string;
  image: string;
  animationUrl: string | null;
  role: string;
  club: string;
  organizer?: string;
  contractAddress?: string;
  claimMethod: string | null;
  attendanceVerified: boolean;
  issuedAt: number | null;
  transactionHash: string | null;
  history: { hash: string; created_at: number }[];
  ownershipVerified: boolean;
  metadataStatus: string;
}

export interface WalletCollectionResponse {
  items: CollectibleItem[];
  total: number;
  nextCursor: number | null;
  pending: number;
  chainId: number;
}

export interface ClaimRecord {
  contractAddress?: string | null;
  id: string;
  event_id: number;
  wallet: string;
  method: string;
  status: 'pending' | 'submitted' | 'confirmed' | 'failed';
  tx_hash: string | null;
  token_id: string | null;
  error: string | null;
  created_at: number;
}

export interface PoapRequestRow {
  id: string;
  event_id: number;
  wallet: string;
  status: 'pending' | 'accepted' | 'rejected';
  claim_id: string | null;
  mint_status?: string | null;
  token_id?: string | null;
  tx_hash?: string | null;
  error?: string | null;
  title?: string;
  role?: string;
  created_at: number;
}

export interface QrSessionState {
  active: boolean;
  sessionId?: string;
  rotationSeconds?: number;
  expiresAt?: number;
  slotExpiresAt?: number;
  token?: string;
}

export interface NfcSessionState {
  active: boolean;
  sessionId?: string;
  expiresAt?: number;
  challenge?: string;
  ndefUri?: string;
}

export interface OrganizerDashboard {
  claims: number;
  qrClaims: number;
  minted: number;
  pending: number;
  failed: number;
  linksIssued: number;
  linksUsed: number;
  event: KairoEvent;
  mintStartsAt: number;
  mintEndsAt: number;
  paused: boolean;
  capRemaining: number;
}

export interface PublicationRow {
  id: string;
  status: 'pending' | 'submitted' | 'live' | 'failed';
  tx_hash: string | null;
  error: string | null;
  details: {
    id: string;
    title: string;
    description: string;
    club: string;
    category: string;
    venue: string;
    campus: string;
    approximateAttendees: number;
    eventStartsAt: number;
    eventEndsAt: number;
    mintStartsAt: number;
    mintEndsAt: number;
    roleArtwork: { role: string; cap: number; image: string; uri: string; animationUrl?: string }[];
  };
}
