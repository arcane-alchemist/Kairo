import {Pressable} from '../components/Motion';
import React, { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getAddress } from 'ethers';
import { router } from 'expo-router';
import { EmptyState, ErrorBanner, KairoButton, KairoField, LoadingBlock, StatusPill } from '../components/KairoUI';
import { kairoApi } from '../lib/api';
import { useKairo } from '../lib/kairo-context';
import { shortAddress } from '../lib/student-model';
import type { KairoEvent, PoapRequestRow } from '../lib/types';
import { COLORS, FONTS, RADIUS, SPACING } from '../theme/tokens';

export default function AdminPanelScreen() {
  const { session, showToast, refreshAll } = useKairo();
  const [events, setEvents] = useState<KairoEvent[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [requests, setRequests] = useState<PoapRequestRow[]>([]);
  const [system, setSystem] = useState<any>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [directWallet, setDirectWallet] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAdmin = useCallback(async () => {
    if (!session?.admin) {
      setLoading(false);
      return;
    }
    setError('');
    try {
      const [evRes, sysRes] = await Promise.all([
        kairoApi.getAdminEvents(0),
        kairoApi.getAdminSystem().catch(() => null),
      ]);
      setEvents(evRes.events);
      setSystem(sysRes);
      const firstId = selectedId || evRes.events[0]?.id || null;
      setSelectedId(firstId);
      if (firstId) {
        const reqRes = await kairoApi.getEventRequests(firstId, 0, false);
        setRequests(reqRes.rows);
      }
    } catch (err: any) {
      setError(err?.message || 'Could not load admin panel.');
    } finally {
      setLoading(false);
    }
  }, [session, selectedId]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadAdmin();
    }, 0);
    return () => clearTimeout(t);
  }, [loadAdmin]);

  const selectedEvent = events.find(e => e.id === selectedId);

  const moderate = async (action: 'verify' | 'pause' | 'resume' | 'reject') => {
    if (!selectedId) return;
    try {
      await kairoApi.moderateEvent('admin', selectedId, action === 'reject' ? { action, reason: rejectReason.trim() } : { action });
      showToast(`Admin action (${action}) saved.`);
      await Promise.all([loadAdmin(), refreshAll()]);
    } catch (err: any) {
      showToast(err?.message || 'Admin action failed.');
    }
  };

  const handleDirectMint = async () => {
    if (!selectedId) return;
    try {
      const addr = getAddress(directWallet.trim());
      await kairoApi.directAdminMint(selectedId, addr);
      setDirectWallet('');
      showToast(`POAP mint queued for ${shortAddress(addr)}`);
      await loadAdmin();
    } catch (err: any) {
      showToast(err?.message || 'Direct mint failed.');
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()}>
          <Text style={styles.backText}>← Back</Text>
        </Pressable>
        <Text style={styles.topTitle}>Super Admin Panel</Text>
        <View style={{ width: 48 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={loadAdmin} tintColor={COLORS.ink} />}
      >
        {!session?.admin ? (
          <EmptyState
            title="Super admin access required"
            message="Connect with an authorized admin wallet on Sepolia to review events and POAP requests."
          />
        ) : error ? (
          <ErrorBanner message={error} onRetry={loadAdmin} />
        ) : loading && !events.length ? (
          <LoadingBlock label="Loading admin workspace…" />
        ) : (
          <>
            {system ? (
              <View style={styles.panel}>
                <Text style={styles.panelTitle}>Gas & Network</Text>
                <Text style={styles.sub}>Relayer: {shortAddress(system.relayer)}</Text>
                <Text style={styles.sub}>Balance: {Number(system.balanceETH || 0).toFixed(4)} Sepolia ETH</Text>
              </View>
            ) : null}

            <Text style={styles.sectionLabel}>SELECT EVENT</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {events.map(ev => (
                <Pressable
                  key={ev.id}
                  onPress={() => setSelectedId(ev.id)}
                  style={[styles.chip, selectedId === ev.id && styles.chipActive]}
                >
                  <Text style={[styles.chipText, selectedId === ev.id && styles.chipTextActive]}>
                    {ev.title} ({ev.pendingRequests || 0})
                  </Text>
                </Pressable>
              ))}
            </ScrollView>

            {selectedEvent ? (
              <>
                <View style={styles.panel}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.panelTitle}>{selectedEvent.title}</Text>
                    <StatusPill
                      label={selectedEvent.approval}
                      tone={selectedEvent.approval === 'approved' ? 'success' : 'warning'}
                    />
                  </View>
                  <View style={styles.btnRow}>
                    <KairoButton
                      label="Approve"
                      variant="dark"
                      disabled={selectedEvent.approval === 'approved'}
                      onPress={() => moderate('verify')}
                      style={{ flex: 1 }}
                    />
                    <KairoButton
                      label={selectedEvent.paused ? 'Resume' : 'Pause'}
                      variant="light"
                      onPress={() => moderate(selectedEvent.paused ? 'resume' : 'pause')}
                      style={{ flex: 1 }}
                    />
                  </View>
                  <KairoField
                    label="Rejection reason"
                    value={rejectReason}
                    onChangeText={setRejectReason}
                    placeholder="Reason if rejecting…"
                  />
                  <KairoButton
                    label="Reject Event"
                    variant="danger"
                    disabled={!rejectReason.trim()}
                    onPress={() => moderate('reject')}
                  />
                </View>

                <View style={styles.panel}>
                  <Text style={styles.panelTitle}>Direct Mint to Address</Text>
                  <KairoField
                    label="Recipient Ethereum address"
                    value={directWallet}
                    onChangeText={setDirectWallet}
                    placeholder="0x…"
                    autoCapitalize="none"
                  />
                  <KairoButton label="Mint POAP ↗" variant="dark" onPress={handleDirectMint} />
                </View>

                <View style={styles.panel}>
                  <Text style={styles.panelTitle}>POAP Requests</Text>
                  {requests.length ? (
                    requests.map(req => (
                      <View key={req.id} style={styles.reqRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.reqWallet}>{shortAddress(req.wallet)}</Text>
                          <Text style={styles.sub}>{req.status}{req.mint_status ? ` · ${req.mint_status}` : ''}</Text>
                        </View>
                        {req.status === 'pending' ? (
                          <View style={styles.btnRow}>
                            <KairoButton
                              label="Accept"
                              variant="accent"
                              onPress={async () => {
                                await kairoApi.reviewPoapRequest(selectedEvent.id, req.id, 'accept');
                                showToast('Request accepted. Mint queued.');
                                await loadAdmin();
                              }}
                            />
                            <KairoButton
                              label="Reject"
                              variant="danger"
                              onPress={async () => {
                                await kairoApi.reviewPoapRequest(selectedEvent.id, req.id, 'reject');
                                showToast('Request rejected.');
                                await loadAdmin();
                              }}
                            />
                          </View>
                        ) : null}
                      </View>
                    ))
                  ) : (
                    <Text style={styles.sub}>No POAP requests for this event.</Text>
                  )}
                </View>
              </>
            ) : null}
          </>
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
  sectionLabel: { fontFamily: FONTS.bodySemi, fontSize: 10, letterSpacing: 1.2, color: COLORS.muted },
  chips: { gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.paper,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  chipActive: { backgroundColor: COLORS.ink, borderColor: COLORS.ink },
  chipText: { fontFamily: FONTS.bodySemi, fontSize: 12, color: COLORS.ink },
  chipTextActive: { color: COLORS.paper },
  panel: {
    backgroundColor: COLORS.paper,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.line,
    gap: 10,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  panelTitle: { fontFamily: FONTS.headingBold, fontSize: 19, color: COLORS.ink },
  sub: { fontFamily: FONTS.body, fontSize: 13, color: COLORS.muted },
  btnRow: { flexDirection: 'row', gap: 8 },
  reqRow: {
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
    gap: 8,
  },
  reqWallet: { fontFamily: FONTS.bodySemi, fontSize: 14, color: COLORS.ink },
});
