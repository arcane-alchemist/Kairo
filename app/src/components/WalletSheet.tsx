import { Step } from './Motion';
import { useReducedMotion } from 'react-native-reanimated';
import React, { useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { getAddress } from 'ethers';
import { router } from 'expo-router';
import { privy } from '../lib/privy';
import { kairoApi, KairoApiError } from '../lib/api';
import { useKairo } from '../lib/kairo-context';
import { shortAddress } from '../lib/student-model';
import { COLORS, FONTS, RADIUS, SPACING } from '../theme/tokens';
import { KairoButton, KairoField, StatusPill } from './KairoUI';
import { KairoLogo } from './KairoArt';

export function WalletSheet({
  startPrivy = false,
  visible,
  onClose,
}: {
  startPrivy?: boolean;
  visible: boolean;
  onClose: () => void;
}) {
  const {
    session,
    activeChain,
    config,
    walletBusy,
    connectMetaMask,
    walletStep,
    walletAction,
    cancelConnection,
    completePrivyAuth,
    disconnectWallet,
    switchToSepolia,
    showToast,
  } = useKairo();

  const [error, setError] = useState('');
  const still = useReducedMotion();
  const [step, setStep] = useState<'choose' | 'email' | 'code' | 'finish'>(startPrivy ? 'email' : 'choose');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [address, setAddress] = useState('');
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  const clientId = process.env.EXPO_PUBLIC_PRIVY_CLIENT_ID;
  const dismiss = () => {
    if (busy) return;
    if (walletStep) cancelConnection();
    setStep('choose');
    setCode('');
    setAddress('');
    setEmail('');
    setError('');
    onClose();
  };

  const continuePrivy = async (otp = code) => {
    if (submitting.current) return;
    setError('');
    if (!clientId) {
      setError('Privy needs Kairo’s mobile client ID. Use MetaMask while setup is pending.');
      return;
    }
    submitting.current = true;
    setBusy(true);
    let stage =
      step === 'email' ? 'Code delivery' : step === 'code' ? 'Email verification' : 'Login challenge';
    try {
      if (step === 'email') {
        await privy.sendCode(clientId, email.trim());
        setStep('code');
      } else if (step === 'code' || step === 'finish') {
        let wallet = address;
        if (step === 'code') {
          if (!/^\d{6}$/.test(otp)) return;
          wallet = getAddress(await privy.verifyCode(email.trim(), otp));
          setAddress(wallet);
          setCode('');
          // A network retry after OTP verification must not consume the code again.
          setStep('finish');
        }
        stage = 'Login challenge';
        const challenge = await kairoApi.authChallenge(wallet);
        stage = 'Wallet signature';
        const signature = await privy.signLogin(wallet, challenge.message);
        stage = 'Signature verification';
        await kairoApi.authVerify(challenge.id, signature, wallet);
        stage = 'Session check';
        await completePrivyAuth(wallet);
        setStep('choose');
        setEmail('');
        setAddress('');
        onClose();
      }
    } catch (error) {
      const info = String(error).match(/PRIVY\[([a-z]+)\/(\d+)\/([A-Za-z_]+)\]/);
      const status = error instanceof KairoApiError ? error.status : Number(info?.[2]);
      const reason = info
        ? ' (' + [status || '', info[3]].filter(Boolean).join(' · ') + ')'
        : status
          ? ' (' + status + ')'
          : '';
      const advice =
        status === 429
          ? 'Wait a minute before trying again.'
          : info?.[1] === 'wallet'
            ? 'Email verified. Restart sign-in to retry wallet setup.'
            : info?.[1] === 'verification'
              ? 'Check the code or request another.'
              : status === 401 || status === 403
                ? 'Access denied. Check the app client and sign in again.'
                : 'Check your connection and try again.';
      setError((info ? 'Privy ' + info[1] : stage) + ' failed' + reason + '. ' + advice);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  const handleMetaMask = async () => {
    setError('');
    try {
      await connectMetaMask();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Could not connect MetaMask.');
    }
  };

  const handleCopy = async () => {
    if (!session?.wallet) return;
    await Clipboard.setStringAsync(session.wallet);
    showToast('Wallet address copied');
  };

  const handleDisconnect = async () => {
    setError('');
    try {
      await disconnectWallet();
      onClose();
    } catch {
      showToast('Couldn’t sign out. Check your connection and try again.');
      onClose();
    }
  };

  const wrongChain = Boolean(activeChain && activeChain.toLowerCase() !== '0xaa36a7');

  return (
    <>
      <Modal visible={visible} transparent animationType={still ? 'none' : 'slide'} onRequestClose={dismiss}>
        <Pressable style={styles.backdrop} onPress={dismiss}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            <View style={styles.handle} />
            <View style={styles.headerRow}>
              <Text style={styles.title}>
                {session
                  ? session.superAdmin
                    ? 'Super Admin Wallet'
                    : session.admin
                      ? 'Admin Wallet'
                      : 'Your Wallet'
                  : 'Connect to Kairo'}
              </Text>
              <Pressable onPress={dismiss} style={styles.closeBtn} accessibilityLabel="Close wallet sheet">
                <Text style={styles.closeText}>✕</Text>
              </Pressable>
            </View>

            <Step key={step}>
              {session ? (
                <View style={styles.body}>
                  <View style={styles.addressCard}>
                    <Text style={styles.addressLabel}>CONNECTED ADDRESS</Text>
                    <Text style={styles.addressValue} selectable>
                      {session.wallet}
                    </Text>
                    <View style={styles.pillRow}>
                      <StatusPill
                        label={wrongChain ? 'Wrong network' : config?.chainName || 'Sepolia'}
                        tone={wrongChain ? 'warning' : 'success'}
                      />
                      {session.superAdmin ? (
                        <StatusPill label="Super Admin" tone="accent" />
                      ) : session.admin ? (
                        <StatusPill label="Panel Admin" tone="accent" />
                      ) : null}
                    </View>
                  </View>

                  {wrongChain ? (
                    <KairoButton
                      label={`Switch to ${config?.chainName || 'Sepolia'}`}
                      variant="accent"
                      onPress={async () => {
                        try {
                          await switchToSepolia();
                        } catch (err: any) {
                          setError(err?.message || 'Switch network in MetaMask.');
                        }
                      }}
                    />
                  ) : null}

                  {error ? (
                    <Text accessibilityLiveRegion="polite" style={styles.errorText}>
                      {error}
                    </Text>
                  ) : null}

                  <View style={styles.actionsGrid}>
                    <KairoButton label="Copy address" variant="light" onPress={handleCopy} />
                    {session.admin ? (
                      <KairoButton
                        label="Admin Panel ↗"
                        variant="accent"
                        onPress={() => {
                          onClose();
                          router.push('/admin');
                        }}
                      />
                    ) : null}
                    <KairoButton
                      label="Sign out"
                      variant="outline"
                      loading={walletBusy}
                      onPress={handleDisconnect}
                    />
                  </View>
                </View>
              ) : step !== 'choose' ? (
                <View style={styles.body}>
                  {step === 'email' ? (
                    <>
                      <Text style={styles.subtitle}>Sign in with Privy using your Kairo email.</Text>
                      <KairoField
                        label="Email address"
                        keyboardType="email-address"
                        autoCapitalize="none"
                        autoComplete="email"
                        value={email}
                        onChangeText={setEmail}
                      />
                    </>
                  ) : step === 'code' ? (
                    <KairoField
                      label={'Code sent to ' + email}
                      value={code}
                      keyboardType="number-pad"
                      autoComplete="one-time-code"
                      maxLength={6}
                      editable={!busy}
                      hint="Entering the code signs you in with your Privy wallet. No gas fee."
                      onChangeText={(value) => {
                        const digits = value.replace(/\D/g, '').slice(0, 6);
                        setCode(digits);
                        if (digits.length === 6) void continuePrivy(digits);
                      }}
                    />
                  ) : (
                    <Text style={styles.subtitle}>
                      {busy ? 'Signing in with' : 'Finish signing in with'} {shortAddress(address)}.
                    </Text>
                  )}
                  {error ? (
                    <Text accessibilityLiveRegion="polite" style={styles.errorText}>
                      {error}
                    </Text>
                  ) : null}
                  <KairoButton
                    label={
                      step === 'email' ? 'Send code' : step === 'code' ? 'Sign in' : 'Retry sign-in'
                    }
                    loading={busy}
                    disabled={
                      step === 'email'
                        ? !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())
                        : step === 'code' && code.length !== 6
                    }
                    onPress={() => void continuePrivy()}
                  />
                  <KairoButton
                    label={step === 'code' ? 'Change email or resend' : 'Other sign-in options'}
                    variant="outline"
                    disabled={busy}
                    onPress={() => {
                      setStep(step === 'code' ? 'email' : 'choose');
                      setAddress('');
                      setError('');
                      setCode('');
                    }}
                  />
                </View>
              ) : (
                <View style={styles.body}>
                  <Text style={styles.subtitle}>
                    Sign in to collect badges and see your Kairo collection.
                  </Text>

                  {error ? (
                    <Text accessibilityLiveRegion="polite" style={styles.errorText}>
                      {error}
                    </Text>
                  ) : null}

                  <KairoButton
                    label="Sign in with Privy"
                    variant="dark"
                    disabled={walletBusy}
                    onPress={() => {
                      if (!clientId)
                        return setError(
                          'Privy sign-in needs a mobile client ID in this build. You can still use MetaMask.',
                        );
                      setStep('email');
                      setError('');
                    }}
                  />
                  <KairoButton
                    label="Connect MetaMask"
                    variant="light"
                    loading={walletBusy}
                    onPress={handleMetaMask}
                  />
                  {walletAction && <KairoButton label={walletAction.label} onPress={walletAction.run} />}
                  {walletStep && walletStep !== 'Verifying signature…' && (
                    <KairoButton label="Cancel connection" variant="outline" onPress={cancelConnection} />
                  )}
                  <Text style={styles.note}>
                    {walletBusy ? walletStep : 'Kairo restores your session while it remains valid.'}
                  </Text>
                </View>
              )}
            </Step>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

export function KairoHeader({ rightExtra }: { rightExtra?: React.ReactNode }) {
  const { session, activeChain, walletBusy } = useKairo();
  const [sheetOpen, setSheetOpen] = useState(false);
  const wrongChain = Boolean(session && activeChain && activeChain.toLowerCase() !== '0xaa36a7');

  return (
    <>
      <View style={styles.header}>
        <Pressable onPress={() => router.navigate('/(tabs)')} accessibilityLabel="Kairo home">
          <KairoLogo size={32} />
        </Pressable>
        <View style={styles.headerRight}>
          {rightExtra}
          <Pressable
            style={[styles.walletPill, wrongChain && styles.walletPillWarn]}
            onPress={() => setSheetOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={session ? `Wallet ${shortAddress(session.wallet)}` : 'Sign in'}
          >
            <View
              style={[
                styles.dot,
                { backgroundColor: session ? (wrongChain ? COLORS.warning : COLORS.success) : COLORS.muted },
              ]}
            />
            <Text style={styles.walletPillText}>
              {walletBusy ? 'Connecting…' : session ? shortAddress(session.wallet) : 'Sign in'}
            </Text>
          </Pressable>
        </View>
      </View>
      <WalletSheet visible={sheetOpen} onClose={() => setSheetOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    backgroundColor: COLORS.bg,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  headerBrand: {
    fontFamily: FONTS.headingExtra,
    fontSize: 28,
    letterSpacing: -1.6,
    color: COLORS.ink,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  walletPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.paper,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    paddingVertical: 9,
    minHeight: 44,
  },
  walletPillWarn: {
    borderColor: COLORS.warning,
    backgroundColor: COLORS.warningBg,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  walletPillText: {
    fontFamily: FONTS.bodySemi,
    fontSize: 13,
    color: COLORS.ink,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(26, 13, 38, 0.52)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.paper,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: SPACING.xl,
    paddingBottom: 34,
    borderTopWidth: 1,
    borderColor: COLORS.line,
  },
  handle: {
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.lineStrong,
    alignSelf: 'center',
    marginBottom: SPACING.lg,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  title: {
    fontFamily: FONTS.headingBold,
    fontSize: 24,
    letterSpacing: -0.6,
    color: COLORS.ink,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: {
    fontSize: 16,
    color: COLORS.ink,
  },
  body: {
    gap: SPACING.md,
  },
  subtitle: {
    fontFamily: FONTS.body,
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.muted,
  },
  note: {
    fontFamily: FONTS.body,
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.muted,
    textAlign: 'center',
  },
  errorText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 13,
    color: COLORS.danger,
    backgroundColor: COLORS.dangerBg,
    padding: SPACING.md,
    borderRadius: RADIUS.sm,
  },
  addressCard: {
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.line,
    gap: 8,
  },
  addressLabel: {
    fontFamily: FONTS.bodySemi,
    fontSize: 10,
    letterSpacing: 1.2,
    color: COLORS.muted,
  },
  addressValue: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 13,
    color: COLORS.ink,
  },
  pillRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  actionsGrid: {
    gap: SPACING.sm,
  },
});
