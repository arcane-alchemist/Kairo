import { metaMaskLink } from './wallet-link';
import { privy } from './privy';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { createEVMClient } from '@metamask/connect-evm';
import { getAddress, hexlify, toUtf8Bytes } from 'ethers';
import { API_BASE_URL, kairoApi, KairoApiError } from './api';
import type { KairoConfig, KairoEvent, KairoSession } from './types';
import { COLORS, FONTS, RADIUS, SPACING } from '../theme/tokens';

const SEPOLIA_HEX = '0xaa36a7';
const SEPOLIA_ID = 11155111;

interface WalletProviderHandle {
  request: (args: { method: string; params?: unknown[] | Record<string, unknown> }) => Promise<any>;
  disconnect: () => Promise<void>;
}

interface KairoContextValue {
  config: KairoConfig | null;
  events: KairoEvent[];
  session: KairoSession | null;
  connectedWallet: string;
  activeChain: string;
  loadingInitial: boolean;
  walletBusy: boolean;
  apiError: string;
  refreshAll: () => Promise<void>;
  connectMetaMask: () => Promise<string>;
  walletStep: string;
  walletAction: { label: string; run: () => void } | null;
  cancelConnection: () => void;
  completePrivyAuth: (wallet: string) => Promise<void>;
  disconnectWallet: () => Promise<void>;
  switchToSepolia: () => Promise<void>;
  addNftToMetaMask: (contractAddress: string, tokenId: string) => Promise<void>;
  showToast: (message: string) => void;
}

const KairoContext = createContext<KairoContextValue | null>(null);

export function useKairo() {
  const ctx = useContext(KairoContext);
  if (!ctx) throw new Error('useKairo must be used inside KairoProvider');
  return ctx;
}

export function KairoProvider({ children }: { children: React.ReactNode }) {
  const [config, setConfig] = useState<KairoConfig | null>(null);
  const [events, setEvents] = useState<KairoEvent[]>([]);
  const [session, setSession] = useState<KairoSession | null>(null);
  const [connectedWallet, setConnectedWallet] = useState('');
  const [activeChain, setActiveChain] = useState('');
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [walletBusy, setWalletBusy] = useState(false);
  const [apiError, setApiError] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const authRevision = useRef(0);

  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [walletAction, setWalletAction] = useState<KairoContextValue['walletAction']>(null);
  const [walletStep, setWalletStep] = useState('');
  const cancelRequest = useRef<null | (() => void)>(null);
  const mmHandle = useRef<WalletProviderHandle | null>(null);

  const showToast = useCallback((message: string) => {
    setToastMsg(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(''), 3500);
  }, []);

  const refreshAll = useCallback(async () => {
    const revision = authRevision.current;
    try {
      const [cfgRes, eventsRes, account] = await Promise.allSettled([
        kairoApi.getConfig(),
        kairoApi.getEvents(),
        kairoApi.authMe(),
      ]);
      if (cfgRes.status === 'fulfilled') setConfig(cfgRes.value);
      if (eventsRes.status === 'fulfilled') {
        setEvents(eventsRes.value);
        setApiError('');
      } else {
        setApiError(eventsRes.reason?.message || 'Could not reach Kairo.');
      }
      if (revision !== authRevision.current) return;
      if (
        account.status === 'rejected' &&
        !(account.reason instanceof KairoApiError && account.reason.status === 401)
      ) {
        setApiError('Couldn’t check your session. Pull down to retry.');
        return;
      }
      const me = account.status === 'fulfilled' ? account.value : null;
      if (me?.wallet) {
        setSession(me);
        setConnectedWallet(getAddress(me.wallet));
        setActiveChain(SEPOLIA_HEX);
      } else {
        setSession(null);
        setConnectedWallet('');
        setActiveChain('');
      }
    } finally {
      setLoadingInitial(false);
    }
  }, []);

  useEffect(() => {
    void refreshAll();
    const interval = setInterval(() => {
      if (AppState.currentState === 'active') {
        kairoApi
          .getEvents()
          .then((data) => {
            setEvents(data);
            setApiError('');
          })
          .catch(() => {});
      }
    }, 15000);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && !cancelRequest.current) void refreshAll();
    });
    return () => {
      subscription.remove();
      clearInterval(interval);
    };
  }, [refreshAll]);

  const ensureSepolia = useCallback(
    async (provider: WalletProviderHandle) => {
      const currentChain = await provider.request({ method: 'eth_chainId' });
      setActiveChain(String(currentChain || ''));
      if (String(currentChain).toLowerCase() === SEPOLIA_HEX) return;
      try {
        await provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: SEPOLIA_HEX }] });
      } catch (err: any) {
        if (Number(err?.code ?? err?.data?.originalError?.code) !== 4902) throw err;
        await provider.request({
          method: 'wallet_addEthereumChain',
          params: [
            {
              chainId: SEPOLIA_HEX,
              chainName: config?.chainName || 'Sepolia',
              nativeCurrency: { name: 'Sepolia Ether', symbol: 'ETH', decimals: 18 },
              rpcUrls: [config?.publicRpcUrl || 'https://ethereum-sepolia-rpc.publicnode.com'],
              blockExplorerUrls: [config?.explorerUrl || 'https://sepolia.etherscan.io'],
            },
          ],
        });
        await provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: SEPOLIA_HEX }] });
      }
      const after = await provider.request({ method: 'eth_chainId' });
      setActiveChain(String(after || ''));
      if (String(after).toLowerCase() !== SEPOLIA_HEX) {
        throw new Error(`Switch to ${config?.chainName || 'Sepolia'} in MetaMask to continue.`);
      }
    },
    [config],
  );

  const createMobileClient = useCallback(
    (onError: (error: Error) => void) => {
      let active = true;
      let report = onError;
      let pendingSignature = false;
      const open = async (uri: string) => {
        if (!active) return;
        try {
          const link = metaMaskLink(uri);
          if (pendingSignature && new URL(link).searchParams.has('id')) {
            // Keep this SDK session link in memory only. Reopening it does not issue another personal_sign.
            setWalletAction({
              label: 'Reopen MetaMask request',
              run: () => {
                if (active && pendingSignature)
                  void privy.openMetaMask(link).catch(() => report(new Error('Unlock MetaMask and retry.')));
              },
            });
          }
          await privy.openMetaMask(link);
        } catch {
          report(new Error('Couldn’t open the MetaMask request. Unlock MetaMask, then retry.'));
        }
      };
      const client = createEVMClient({
        dapp: {
          name: 'Kairo',
          url: API_BASE_URL,
          iconUrl: `${API_BASE_URL}/favicon.svg`,
          nativeScheme: 'kairo://wallet-return',
        },
        api: {
          supportedNetworks: {
            [SEPOLIA_HEX]: config?.publicRpcUrl || 'https://ethereum-sepolia-rpc.publicnode.com',
          },
        },
        // The SDK routes preferExtension:false to its modal transport even on Android.
        ui: { showInstallModal: false },
        analytics: { enabled: false },
        skipAutoAnnounce: true,
        mobile: {
          useDeeplink: true,
          preferredOpenLink: open,
        },
      });
      return {
        client,
        signing: (pending: boolean) => {
          pendingSignature = pending;
        },
        onFailure: (handler: (error: Error) => void) => {
          report = handler;
        },
        stop: () => {
          active = false;
        },
      };
    },
    [config?.publicRpcUrl],
  );

  // Prepare the transport while login is visible. Only a user tap can request accounts.
  const prepared = useRef<ReturnType<typeof createMobileClient> | null>(null);
  useEffect(() => {
    if (loadingInitial || session || walletBusy || mmHandle.current) return;
    const mobile = createMobileClient(() => {});
    prepared.current = mobile;
    void mobile.client.catch(() => {
      if (prepared.current === mobile) {
        prepared.current = null;
        mobile.stop();
      }
    });
    return () => {
      if (prepared.current !== mobile) return;
      prepared.current = null;
      mobile.stop();
      void mobile.client.then((client) => client.disconnect()).catch(() => {});
    };
  }, [createMobileClient, loadingInitial, session, walletBusy]);

  const getOrCreateMetaMask = useCallback(async (): Promise<WalletProviderHandle> => {
    if (mmHandle.current) return mmHandle.current;
    const mobile = createMobileClient((error) => showToast(error.message));
    const client = await mobile.client;
    const provider = client.getProvider();
    const handle: WalletProviderHandle = {
      request: (args) => provider.request(args as any),
      disconnect: () => {
        mobile.stop();
        return client.disconnect();
      },
    };
    mmHandle.current = handle;
    return handle;
  }, [createMobileClient, showToast]);

  const connectMetaMask = useCallback(async (): Promise<string> => {
    if (walletBusy || cancelRequest.current) throw new Error('A wallet request is already open.');
    setWalletBusy(true);
    setWalletStep('Connecting to MetaMask…');
    let fail!: (error: Error) => void;
    const failure = new Promise<never>((_, reject) => {
      fail = reject;
    });
    cancelRequest.current = () => fail(new Error('Connection cancelled. You can retry.'));
    const mobile = prepared.current ?? createMobileClient(fail);
    prepared.current = null;
    mobile.onFailure(fail);
    const timeout = () =>
      setTimeout(() => fail(new Error('MetaMask did not respond. Unlock it, then retry.')), 90000);
    let timer = timeout();
    let connected = false;
    try {
      const client = await Promise.race([mobile.client, failure]);
      setWalletStep('Approve the connection in MetaMask');
      const result = await Promise.race([
        client.connect({ chainIds: [SEPOLIA_HEX], forceRequest: true }),
        failure,
      ]);
      const accounts = result?.accounts || [];
      if (!Array.isArray(accounts) || accounts.length !== 1) {
        throw new Error('Select exactly one account in MetaMask for this Kairo session.');
      }

      const wallet = getAddress(accounts[0]);
      const provider = client.getProvider();
      const handle: WalletProviderHandle = {
        request: (args) => provider.request(args as any),
        disconnect: () => {
          mobile.stop();
          return client.disconnect();
        },
      };
      setWalletStep('Checking Sepolia…');
      const [challenge] = await Promise.race([
        Promise.all([kairoApi.authChallenge(wallet), ensureSepolia(handle)]),
        failure,
      ]);
      // A return intent can arrive after the connected event. Let the user initiate
      // signing from the foreground so that a late return cannot hide the prompt.
      clearTimeout(timer);
      timer = timeout();
      setWalletStep('Wallet connected. Sign a message to finish. No gas required.');
      let continued = false;
      await Promise.race([
        new Promise<void>((resolve) => {
          setWalletAction({
            label: 'Sign message in MetaMask',
            run: () => {
              if (continued || !cancelRequest.current) return;
              continued = true;
              setWalletAction(null);
              resolve();
            },
          });
        }),
        failure,
      ]);
      clearTimeout(timer);
      timer = timeout();
      mobile.signing(true);
      setWalletStep('Approve the login message in MetaMask');
      const signature = await Promise.race([
        handle.request({
          method: 'personal_sign',
          params: [hexlify(toUtf8Bytes(challenge.message)), wallet],
        }),
        failure,
      ]);
      clearTimeout(timer);
      cancelRequest.current = null;
      mobile.signing(false);
      setWalletAction(null);
      setWalletStep('Verifying signature…');
      await kairoApi.authVerify(challenge.id, String(signature), wallet);
      const me = await kairoApi.authMe();
      if (!me?.wallet || me.wallet.toLowerCase() !== wallet.toLowerCase()) {
        await kairoApi.authLogout().catch(() => {});
        throw new Error('Sign-in does not match the approved MetaMask account.');
      }

      authRevision.current++;
      connected = true;
      mmHandle.current = handle;
      setConnectedWallet(wallet);
      setActiveChain(SEPOLIA_HEX);
      setSession(me);
      showToast('Wallet connected on Sepolia');
      return wallet;
    } catch (err: any) {
      if (err?.code === 4001 || err?.code === 'ACTION_REJECTED') {
        throw new Error('Request cancelled in MetaMask. You can try again.');
      }
      throw err instanceof Error ? err : new Error('Could not connect MetaMask.');
    } finally {
      clearTimeout(timer);
      cancelRequest.current = null;
      mobile.signing(false);
      setWalletAction(null);
      if (!connected) {
        mobile.stop();
        void mobile.client.then((client) => client.disconnect()).catch(() => {});
      }
      setWalletStep('');
      setWalletBusy(false);
    }
  }, [walletBusy, createMobileClient, ensureSepolia, showToast]);

  const completePrivyAuth = useCallback(
    async (wallet: string) => {
      const normalized = getAddress(wallet);
      const me = await kairoApi.authMe();
      if (!me?.wallet || me.wallet.toLowerCase() !== normalized.toLowerCase()) {
        throw new Error('Privy session could not be verified with Kairo.');
      }
      authRevision.current++;
      setConnectedWallet(normalized);
      setActiveChain(SEPOLIA_HEX);
      setSession(me);

      showToast('Signed in via Privy');
    },
    [showToast],
  );

  const disconnectWallet = useCallback(async () => {
    setWalletBusy(true);
    try {
      await kairoApi.authLogout();
      await privy.logout().catch(() => {});
      authRevision.current++;
      await mmHandle.current?.disconnect().catch(() => {});
      mmHandle.current = null;
      setSession(null);
      setConnectedWallet('');
      setActiveChain('');
      showToast('Signed out');
    } finally {
      setWalletBusy(false);
    }
  }, [showToast]);

  const switchToSepolia = useCallback(async () => {
    const handle = await getOrCreateMetaMask();
    await ensureSepolia(handle);
    showToast('Switched to Sepolia');
  }, [getOrCreateMetaMask, ensureSepolia, showToast]);

  const addNftToMetaMask = useCallback(
    async (contractAddress: string, tokenId: string) => {
      const address = getAddress(contractAddress);
      if (!session?.wallet) throw new Error('Sign in with the wallet that owns this badge.');
      const handle = await getOrCreateMetaMask();
      const current = await handle.request({ method: 'eth_accounts' });
      if (!Array.isArray(current) || !current.length) {
        await handle.request({ method: 'eth_requestAccounts' });
      }
      await ensureSepolia(handle);
      const accounts = await handle.request({ method: 'eth_accounts' });
      if (
        !Array.isArray(accounts) ||
        accounts.length !== 1 ||
        accounts[0].toLowerCase() !== session.wallet.toLowerCase()
      ) {
        throw new Error('Select the receiving wallet in MetaMask to import this badge.');
      }
      const added = await handle.request({
        method: 'wallet_watchAsset',
        params: {
          type: 'ERC721',
          options: { address, tokenId },
        },
      });
      showToast(added ? 'POAP added to MetaMask.' : 'Import cancelled. Your POAP is still in your wallet.');
    },
    [ensureSepolia, getOrCreateMetaMask, session, showToast],
  );

  return (
    <KairoContext.Provider
      value={{
        config,
        events,
        session,
        connectedWallet,
        activeChain,
        loadingInitial,
        walletBusy,
        apiError,
        refreshAll,
        connectMetaMask,
        walletStep,
        walletAction,
        cancelConnection: () => cancelRequest.current?.(),
        completePrivyAuth,
        disconnectWallet,
        switchToSepolia,
        addNftToMetaMask,
        showToast,
      }}
    >
      {children}
      {toastMsg ? (
        <View pointerEvents="none" style={styles.toastWrap}>
          <View style={styles.toast}>
            <Text style={styles.toastText}>{toastMsg}</Text>
          </View>
        </View>
      ) : null}
    </KairoContext.Provider>
  );
}

export const SEPOLIA_CHAIN_ID = SEPOLIA_ID;

const styles = StyleSheet.create({
  toastWrap: {
    position: 'absolute',
    bottom: 88,
    left: SPACING.lg,
    right: SPACING.lg,
    alignItems: 'center',
    zIndex: 100,
  },
  toast: {
    backgroundColor: COLORS.ink,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.bg,
    maxWidth: 420,
  },
  toastText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 13,
    color: COLORS.paper,
    textAlign: 'center',
  },
});
