export function metaMaskLink(raw: string) {
  const url = new URL(raw);
  const scheme = url.protocol === 'metamask:' && url.hostname === 'connect' && url.pathname === '/mwp';
  const universal =
    url.protocol === 'https:' && url.hostname === 'metamask.app.link' && url.pathname === '/connect/mwp';
  if ((!scheme && !universal) || url.username || url.password || url.port || url.hash)
    throw Error('Unexpected wallet link.');
  const payload = url.searchParams.get('p');
  const id = url.searchParams.get('id');
  if (!!payload === !!id) throw Error('Expected a connection request or an existing session.');
  return 'metamask://connect/mwp' + url.search;
}

// Connect EVM 2.1.1 resumes the first MWP session even if MetaMask forgot it.
// Clear SDK state on logout or failed pairing, never on a normal login or restore.
export async function resetPairing(store: {
  getItem(key: string): Promise<string | null>;
  multiRemove(keys: string[]): Promise<void>;
}) {
  const index = 'sessions:master-list';
  const raw = await store.getItem(index);
  let ids: unknown;
  try {
    ids = JSON.parse(raw ?? '[]');
  } catch {
    ids = [];
  }
  const sessions = Array.isArray(ids) ? ids.filter((id) => typeof id === 'string' && id.length > 0) : [];
  await store.multiRemove([
    index,
    ...sessions.map((id) => 'session:' + id),
    'pending_session_request',
    'multichain-transport',
    'cache_wallet_getSession',
    'cache_eth_accounts',
    'cache_eth_chainId',
  ]);
}

// Only an expired transport request may offer a new challenge. A wallet
// rejection, cancellation or server failure must end the attempt.
export async function signWithRecovery<T>(
  sign: () => Promise<T>,
  askToRetry: () => Promise<void>,
  reconnect: () => Promise<void>,
): Promise<T> {
  try {
    return await sign();
  } catch (error) {
    if (!(error instanceof Error) || !/transport request timed out/i.test(error.message)) throw error;
    await askToRetry();
    await reconnect();
    return sign();
  }
}
