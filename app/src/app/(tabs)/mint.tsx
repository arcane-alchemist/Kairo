import { COLORS } from '../../theme/tokens';
import { useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { ui } from '../../components/Collection';
import { KairoButton } from '../../components/KairoUI';
import { KairoHeader, WalletSheet } from '../../components/WalletSheet';
import { useKairo } from '../../lib/kairo-context';

import { API_BASE_URL } from '../../lib/api';
import { parseScan } from '../../lib/scan';

export default function Mint() {
  const { session } = useKairo();
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState('');
  const [invalid, setInvalid] = useState(false);
  function review() {
    const parsed = parseScan(link, API_BASE_URL);
    if (parsed?.kind === 'event') router.push(`/event/${parsed.eventId}`);
    else if (parsed?.kind === 'redeem') router.push(`/redeem/${parsed.token}`);
    else setInvalid(true);
  }
  return (
    <SafeAreaView edges={['top']} style={ui.screen}>
      <KairoHeader />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={ui.page}>
        <Text style={ui.title}>Mint a POAP</Text>
        {session ? (
          <Text style={ui.body}>
            Choose the method your organizer provided. Review the badge before claiming it.
          </Text>
        ) : (
          <View style={ui.panel}>
            <Text style={ui.body}>
              Sign in with the wallet that should receive the badge. You can preview a scan without signing
              in.
            </Text>
            <KairoButton label="Sign in" variant="dark" onPress={() => setOpen(true)} />
          </View>
        )}
        <View style={ui.panel}>
          <KairoButton label="Scan QR" onPress={() => router.push('/scan-qr')} />
          <KairoButton label="Tap NFC tag" variant="light" onPress={() => router.push('/scan-nfc')} />
        </View>
        <View style={ui.panel}>
          <Text style={ui.subtitle}>Mint via event link</Text>
          <TextInput
            accessibilityLabel="Kairo event or invitation link"
            placeholderTextColor={COLORS.muted}
            placeholder="Paste a Kairo event or invite link"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            value={link}
            onChangeText={(v) => {
              setLink(v);
              setInvalid(false);
            }}
            style={ui.input}
            onSubmitEditing={review}
          />
          {invalid && (
            <Text style={ui.error} accessibilityLiveRegion="polite">
              Use a Kairo event or invite link from your organizer.
            </Text>
          )}
          <KairoButton label="Review link" disabled={!link.trim()} onPress={review} />
        </View>
      </ScrollView>
      <WalletSheet visible={open} onClose={() => setOpen(false)} />
    </SafeAreaView>
  );
}
