import { RecordPlayer } from '../../components/RecordPlayer';
import { Pressable, Reveal } from '../../components/Motion';
import React, { useMemo } from 'react';
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { BadgeCoin } from '../../components/BadgeCoin';
import { KairoButton, StatusPill } from '../../components/KairoUI';
import { useKairo } from '../../lib/kairo-context';
import { formatDate, shortAddress } from '../../lib/student-model';
import type { CollectibleItem } from '../../lib/types';
import { COLORS, FONTS, RADIUS, SPACING } from '../../theme/tokens';

const METHOD_LABELS: Record<string, string> = {
  LINK: 'Recipient link',
  QR: 'Walk-in QR / Attendance',
  LEGACY: 'Earlier issuance',
  ADMIN: 'Super admin mint',
};

export default function BadgeDetailScreen() {
  const { tokenId, owner, payload } = useLocalSearchParams<{
    tokenId: string;
    owner?: string;
    payload?: string;
  }>();
  const { config, session, addNftToMetaMask, showToast } = useKairo();

  const item: CollectibleItem | null = useMemo(() => {
    try {
      return payload ? JSON.parse(payload) : null;
    } catch {
      return null;
    }
  }, [payload]);

  const txUrl = useMemo(() => {
    if (!config?.explorerUrl) return '';
    if (item?.transactionHash) return `${config.explorerUrl.replace(/\/+$/, '')}/tx/${item.transactionHash}`;
    if (item?.contractAddress)
      return `${config.explorerUrl.replace(/\/+$/, '')}/token/${item.contractAddress}?a=${tokenId}`;
    return '';
  }, [config, item, tokenId]);

  const copyValue = async (val: string, label: string) => {
    await Clipboard.setStringAsync(val);
    showToast(`${label} copied`);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()}>
          <Text style={styles.backText}>← Back</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>Token #{tokenId}</Text>
        <Text style={styles.title}>{item?.title || `Collectible #${tokenId}`}</Text>

        <View style={styles.artStage}>
          <Reveal art>
            {item ? <BadgeCoin key={tokenId} item={item} /> : <Text>Badge unavailable</Text>}
          </Reveal>
          {!!item?.image && <RecordPlayer key={tokenId} item={item} />}
        </View>

        <View style={styles.pills}>
          {item?.ownershipVerified && <StatusPill label="On-chain ownership verified" tone="success" />}
          <StatusPill label={item?.role || 'Role unavailable'} tone="accent" />
        </View>

        <Text style={styles.desc}>{item?.description || 'Permanent soulbound collectible on Sepolia.'}</Text>

        <View style={styles.detailCard}>
          {[
            ['Organization', item?.club || 'Unlisted'],
            ['Organizer', shortAddress(item?.organizer) || '—'],
            ['Event date', formatDate(item?.startsAt)],
            ['Issuance date', formatDate(item?.issuedAt)],
            ['Claim method', METHOD_LABELS[item?.claimMethod || ''] || 'Not recorded'],
            ['Metadata', item?.metadataStatus || 'Unavailable'],
            ['Network', config?.chainName || 'Sepolia'],
            ['Token ID', tokenId],
          ].map(([k, v]) => (
            <View key={String(k)} style={styles.detailRow}>
              <Text style={styles.detailKey}>{k}</Text>
              <Text style={styles.detailVal}>{v}</Text>
            </View>
          ))}
        </View>

        {item?.history?.length ? (
          <View style={styles.detailCard}>
            <Text style={styles.importTitle}>Mint transactions</Text>
            {item.history
              .filter((tx) => /^0x[a-fA-F0-9]{64}$/.test(tx.hash))
              .map((tx) => (
                <Pressable
                  key={tx.hash}
                  accessibilityRole="link"
                  style={styles.detailRow}
                  onPress={() => Linking.openURL('https://sepolia.etherscan.io/tx/' + tx.hash)}
                >
                  <Text style={styles.detailKey}>{formatDate(tx.created_at)}</Text>
                  <Text style={styles.detailVal}>{shortAddress(tx.hash)} ↗</Text>
                </Pressable>
              ))}
          </View>
        ) : null}
        <View style={styles.importCard}>
          <Text style={styles.importTitle}>View this POAP in MetaMask</Text>
          <Text style={styles.importSub}>
            Select the receiving account on {config?.chainName || 'Sepolia'}, open NFTs, then Import NFT. Use
            the details below.
          </Text>
          <Text style={styles.mono} selectable>
            Contract: {item?.contractAddress || config?.contractAddress || 'Unavailable'}
          </Text>
          <Text style={styles.mono} selectable>
            Token ID: {tokenId}
          </Text>

          <View style={styles.btnCol}>
            {session &&
            session.wallet.toLowerCase() === owner?.toLowerCase() &&
            (item?.contractAddress || config?.contractAddress) ? (
              <KairoButton
                label="Add to MetaMask"
                variant="dark"
                onPress={async () => {
                  try {
                    await addNftToMetaMask(item?.contractAddress || config!.contractAddress, String(tokenId));
                  } catch (err: any) {
                    showToast(err?.message || 'Use the copy buttons below to import manually.');
                  }
                }}
              />
            ) : null}
            <KairoButton
              label="Copy contract address"
              variant="light"
              onPress={() =>
                copyValue(item?.contractAddress || config?.contractAddress || '', 'Contract address')
              }
            />
            <KairoButton
              label="Copy token ID"
              variant="light"
              onPress={() => copyValue(String(tokenId), 'Token ID')}
            />
            {txUrl ? (
              <KairoButton
                label="View blockchain proof ↗"
                variant="outline"
                onPress={() => Linking.openURL(txUrl)}
              />
            ) : null}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  topBar: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  backText: { fontFamily: FONTS.bodySemi, fontSize: 15, color: COLORS.ink },
  content: { padding: SPACING.lg, paddingBottom: 40, gap: SPACING.md },
  eyebrow: { fontFamily: FONTS.bodySemi, fontSize: 10, letterSpacing: 1.2, color: COLORS.muted },
  title: { fontFamily: FONTS.headingBold, fontSize: 28, letterSpacing: -0.8, color: COLORS.ink },
  artStage: {
    backgroundColor: COLORS.paper,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.line,
    paddingVertical: SPACING.xl,
    alignItems: 'center',
  },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  desc: { fontFamily: FONTS.body, fontSize: 14, lineHeight: 20, color: COLORS.ink },
  detailCard: {
    backgroundColor: COLORS.paper,
    borderRadius: RADIUS.md,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.line,
    gap: 10,
  },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  detailKey: { fontFamily: FONTS.bodyMedium, fontSize: 13, color: COLORS.muted },
  detailVal: {
    fontFamily: FONTS.bodySemi,
    fontSize: 13,
    color: COLORS.ink,
    flexShrink: 1,
    textAlign: 'right',
  },
  importCard: {
    backgroundColor: COLORS.paper,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.line,
    gap: 10,
  },
  importTitle: { fontFamily: FONTS.headingBold, fontSize: 18, color: COLORS.ink },
  importSub: { fontFamily: FONTS.body, fontSize: 13, lineHeight: 19, color: COLORS.muted },
  mono: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 12,
    color: COLORS.ink,
    backgroundColor: COLORS.bg,
    padding: 8,
    borderRadius: 6,
  },
  btnCol: { gap: 8, marginTop: 4 },
});
