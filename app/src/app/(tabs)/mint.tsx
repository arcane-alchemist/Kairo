import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { ui } from '../../components/Collection';
import { KairoButton } from '../../components/KairoUI';
import { KairoHeader, WalletSheet } from '../../components/WalletSheet';
import { useKairo } from '../../lib/kairo-context';

export default function Mint() {
  const { session } = useKairo();
  const [open, setOpen] = useState(false);
  return (
    <SafeAreaView edges={['top']} style={ui.screen}>
      <KairoHeader />
      <ScrollView contentContainerStyle={ui.page}>
        <Text style={ui.title}>Mint a POAP</Text>
        {session ? (
          <Text style={ui.body}>
            Choose the method your organizer provided. Review the badge before claiming it.
          </Text>
        ) : (
          <View style={ui.panel}>
            <Text style={ui.subtitle}>Watch only</Text>
            <Text style={ui.body}>
              Sign in with the wallet that should receive the badge. You can preview a scan without signing
              in.
            </Text>
            <KairoButton label="Sign in" variant="dark" onPress={() => setOpen(true)} />
          </View>
        )}
        <View style={ui.panel}>
          <Text style={ui.subtitle}>Scan a QR code</Text>
          <Text style={ui.body}>Use your camera to scan an event code or invitation.</Text>
          <KairoButton label="Open camera" onPress={() => router.push('/scan-qr')} />
        </View>
        <View style={ui.panel}>
          <Text style={ui.subtitle}>Tap an NFC tag</Text>
          <Text style={ui.body}>Hold the back of your phone near the event tag.</Text>
          <KairoButton label="Read NFC tag" onPress={() => router.push('/scan-nfc')} />
        </View>
      </ScrollView>
      <WalletSheet visible={open} onClose={() => setOpen(false)} />
    </SafeAreaView>
  );
}
