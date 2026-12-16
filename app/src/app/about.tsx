import {Pressable} from '../components/Motion';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { COLORS, FONTS, RADIUS, SPACING } from '../theme/tokens';

const GUIDE_SECTIONS = [
  ['01 / Connect your wallet', 'Use MetaMask Mobile or Privy on Sepolia, then sign the free SIWE sign-in message. Minting always uses your connected wallet.'],
  ['02 / List an event', 'Any signed-in wallet can publish. Add title, description, category, venue, event dates, minting window, and up to 8 roles.'],
  ['03 / Create your badge', 'Upload a PNG/JPEG up to 2 MB or generate a unique Kairo badge directly from your event story.'],
  ['04 / Publish with zero gas', 'The Kairo relayer creates all roles in one Sepolia transaction. Organizers pay no gas.'],
  ['05 / Live QR & NFC attendance', 'Start a rotating QR session or write a signed NFC challenge tag. Attendees scan or tap to mint directly.'],
  ['06 / Soulbound permanence', 'Collectibles are permanent and non-transferable on Sepolia. Transfers, approvals, and burns are disabled.'],
];

export default function AboutScreen() {
  const { tab: initialTab } = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<'about' | 'guide'>(initialTab === 'guide' ? 'guide' : 'about');

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()}>
          <Text style={styles.backText}>← Back</Text>
        </Pressable>
        <Text style={styles.topTitle}>{tab === 'guide' ? 'Organizer Guide' : 'About Kairo'}</Text>
        <View style={{ width: 48 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.tabs}>
          <Pressable style={[styles.tab, tab === 'about' && styles.tabActive]} onPress={() => setTab('about')}>
            <Text style={[styles.tabText, tab === 'about' && styles.tabTextActive]}>About Kairo</Text>
          </Pressable>
          <Pressable style={[styles.tab, tab === 'guide' && styles.tabActive]} onPress={() => setTab('guide')}>
            <Text style={[styles.tabText, tab === 'guide' && styles.tabTextActive]}>Organizer Guide</Text>
          </Pressable>
        </View>

        {tab === 'about' ? (
          <View style={styles.card}>
            <Text style={styles.eyebrow}>ABOUT KAIRO</Text>
            <Text style={styles.title}>A moment passes.{'\n'}Your proof stays.</Text>
            <Text style={styles.body}>
              Kairo helps campus communities turn shared experiences into personal, verifiable keepsakes on Sepolia.
            </Text>
            <Text style={styles.body}>
              Each event brings together a story, a custom or generated badge, and the wallets that showed up. Once issued, Kairo collectibles are soulbound—they cannot be transferred or burned.
            </Text>
            <Text style={styles.note}>
              Testnet collectibles are not official academic credentials. Emails stay private and off-chain; wallet ownership and event metadata are public.
            </Text>
          </View>
        ) : (
          <View style={styles.guideList}>
            {GUIDE_SECTIONS.map(([heading, body]) => (
              <View key={heading} style={styles.card}>
                <Text style={styles.guideTitle}>{heading}</Text>
                <Text style={styles.body}>{body}</Text>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  backText: { fontFamily: FONTS.bodySemi, fontSize: 15, color: COLORS.ink },
  topTitle: { fontFamily: FONTS.headingBold, fontSize: 17, color: COLORS.ink },
  content: { padding: SPACING.lg, paddingBottom: 40, gap: SPACING.md },
  tabs: {
    flexDirection: 'row',
    backgroundColor: COLORS.paper,
    borderRadius: RADIUS.sm,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  tab: { flex: 1, paddingVertical: 9, alignItems: 'center', borderRadius: 6 },
  tabActive: { backgroundColor: COLORS.ink },
  tabText: { fontFamily: FONTS.bodySemi, fontSize: 13, color: COLORS.ink },
  tabTextActive: { color: COLORS.paper },
  card: {
    backgroundColor: COLORS.paper,
    borderRadius: RADIUS.lg,
    padding: SPACING.xl,
    borderWidth: 1,
    borderColor: COLORS.line,
    gap: 10,
  },
  eyebrow: { fontFamily: FONTS.bodySemi, fontSize: 10, letterSpacing: 1.3, color: COLORS.muted },
  title: { fontFamily: FONTS.headingBold, fontSize: 28, letterSpacing: -0.8, color: COLORS.ink },
  guideList: { gap: SPACING.md },
  guideTitle: { fontFamily: FONTS.headingBold, fontSize: 18, color: COLORS.ink },
  body: { fontFamily: FONTS.body, fontSize: 14, lineHeight: 21, color: COLORS.ink },
  note: { fontFamily: FONTS.body, fontSize: 12, lineHeight: 18, color: COLORS.muted, marginTop: 4 },
});
