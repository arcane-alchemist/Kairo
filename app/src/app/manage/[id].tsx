import {Pressable} from '../../components/Motion';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { router, useLocalSearchParams } from 'expo-router';
import { QrMatrix } from '../../components/KairoArt';
import { ErrorBanner, KairoButton, KairoField, LoadingBlock, StatusPill } from '../../components/KairoUI';
import { API_BASE_URL, kairoApi } from '../../lib/api';
import { useKairo } from '../../lib/kairo-context';
import { writeNfcAttendanceTag } from '../../lib/nfc';
import { formatDate, formatTime, shortAddress } from '../../lib/student-model';
import type { NfcSessionState, OrganizerDashboard, QrSessionState } from '../../lib/types';
import { COLORS, FONTS, RADIUS, SPACING } from '../../theme/tokens';

export default function ManageEventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const eventId = Number(id);
  const { config, session, showToast, refreshAll } = useKairo();

  const [dashboard, setDashboard] = useState<OrganizerDashboard | null>(null);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [links, setLinks] = useState<any[]>([]);
  const [qrSession, setQrSession] = useState<QrSessionState>({ active: false });
  const [nfcSession, setNfcSession] = useState<NfcSessionState>({ active: false });
  const [countdown, setCountdown] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyAction, setBusyAction] = useState('');

  // Recipient CSV form
  const [csvInput, setCsvInput] = useState('');
  const [issuedLinks, setIssuedLinks] = useState<{ email: string; role: string; link: string }[]>([]);

  // Edit event form
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editVenue, setEditVenue] = useState('');

  const loadAll = useCallback(async () => {
    if (!Number.isFinite(eventId) || eventId <= 0) return;
    setError('');
    try {
      const [dash, txRes, linkRes, qrRes, nfcRes] = await Promise.all([
        kairoApi.getEventDashboard(eventId),
        kairoApi.getEventTransactions(eventId, 0),
        kairoApi.getEventLinks(eventId, 0),
        kairoApi.getQrSession(eventId).catch(() => ({ active: false })),
        kairoApi.getNfcSession(eventId).catch(() => ({ active: false })),
      ]);
      setDashboard(dash);
      setTransactions(txRes.rows);
      setLinks(linkRes.rows);
      setQrSession(qrRes);
      setNfcSession(nfcRes);
      if (dash.event) {
        setEditTitle(dash.event.title);
        setEditDesc(dash.event.description);
        setEditVenue(dash.event.venue);
      }
    } catch (err: any) {
      setError(err?.message || 'Could not load event dashboard.');
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    const initial = setTimeout(() => {
      void loadAll();
    }, 0);
    return () => clearTimeout(initial);
  }, [loadAll]);

  // Rotate QR token automatically when session is active
  useEffect(() => {
    if (!qrSession.active) return;
    const tick = setInterval(() => {
      const nowSec = Math.floor(Date.now() / 1000);
      const rem = (qrSession.slotExpiresAt || 0) - nowSec;
      setCountdown(Math.max(0, rem));
      if (rem <= 0) {
        kairoApi
          .getQrSession(eventId)
          .then(res => setQrSession(res))
          .catch(() => {});
      }
    }, 1000);
    return () => clearInterval(tick);
  }, [qrSession.active, qrSession.slotExpiresAt, eventId]);

  const handleStartQr = async () => {
    setBusyAction('qr-start');
    try {
      const res = await kairoApi.startQrSession(eventId, {
        rotationSeconds: config?.qrRotationSeconds || 15,
      });
      setQrSession(res);
      showToast('Rotating QR session started');
    } catch (err: any) {
      showToast(err?.message || 'Could not start QR session.');
    } finally {
      setBusyAction('');
    }
  };

  const handleStopQr = async () => {
    setBusyAction('qr-stop');
    try {
      await kairoApi.stopQrSession(eventId);
      setQrSession({ active: false });
      showToast('QR session stopped');
    } catch (err: any) {
      showToast(err?.message || 'Could not stop QR session.');
    } finally {
      setBusyAction('');
    }
  };

  const handleStartNfc = async () => {
    setBusyAction('nfc-start');
    try {
      const res = await kairoApi.startNfcSession(eventId);
      setNfcSession(res);
      showToast('NFC attendance session started');
    } catch (err: any) {
      showToast(err?.message || 'Could not start NFC session.');
    } finally {
      setBusyAction('');
    }
  };

  const handleWriteNfcTag = async () => {
    if (!nfcSession.ndefUri) return;
    setBusyAction('nfc-write');
    try {
      await writeNfcAttendanceTag(nfcSession.ndefUri);
      showToast('NFC tag programmed with signed challenge!');
    } catch (err: any) {
      showToast(err?.message || 'Failed to write NFC tag.');
    } finally {
      setBusyAction('');
    }
  };

  const handleRotateNfc = async () => {
    setBusyAction('nfc-rotate');
    try {
      const res = await kairoApi.rotateNfcChallenge(eventId);
      setNfcSession(res);
      showToast('NFC challenge rotated. Write tag to update.');
    } catch (err: any) {
      showToast(err?.message || 'Could not rotate NFC challenge.');
    } finally {
      setBusyAction('');
    }
  };

  const handleStopNfc = async () => {
    setBusyAction('nfc-stop');
    try {
      await kairoApi.stopNfcSession(eventId);
      setNfcSession({ active: false });
      showToast('NFC session stopped');
    } catch (err: any) {
      showToast(err?.message || 'Could not stop NFC session.');
    } finally {
      setBusyAction('');
    }
  };

  const handlePickCsv = async () => {
    const res = await DocumentPicker.getDocumentAsync({ type: ['text/csv', 'text/plain'] });
    if (res.canceled || !res.assets[0]?.uri) return;
    const text = await FileSystem.readAsStringAsync(res.assets[0].uri);
    setCsvInput(text);
  };

  const handleIssueLinks = async () => {
    if (!csvInput.trim()) {
      showToast('Enter email,role CSV rows first.');
      return;
    }
    setBusyAction('links');
    try {
      const res = await kairoApi.issueEventLinks(eventId, csvInput);
      setIssuedLinks(res.links);
      setCsvInput('');
      await loadAll();
      showToast(`${res.links.length} links created (${res.merged} duplicates merged).`);
    } catch (err: any) {
      showToast(err?.message || 'Could not create links.');
    } finally {
      setBusyAction('');
    }
  };

  const handleSaveEdit = async () => {
    if (!dashboard?.event) return;
    setBusyAction('edit');
    try {
      await kairoApi.moderateEvent(session?.admin ? 'admin' : 'organizer', eventId, {
        action: 'edit',
        title: editTitle.trim(),
        description: editDesc.trim(),
        venue: editVenue.trim(),
        category: dashboard.event.category,
      });
      await Promise.all([loadAll(), refreshAll()]);
      showToast('Event details saved.');
    } catch (err: any) {
      showToast(err?.message || 'Could not update event.');
    } finally {
      setBusyAction('');
    }
  };

  const handleDeleteEvent = () => {
    Alert.alert(
      'Delete event listing?',
      'Removes this event from discovery and stops new claims. Existing minted POAPs stay permanent.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await kairoApi.moderateEvent('organizer', eventId, { action: 'delete' });
              await refreshAll();
              showToast('Event listing deleted.');
              router.replace('/(tabs)/organize');
            } catch (err: any) {
              showToast(err?.message || 'Could not delete event.');
            }
          },
        },
      ]
    );
  };

  const publicLink = `${API_BASE_URL}/#drop/${eventId}`;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()}>
          <Text style={styles.backText}>← Studio</Text>
        </Pressable>
        <Text style={styles.topTitle}>Event Dashboard</Text>
        <View style={{ width: 48 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={loadAll} tintColor={COLORS.ink} />}
      >
        {loading && !dashboard ? (
          <LoadingBlock label="Loading organizer dashboard…" />
        ) : error && !dashboard ? (
          <ErrorBanner message={error} onRetry={loadAll} />
        ) : dashboard ? (
          <>
            <Text style={styles.title}>{dashboard.event.title}</Text>
            <View style={styles.statsGrid}>
              {[
                ['Minted', dashboard.minted],
                ['Pending', dashboard.pending],
                ['Failed', dashboard.failed],
                ['Remaining', dashboard.capRemaining],
              ].map(([label, val]) => (
                <View key={String(label)} style={styles.statCard}>
                  <Text style={styles.statVal}>{val}</Text>
                  <Text style={styles.statLabel}>{label}</Text>
                </View>
              ))}
            </View>

            {/* Rotating QR Attendance Session */}
            <View style={styles.panel}>
              <View style={styles.panelHead}>
                <Text style={styles.panelTitle}>Rotating QR Attendance</Text>
                <StatusPill label={qrSession.active ? 'Live' : 'Off'} tone={qrSession.active ? 'success' : 'neutral'} />
              </View>
              <Text style={styles.panelSub}>
                Rotates every {qrSession.rotationSeconds || config?.qrRotationSeconds || 15}s with server-signed HMAC challenges.
              </Text>

              {qrSession.active && qrSession.token ? (
                <View style={styles.qrLiveBox}>
                  <QrMatrix value={qrSession.token} size={210} />
                  <Text style={styles.countdownText}>Refreshes in {countdown}s</Text>
                  <Text style={styles.expiryText}>
                    Session expires {formatDate(qrSession.expiresAt)} {formatTime(qrSession.expiresAt)}
                  </Text>
                  <KairoButton
                    label="Stop QR Session"
                    variant="danger"
                    loading={busyAction === 'qr-stop'}
                    onPress={handleStopQr}
                  />
                </View>
              ) : (
                <KairoButton
                  label="Start Rotating QR Session"
                  variant="dark"
                  loading={busyAction === 'qr-start'}
                  onPress={handleStartQr}
                />
              )}
            </View>

            {/* NFC Attendance Session */}
            <View style={styles.panel}>
              <View style={styles.panelHead}>
                <Text style={styles.panelTitle}>NFC Attendance</Text>
                <StatusPill label={nfcSession.active ? 'Active' : 'Off'} tone={nfcSession.active ? 'success' : 'neutral'} />
              </View>
              <Text style={styles.panelSub}>
                Uses server-signed, expiring challenges (never static tag UIDs).
              </Text>

              {nfcSession.active ? (
                <View style={styles.nfcBox}>
                  <Text style={styles.expiryText}>
                    Expires {formatDate(nfcSession.expiresAt)} {formatTime(nfcSession.expiresAt)}
                  </Text>
                  <KairoButton
                    label="Write Challenge to NFC Tag ◉"
                    variant="accent"
                    loading={busyAction === 'nfc-write'}
                    onPress={handleWriteNfcTag}
                  />
                  <View style={styles.rowBtns}>
                    <KairoButton
                      label="Rotate Challenge"
                      variant="light"
                      loading={busyAction === 'nfc-rotate'}
                      onPress={handleRotateNfc}
                      style={{ flex: 1 }}
                    />
                    <KairoButton
                      label="Stop NFC"
                      variant="danger"
                      loading={busyAction === 'nfc-stop'}
                      onPress={handleStopNfc}
                      style={{ flex: 1 }}
                    />
                  </View>
                </View>
              ) : (
                <KairoButton
                  label="Start NFC Attendance Session"
                  variant="dark"
                  loading={busyAction === 'nfc-start'}
                  onPress={handleStartNfc}
                />
              )}
            </View>

            {/* Public Mint Link */}
            {dashboard.event.listed && dashboard.event.approval === 'approved' ? (
              <View style={styles.panel}>
                <Text style={styles.panelTitle}>Public Mint Link</Text>
                <Text style={styles.mono} selectable>{publicLink}</Text>
                <View style={styles.rowBtns}>
                  <KairoButton
                    label="Copy Link"
                    variant="light"
                    onPress={async () => {
                      await Clipboard.setStringAsync(publicLink);
                      showToast('Public mint link copied');
                    }}
                    style={{ flex: 1 }}
                  />
                  <KairoButton
                    label="Share ↗"
                    variant="dark"
                    onPress={() => Share.share({ message: `Claim your ${dashboard.event.title} POAP on Kairo: ${publicLink}` })}
                    style={{ flex: 1 }}
                  />
                </View>
              </View>
            ) : null}

            {/* Single-use Recipient Links */}
            <View style={styles.panel}>
              <Text style={styles.panelTitle}>Single-use Recipient Links</Text>
              <KairoField
                label="Paste email,role CSV"
                value={csvInput}
                onChangeText={setCsvInput}
                multiline
                placeholder={`email,role\nalex@campus.edu,Attendee`}
              />
              <View style={styles.rowBtns}>
                <KairoButton label="Pick CSV" variant="light" onPress={handlePickCsv} style={{ flex: 1 }} />
                <KairoButton
                  label="Create Links"
                  variant="dark"
                  loading={busyAction === 'links'}
                  onPress={handleIssueLinks}
                  style={{ flex: 1 }}
                />
              </View>

              {issuedLinks.map((row, idx) => (
                <View key={idx} style={styles.txRow}>
                  <Text style={styles.txMain}>{row.email} ({row.role})</Text>
                  <Pressable
                    onPress={async () => {
                      await Clipboard.setStringAsync(row.link);
                      showToast('Invite link copied');
                    }}
                  >
                    <Text style={styles.copyLink}>Copy</Text>
                  </Pressable>
                </View>
              ))}

              {links.slice(0, 8).map(link => (
                <View key={link.id} style={styles.txRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.txMain}>{link.email || 'Email deleted'}</Text>
                    <Text style={styles.txSub}>{link.revoked_at ? 'Revoked' : link.state}</Text>
                  </View>
                  {link.state === 'issued' ? (
                    <Pressable
                      onPress={async () => {
                        await kairoApi.linkAction(link.id, 'revoke');
                        await loadAll();
                      }}
                    >
                      <Text style={styles.dangerLink}>Revoke</Text>
                    </Pressable>
                  ) : null}
                </View>
              ))}
            </View>

            {/* Transactions */}
            <View style={styles.panel}>
              <Text style={styles.panelTitle}>Transactions</Text>
              {transactions.length ? (
                transactions.slice(0, 15).map(tx => (
                  <View key={tx.id} style={styles.txRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.txMain}>{shortAddress(tx.wallet)} · {tx.method}</Text>
                      <Text style={styles.txSub}>
                        {tx.status}{tx.token_id ? ` · Token #${tx.token_id}` : ''}{tx.error ? ` · ${tx.error}` : ''}
                      </Text>
                    </View>
                    {tx.status === 'failed' ? (
                      <Pressable
                        onPress={async () => {
                          await kairoApi.retryClaim(tx.id);
                          await loadAll();
                          showToast('Mint retry queued');
                        }}
                      >
                        <Text style={styles.copyLink}>Retry</Text>
                      </Pressable>
                    ) : null}
                  </View>
                ))
              ) : (
                <Text style={styles.panelSub}>No claims yet.</Text>
              )}
            </View>

            {/* Edit Event Details */}
            {!dashboard.event.deleted ? (
              <View style={styles.panel}>
                <Text style={styles.panelTitle}>Edit Event Details</Text>
                <KairoField label="Title" value={editTitle} onChangeText={setEditTitle} />
                <KairoField label="Description" value={editDesc} onChangeText={setEditDesc} multiline />
                <KairoField label="Venue" value={editVenue} onChangeText={setEditVenue} />
                <KairoButton
                  label="Save event details"
                  variant="dark"
                  loading={busyAction === 'edit'}
                  onPress={handleSaveEdit}
                />
                {dashboard.event.organizer.toLowerCase() === session?.wallet?.toLowerCase() ? (
                  <KairoButton label="Delete event listing" variant="danger" onPress={handleDeleteEvent} />
                ) : null}
              </View>
            ) : null}
          </>
        ) : null}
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
  title: { fontFamily: FONTS.headingBold, fontSize: 26, color: COLORS.ink },
  statsGrid: { flexDirection: 'row', gap: 8 },
  statCard: {
    flex: 1,
    backgroundColor: COLORS.paper,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.line,
    alignItems: 'center',
  },
  statVal: { fontFamily: FONTS.headingBold, fontSize: 22, color: COLORS.ink },
  statLabel: { fontFamily: FONTS.body, fontSize: 11, color: COLORS.muted },
  panel: {
    backgroundColor: COLORS.paper,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.line,
    gap: 10,
  },
  panelHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  panelTitle: { fontFamily: FONTS.headingBold, fontSize: 19, color: COLORS.ink },
  panelSub: { fontFamily: FONTS.body, fontSize: 13, color: COLORS.muted },
  qrLiveBox: { alignItems: 'center', gap: 10, paddingTop: 6 },
  countdownText: { fontFamily: FONTS.headingBold, fontSize: 16, color: COLORS.ink },
  expiryText: { fontFamily: FONTS.body, fontSize: 12, color: COLORS.muted },
  nfcBox: { gap: 10 },
  rowBtns: { flexDirection: 'row', gap: 10 },
  mono: { fontFamily: FONTS.bodyMedium, fontSize: 12, color: COLORS.ink, backgroundColor: COLORS.bg, padding: 10, borderRadius: 6 },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
  },
  txMain: { fontFamily: FONTS.bodySemi, fontSize: 13, color: COLORS.ink },
  txSub: { fontFamily: FONTS.body, fontSize: 12, color: COLORS.muted },
  copyLink: { fontFamily: FONTS.bodyBold, fontSize: 12, color: COLORS.ink },
  dangerLink: { fontFamily: FONTS.bodyBold, fontSize: 12, color: COLORS.danger },
});
