import { useWalletStars } from './Stars';
import { Pressable, WelcomeMark } from './Motion';
import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { AppState, Keyboard, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { useKairo } from '../lib/kairo-context';
import { API_BASE_URL, kairoApi } from '../lib/api';
import { publicWallet } from '../lib/collection';
import { collections } from '../lib/collection-cache';
import type { CollectibleItem, WalletCollectionResponse } from '../lib/types';
import { COLORS as c, FONTS as f } from '../theme/tokens';
import { WalletSheet } from './WalletSheet';
import { KairoButton, LoadingBlock } from './KairoUI';

type Collection = {
  stars: ReturnType<typeof useWalletStars>;
  wallet: string;
  data?: WalletCollectionResponse;
  loading: boolean;
  error: string;
  reload: () => void;
  leave: () => void;
};
const Context = createContext<Collection | null>(null);
export function useCollection() {
  return useContext(Context)!;
}

export function CollectionGate({ children }: React.PropsWithChildren) {
  const { session, loadingInitial, showToast, config } = useKairo();
  const [watch, setWatch] = useState('');
  const wallet = session?.wallet || watch;
  const stars = useWalletStars(wallet, showToast);
  const [result, setResult] = useState<{ scope: string; data?: WalletCollectionResponse; error?: string }>();
  const [loading, setLoading] = useState(false);
  const sequence = useRef<symbol | null>(null);
  const chainId = config?.chainId ?? 11155111;
  const contract = config?.contractAddress ?? '';
  const scope = [wallet.toLowerCase(), chainId, contract.toLowerCase()].join('|');
  const load = useCallback(async (force = false) => {
    const id = Symbol();
    sequence.current = id;
    setLoading(force);
    try {
      await collections.load(
        { api: API_BASE_URL, wallet, chainId, contract },
        (cursor) => kairoApi.getWalletCollection(wallet, cursor),
        (data) => {
          if (id === sequence.current) setResult({ scope, data });
        },
        force,
      );
    } catch {
      if (id === sequence.current)
        setResult((prev) => {
          const data = prev?.scope === scope ? prev.data : undefined;
          return {
            data,
            scope,
            error: data
              ? 'Couldn’t refresh. Showing the last available POAPs.'
              : 'Couldn’t load this collection. Check your connection and try again.',
          };
        });
    } finally {
      if (id === sequence.current) setLoading(false);
    }
  }, [chainId, contract, wallet, scope]);
  useFocusEffect(
    useCallback(() => {
      if (!wallet) return;
      void load();
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') void load();
      });
      return () => {
        subscription.remove();
        sequence.current = null;
      };
    }, [wallet, load]),
  );
  if (session?.wallet && watch) setWatch('');
  if (loadingInitial && !wallet)
    return (
      <SafeAreaView style={ui.center}>
        <LoadingBlock label="Checking your session…" />
      </SafeAreaView>
    );
  if (!wallet)
    return (
      <Welcome
        browse={(address) => {
          setResult(undefined);
          setWatch(address);
          router.replace('/');
        }}
      />
    );
  const active = result?.scope === scope ? result : undefined;
  return (
    <Context.Provider
      value={{
        wallet,
        stars,
        data: active?.data,
        error: active?.error || '',
        loading: loading || !active,
        reload: () => void load(true),
        leave: () => {
          setWatch('');
          setResult(undefined);
          router.replace('/');
        },
      }}
    >
      {children}
    </Context.Provider>
  );
}

function Welcome({ browse }: { browse: (value: string) => void }) {
  const [input, setInput] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [sheet, setSheet] = useState(false);
  const { connectMetaMask, walletBusy, walletStep, walletAction, cancelConnection } = useKairo();
  const [failure, setFailure] = useState('');
  async function signIn() {
    Keyboard.dismiss();
    setFailure('');
    try {
      await connectMetaMask();
    } catch (e) {
      setFailure(e instanceof Error ? e.message : 'Couldn’t connect. Try again.');
    }
  }
  function submit() {
    if (walletBusy) return;
    const address = publicWallet(input);
    if (!address) {
      setInvalid(true);
      return;
    }
    Keyboard.dismiss();
    browse(address);
  }
  return (
    <SafeAreaView style={ui.screen}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: 'center',
          paddingHorizontal: 24,
          paddingVertical: 22,
        }}
      >
        <View style={{ width: '100%', maxWidth: 460, alignSelf: 'center', gap: 12 }}>
          <WelcomeMark />
          <Text accessibilityRole="header" style={[ui.title, { textAlign: 'center', fontSize: 32 }]}>
            Welcome to Kairo
          </Text>
          <Text style={[ui.body, { textAlign: 'center' }]}>
            Enter a wallet address to explore its collection.
          </Text>
          <Text style={[ui.label, { marginTop: 16 }]}>Ethereum wallet address</Text>
          <TextInput
            accessibilityLabel="Ethereum wallet address"
            autoCorrect={false}
            autoCapitalize="none"
            placeholder="0x…"
            placeholderTextColor={c.muted}
            style={ui.input}
            value={input}
            returnKeyType="go"
            onSubmitEditing={submit}
            editable={!walletBusy}
            onChangeText={(t) => {
              setInput(t);
              setFailure('');
              setInvalid(false);
            }}
          />
          {invalid && (
            <Text accessibilityRole="alert" style={ui.error}>
              Check the address. Use 0x followed by 40 hexadecimal characters and verify capitalization.
            </Text>
          )}
          <KairoButton label="Continue" variant="accent" disabled={walletBusy} onPress={submit} />
          <View style={[ui.row, { marginVertical: 6 }]}>
            <View style={ui.line} />
            <Text style={[ui.meta, { letterSpacing: 1 }]}>OR</Text>
            <View style={ui.line} />
          </View>
          <KairoButton
            label="Sign in with Privy"
            variant="dark"
            disabled={walletBusy}
            onPress={() => setSheet(true)}
          />
          <Pressable accessibilityRole="button" disabled={walletBusy} style={ui.link} onPress={signIn}>
            <Text style={ui.action}>{walletBusy ? walletStep : 'Use MetaMask Mobile'}</Text>
          </Pressable>
          {walletAction && <KairoButton label={walletAction.label} onPress={walletAction.run} />}
          {walletStep && walletStep !== 'Verifying signature…' && (
            <KairoButton label="Cancel connection" variant="outline" onPress={cancelConnection} />
          )}
          {!!failure && (
            <Text accessibilityRole="alert" style={ui.error}>
              {failure}
            </Text>
          )}
        </View>
      </ScrollView>
      {sheet && <WalletSheet startPrivy visible onClose={() => setSheet(false)} />}
    </SafeAreaView>
  );
}

export function openBadge(item: CollectibleItem, owner: string) {
  router.push({
    pathname: '/badge/[tokenId]',
    params: { tokenId: item.tokenId, owner, payload: JSON.stringify(item) },
  });
}
export function CollectionState() {
  const { error, loading, reload, data } = useCollection();
  if (error)
    return (
      <View style={ui.panel}>
        <Text style={ui.error}>{error}</Text>
        <KairoButton label="Retry" onPress={reload} />
      </View>
    );
  if (data?.nextCursor) return <Text style={ui.meta}>Loading more POAPs…</Text>;
  if (loading && !data)
    return (
      <View accessibilityRole="progressbar" accessibilityLabel="Loading collection" style={ui.row}>
        {[1, 2, 3].map((i) => (
          <View
            key={i}
            style={{ flex: 1, aspectRatio: 1, borderRadius: 100, backgroundColor: c.accent, opacity: 0.35 }}
          />
        ))}
      </View>
    );
  if (!data?.items.length)
    return (
      <View style={ui.panel}>
        <Text style={ui.subtitle}>{data?.total ? 'Artwork unavailable' : 'No POAPs yet'}</Text>
        <Text style={ui.body}>
          {data?.total ? 'Pull down to check again.' : 'Badges collected at events will appear here.'}
        </Text>
        <KairoButton variant="outline" label="Browse events" onPress={() => router.navigate('/events')} />
      </View>
    );
  return null;
}
export const ui = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.bg },
  center: { flex: 1, justifyContent: 'center', backgroundColor: c.bg },
  page: { padding: 20, gap: 16, paddingBottom: 40 },
  title: { fontFamily: f.headingBold, fontSize: 31, color: c.ink, letterSpacing: -0.7 },
  subtitle: { fontFamily: f.headingSemi, fontSize: 21, color: c.ink },
  label: { fontFamily: f.bodyBold, fontSize: 16, color: c.ink },
  body: { fontFamily: f.body, fontSize: 16, lineHeight: 23, color: c.muted },
  meta: { fontFamily: f.bodyMedium, fontSize: 14, lineHeight: 20, color: c.muted },
  error: { fontFamily: f.bodyMedium, fontSize: 15, color: c.danger },
  input: {
    backgroundColor: c.paper,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: c.accent,
    paddingHorizontal: 16,
    minHeight: 54,
    fontFamily: f.body,
    fontSize: 16,
    color: c.ink,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  line: { flex: 1, height: 1, backgroundColor: c.line },
  link: { minHeight: 46, justifyContent: 'center', alignItems: 'center' },
  action: { fontFamily: f.bodyBold, fontSize: 15, color: c.action },
  panel: { padding: 18, borderRadius: 20, backgroundColor: c.paper, gap: 12 },
});
