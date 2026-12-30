import AsyncStorage from '@react-native-async-storage/async-storage';
import { metaMaskLink, resetPairing, signWithRecovery } from './wallet-link';
import { walletReady, reconnectWallet, onNextPublication } from './wallet-relay';
import { privy } from './privy';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, Platform, StyleSheet, Text, View } from 'react-native';
import { createEVMClient } from '@metamask/connect-evm';
import { getAddress, hexlify, toUtf8Bytes, verifyMessage } from 'ethers';
import { API_BASE_URL, kairoApi, KairoApiError, loadVerifiedSession, participantSession } from './api';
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

  const sessionWallet = session?.wallet;
  const needsRoles = session?.adminUnavailable;
  useEffect(() => {
    if (!sessionWallet || !needsRoles) return;
    const revision = authRevision.current;
    let active = true;
    void kairoApi.authMe().then((me) => {
      if (active && revision === authRevision.current && me.wallet.toLowerCase() === sessionWallet.toLowerCase())
        setSession(me);
    }).catch(() => {}); // Admin tools remain unavailable until the server confirms them.
    return () => { active = false; };
  }, [sessionWallet, needsRoles]);

  const refreshAll = useCallback(async () => {
    const revision = authRevision.current;
    // Public event discovery must not hold up restoring a wallet's cached POAPs.
    let sessionFailed = false;
    const discovery = kairoApi.getEvents().then(
      (rows) => {
        setEvents(rows);
        if (!sessionFailed) setApiError('');
      },
      (error) => {
        if (!sessionFailed) setApiError(error?.message || 'Could not reach Kairo.');
      },
    );
    try {
      const [cfgRes, account] = await Promise.allSettled([kairoApi.getConfig(), participantSession()]);
      if (cfgRes.status === 'fulfilled') setConfig(cfgRes.value);
      if (revision !== authRevision.current) return;
      if (
        account.status === 'rejected' &&
        !(account.reason instanceof KairoApiError && account.reason.status === 401)
      ) {
        sessionFailed = true;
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
      await discovery;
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
    (report: (error: Error) => void) => {
      let active = true;
      let phase: 'connect' | 'sign' | null = null;
      let latestLink = '';
      let fallback: ReturnType<typeof setTimeout> | undefined;
      let unsubscribe: (() => void) | undefined;
      let resume: ReturnType<typeof AppState.addEventListener> | undefined;
      let resumeTimer: ReturnType<typeof setTimeout> | undefined;
      let delayedLink = '';
      const clearHandoff = () => {
        clearTimeout(fallback);
        clearTimeout(resumeTimer);
        resume?.remove();
        unsubscribe?.();
        unsubscribe = undefined;
      };
      const open = async (uri: string, fromRelay = false) => {
        if (!active) return;
        try {
          const link = metaMaskLink(uri);
          const pending = phase;
          if (link === delayedLink && !fromRelay) return;
          if (pending === 'sign') {
            // Ignore a stale OS timer and use only the current session.
            if (!fromRelay && unsubscribe) return;
            if (latestLink === link) return;
            delayedLink = link;
          }
          if (pending) {
            latestLink = link;
            await walletReady(pending);
            if (!active || phase !== pending || latestLink !== link) return;
            console.info('[KairoWallet]', pending === 'connect' ? 'relay-ready' : 'signature-sent');
            if (pending === 'connect') setWalletStep('Approve the connection and sign in MetaMask.');
            // Recovery only if the OS handoff stalls. Never resend a signing request.
            clearTimeout(fallback);
            fallback = setTimeout(() => {
              if (!active || phase !== pending || latestLink !== link) return;
              setWalletAction({
                label: 'Open pending request in MetaMask',
                run: () => {
                  if (!active || phase !== pending || latestLink !== link) return;
                  void privy.openMetaMask(link).catch(() =>
                    report(new Error('Could not open MetaMask. Check that it is installed and unlocked.')),
                  );
                },
              });
            }, 15000);
          }
          if (pending === 'sign' && AppState.currentState !== 'active') {
            // Deliver the SDK link to the existing Android wallet activity as
            // soon as its request is published. A background activity launch
            // may be ignored, so also handle the next foreground transition.
            if (Platform.OS === 'android') {
              console.info('[KairoWallet]', 'handoff-background');
              void privy.openMetaMask(link).catch(() => {
                if (active && phase === pending && latestLink === link)
                  setWalletStep('Return to Kairo to resume the MetaMask request.');
              });
            }
            resume = AppState.addEventListener('change', state => {
              if (state !== 'active') return;
              resume?.remove();
              resumeTimer = setTimeout(() => {
                if (!active || phase !== 'sign' || latestLink !== link || AppState.currentState !== 'active') return;
                console.info('[KairoWallet]', 'resume-pending');
                void privy.openMetaMask(link).catch(() => report(new Error('Could not resume MetaMask.')));
              }, 1200);
            });
            return;
          }
          if (pending === 'sign') console.info('[KairoWallet]', 'handoff-active');
          await privy.openMetaMask(link);
        } catch {
          report(new Error('Couldn’t open the MetaMask request. Unlock MetaMask, then retry.'));
        }
      };
      const initialize = () =>
        createEVMClient({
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
            preferredOpenLink: (uri) => void open(uri),
          },
        });
      return {
        client: initialize(),
        setPhase: (next: typeof phase) => {
          clearHandoff();
          phase = next;
          if (next === 'sign') unsubscribe = onNextPublication(link => void open(link, true));
          latestLink = '';
        },
        allowWalletActions: () => { delayedLink = ''; },
        stop: () => {
          clearHandoff();
          active = false;
        },
      };
    },
    [config?.publicRpcUrl],
  );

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
    const started = Date.now();
    // Local timings only. Never log wallet addresses, deep links, signatures or SDK errors.
    let stage = 'start';
    const mark = (next: string) => {
      stage = next;
      console.info('[KairoWallet]', stage, Date.now() - started);
    };
    mark('start');
    setWalletStep('Connecting to MetaMask…');
    let fail!: (error: Error) => void;
    const failure = new Promise<never>((_, reject) => {
      fail = reject;
    });
    cancelRequest.current = () => fail(new Error('Connection cancelled. You can retry.'));
    const mobile = createMobileClient(fail);
    const timeout = () =>
      setTimeout(() => fail(new Error('MetaMask did not respond. Unlock it, then retry.')), 90000);
    let timer = timeout();
    let connected = false;
    try {
      setWalletStep('Preparing your sign-in…');
      const [client, prepared] = await Promise.race([
        Promise.all([mobile.client, Platform.OS === 'android' ? kairoApi.authChallenge() : undefined]),
        failure,
      ]);
      if (prepared) mark('challenge-ready');
      mark('client-ready');
      mobile.setPhase('connect');
      setWalletStep('Connecting to the MetaMask relay…');
      const result = await Promise.race([client.connect({ chainIds: [SEPOLIA_HEX] }), failure]);
      mobile.setPhase(null);
      setWalletAction(null);
      mark('approved');
      const accounts = result?.accounts || [];
      if (!Array.isArray(accounts) || accounts.length !== 1) {
        throw new Error('Select exactly one account in MetaMask for this Kairo session.');
      }

      const selectedAccount = accounts[0];
      const wallet = getAddress(selectedAccount);
      const provider = client.getProvider();
      const handle: WalletProviderHandle = {
        request: (args) => {
          if (args.method !== 'personal_sign') mobile.allowWalletActions();
          return provider.request(args as any);
        },
        disconnect: () => {
          mobile.stop();
          return client.disconnect();
        },
      };
      clearTimeout(timer);
      timer = timeout();
      let checkChain = result.chainId?.toLowerCase() !== SEPOLIA_HEX;
      let pendingChallenge = prepared;
      const sign = async () => {
        // Use the preloaded nonce once. A retry must ask for a fresh challenge.
        const challenge = pendingChallenge ?? await Promise.race([kairoApi.authChallenge(wallet), failure]);
        pendingChallenge = undefined;
        if (checkChain && !prepared) {
          await Promise.race([ensureSepolia(handle), failure]);
          checkChain = false;
        }
        // Publish as soon as the selected account and challenge are ready.
        clearTimeout(timer);
        timer = timeout();
        mark('request-signature');
        mobile.setPhase('sign');
        setWalletStep('Sign the login message in MetaMask. No gas required.');
        const signature = await Promise.race([
          handle.request({
            method: 'personal_sign',
            params: [hexlify(toUtf8Bytes(challenge.message)), selectedAccount],
          }),
          failure,
        ]);
        return { challenge, signature };
      };
      const { challenge, signature } = await signWithRecovery(
        sign,
        async () => {
          clearTimeout(timer);
          mobile.setPhase(null);
          mark('signature-timeout');
          setWalletStep('MetaMask didn’t return a signature. Your wallet is still paired.');
          await Promise.race([
            new Promise<void>((resolve) => {
              setWalletAction({ label: 'Retry signature', run: () => resolve() });
            }),
            failure,
          ]);
          setWalletAction(null);
        },
        async () => {
          setWalletStep('Reconnecting to MetaMask…');
          timer = timeout();
          await Promise.race([reconnectWallet(), failure]);
        },
      );
      clearTimeout(timer);
      mark('signed');
      if (verifyMessage(challenge.message, String(signature)) !== wallet)
        throw new Error('The signed account changed. Select the same account to sign in.');
      mobile.setPhase(null);
      setWalletAction(null);
      // Keep foreground refresh suspended until the new credentials are saved.
      cancelRequest.current = () => undefined;
      setWalletStep('Verifying signature…');
      await kairoApi.authVerify(challenge.id, String(signature), wallet);
      mark('verified');
      const me = await loadVerifiedSession(wallet);
      mark('session-loaded');

      authRevision.current++;
      connected = true;
      mmHandle.current = handle;
      setConnectedWallet(wallet);
      setActiveChain(checkChain ? result.chainId || '' : SEPOLIA_HEX);
      setSession(me);
      showToast('Signed in with MetaMask');
      return wallet;
    } catch (err: any) {
      const failureStage = stage;
      const kind = err instanceof KairoApiError ? 'http-' + err.status
        : /timeout|timed out|did not respond/i.test(err?.message ?? '') ? 'timeout' : 'wallet';
      mark('failed-' + kind);
      if (err?.code === 4001 || err?.code === 'ACTION_REJECTED') {
        throw new Error('Request cancelled in MetaMask. You can try again.');
      }
      if (failureStage === 'client-ready' && kind === 'timeout') {
        throw new Error('No connection response from MetaMask. Unlock it and check your network before retrying.');
      }
      if (failureStage === 'request-signature' && kind === 'timeout') {
        throw new Error('The signature did not reach Kairo in time. Unlock MetaMask and try again.');
      }
      if (failureStage === 'signed' || failureStage === 'verified') {
        const step = failureStage === 'signed' ? 'Signature verification' : 'Session check';
        throw new Error(step + ' failed. ' + (err instanceof Error ? err.message : 'Please try again.'));
      }
      throw err instanceof Error ? err : new Error('Could not connect MetaMask.');
    } finally {
      clearTimeout(timer);
      cancelRequest.current = null;
      mobile.setPhase(null);
      setWalletAction(null);
      if (!connected) {
        mobile.stop();
        await mobile.client.then((client) => client.disconnect()).catch(() => {});
        await resetPairing(AsyncStorage).catch(() => {});
      }
      setWalletStep('');
      setWalletBusy(false);
    }
  }, [walletBusy, createMobileClient, ensureSepolia, showToast]);

  const completePrivyAuth = useCallback(
    async (wallet: string) => {
      const normalized = getAddress(wallet);
      const me = await loadVerifiedSession(normalized);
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
      await resetPairing(AsyncStorage).catch(() => {});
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
