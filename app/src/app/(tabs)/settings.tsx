import Constants from 'expo-constants';
import { Pressable } from '../../components/Motion';
import { useState } from 'react';
import { Linking, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { WalletSheet } from '../../components/WalletSheet';
import { KairoButton } from '../../components/KairoUI';
import { ui, useCollection } from '../../components/Collection';
import { useKairo } from '../../lib/kairo-context';
import { openNfcSettings } from '../../lib/nfc';
import { profileStats, collectionMilestones } from '../../lib/student-model';
import { COLORS as c } from '../../theme/tokens';

export default function Settings() {
  const [open, setOpen] = useState(false);
  const { session, showToast, config, disconnectWallet, walletBusy } = useKairo();
  const { wallet, data, error, leave, reload } = useCollection();
  const stats = profileStats(data?.items || []);
  const milestones = collectionMilestones(data?.items || []);
  const rows = [
    ['Organizer studio', () => router.push('/organize')],
    ['Camera and app permissions', () => Linking.openSettings()],
    ['NFC preferences', openNfcSettings],
    ['Help and organizer guide', () => router.push('/about?tab=guide')],
    ['About Kairo', () => router.push('/about')],
  ] as const;
  return (
    <SafeAreaView style={ui.screen} edges={['top']}>
      <ScrollView contentContainerStyle={ui.page}>
        <Text style={ui.title}>Settings</Text>
        <View style={ui.panel}>
          <Text style={ui.subtitle}>Profile</Text>
          <Text style={ui.action}>
            {session ? 'Signed in · ' : ''}
            {config?.chainName || 'Sepolia'}
          </Text>
          <Text selectable style={[ui.body, { color: c.ink }]}>
            {wallet}
          </Text>
          {data ? (
            <>
              <Text style={ui.label}>
                {data.total} {data.total === 1 ? 'POAP' : 'POAPs'} · {stats.events} verified{' '}
                {stats.events === 1 ? 'event' : 'events'}
              </Text>
              {!!stats.roles.length && <Text style={ui.meta}>{stats.roles.join(', ')}</Text>}
              <Text style={ui.meta}>
                {milestones.unlocked.length
                  ? 'Collection milestones reached · ' + milestones.unlocked.join(' / ')
                  : 'No verified collection milestones yet'}
              </Text>
            </>
          ) : (
            <Pressable onPress={reload}>
              <Text style={ui.meta}>{error || 'Loading profile…'}</Text>
            </Pressable>
          )}
          <KairoButton label={session ? 'Manage wallet' : 'Sign in'} onPress={() => setOpen(true)} />
          {session ? (
            <KairoButton
              label="Sign out and switch accounts"
              loading={walletBusy}
              variant="outline"
              onPress={async () => {
                try {
                  await disconnectWallet();
                  router.replace('/');
                } catch {
                  showToast('Couldn’t sign out. Try again.');
                }
              }}
            />
          ) : (
            <KairoButton label="View a different wallet" variant="outline" onPress={leave} />
          )}
        </View>
        <Text style={ui.subtitle}>Preferences and support</Text>
        <View style={[ui.panel, { gap: 0, paddingVertical: 4 }]}>
          {rows.map(([label, action]) => (
            <Pressable
              key={label}
              accessibilityRole="button"
              style={[ui.row, { minHeight: 54, borderBottomWidth: 0.5, borderBottomColor: c.line }]}
              onPress={async () => {
                try {
                  await action();
                } catch {
                  showToast('Open Android settings to change this option.');
                }
              }}
            >
              <Text style={[ui.label, { flex: 1 }]}>{label}</Text>
              <Text style={ui.subtitle}>›</Text>
            </Pressable>
          ))}
        </View>
        <Text style={ui.subtitle}>Privacy</Text>
        <Text style={ui.body}>
          Kairo sends the wallet address to its collection service. Badges on Sepolia are public. Manually
          entered addresses are cleared when you close the app.
        </Text>
        <Text style={ui.meta}>Kairo {Constants.expoConfig?.version ?? '0.1.0'} · Android</Text>
      </ScrollView>
      <WalletSheet visible={open} onClose={() => setOpen(false)} />
    </SafeAreaView>
  );
}
