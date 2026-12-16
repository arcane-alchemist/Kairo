import {Pressable} from '../components/Motion';
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { EventArtwork } from '../components/EventCard';
import { KairoButton, KairoField, StatusPill } from '../components/KairoUI';
import { WalletSheet } from '../components/WalletSheet';
import { kairoApi } from '../lib/api';
import { useKairo } from '../lib/kairo-context';
import { COLORS, FONTS, RADIUS, SPACING } from '../theme/tokens';

const DRAFT_KEY = 'kairo_event_draft_v1';

interface RoleDesignState {
  cap: string;
  image?: string;
  uri?: string;
  animationUrl?: string;
  localPreview?: string;
  generatedName?: string;
  generatedDescription?: string;
}

function defaultIso(offsetHours: number) {
  const d = new Date(Date.now() + offsetHours * 3600 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function parseDateTime(input: string): number {
  const normalized = input.trim().replace(' ', 'T');
  const ms = Date.parse(normalized);
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : NaN;
}

function makeUuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export default function CreateEventScreen() {
  const form = React.useRef<ScrollView>(null);
  const artworkTop = React.useRef(0);
  const { config, session, showToast, refreshAll } = useKairo();
  const categories = config?.categories || ['Technology', 'Arts', 'Community', 'Hackathon', 'Workshop'];

  const [title, setTitle] = useState('');
  const [club, setClub] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(categories[0]);
  const [campus, setCampus] = useState('');
  const [rolesText, setRolesText] = useState('Attendee');
  const [venue, setVenue] = useState('');
  const [startsAtText, setStartsAtText] = useState(() => defaultIso(1));
  const [endsAtText, setEndsAtText] = useState(() => defaultIso(4));
  const [mintStartsText, setMintStartsText] = useState(() => defaultIso(1));
  const [mintEndsText, setMintEndsText] = useState(() => defaultIso(168));
  const [designs, setDesigns] = useState<Record<string, RoleDesignState>>({});
  const [busyRole, setBusyRole] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [publishStatus, setPublishStatus] = useState('');
  const [walletSheetOpen, setWalletSheetOpen] = useState(false);

  // Restore saved text draft on mount
  useEffect(() => {
    SecureStore.getItemAsync(DRAFT_KEY)
      .then(raw => {
        if (!raw) return;
        const d = JSON.parse(raw);
        if (d.title) setTitle(d.title);
        if (d.club) setClub(d.club);
        if (d.description) setDescription(d.description);
        if (d.category) setCategory(d.category);
        if (d.campus) setCampus(d.campus);
        if (d.rolesText) setRolesText(d.rolesText);
        if (d.venue) setVenue(d.venue);
      })
      .catch(() => {});
  }, []);

  // Save text draft automatically (never save files or credentials)
  useEffect(() => {
    const timer = setTimeout(() => {
      SecureStore.setItemAsync(
        DRAFT_KEY,
        JSON.stringify({ title, club, description, category, campus, rolesText, venue })
      ).catch(() => {});
    }, 400);
    return () => clearTimeout(timer);
  }, [title, club, description, category, campus, rolesText, venue]);

  const roles = useMemo(() => {
    const list = [...new Set(rolesText.split(',').map(r => r.trim()).filter(Boolean))];
    return list.slice(0, 8);
  }, [rolesText]);

  const getDesign = (role: string): RoleDesignState => designs[role] || { cap: '50' };

  const updateDesign = (role: string, patch: Partial<RoleDesignState>) => {
    setDesigns(prev => ({
      ...prev,
      [role]: { ...(prev[role] || { cap: '50' }), ...patch },
    }));
  };

  const handleClearDraft = () => {
    Alert.alert('Clear form', 'Clear your event details and badge designs?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear',
        style: 'destructive',
        onPress: () => {
          setTitle('');
          setClub('');
          setDescription('');
          setCampus('');
          setRolesText('Attendee');
          setVenue('');
          setDesigns({});
          SecureStore.deleteItemAsync(DRAFT_KEY).catch(() => {});
        },
      },
    ]);
  };

  const handleGenerateBadge = async (role: string) => {
    if (!session) {
      setWalletSheetOpen(true);
      return;
    }
    if (title.trim().length < 3 || description.trim().length < 3) {
      showToast('Add a title and description (min 3 chars) first.');
      return;
    }
    setBusyRole(role);
    try {
      const res = await kairoApi.uploadArtwork({
        name: title.trim(),
        description: description.trim(),
        role,
      });
      updateDesign(role, {
        image: res.image,
        uri: res.uri,
        animationUrl: res.animationUrl,
        localPreview: res.image,
        generatedName: title.trim(),
        generatedDescription: description.trim(),
      });
      showToast(`${role} POAP generated!`);
    } catch (err: any) {
      showToast(err?.message || 'Could not generate POAP artwork.');
    } finally {
      setBusyRole(null);
    }
  };

  const handlePickImage = async (role: string) => {
    if (!session) {
      setWalletSheetOpen(true);
      return;
    }
    if (title.trim().length < 3 || description.trim().length < 3) {
      showToast('Add a title and description (min 3 chars) first.');
      return;
    }
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      showToast('Media library permission is required to pick artwork.');
      return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
      base64: true,
    });
    if (picked.canceled || !picked.assets[0]?.base64) return;
    const asset = picked.assets[0];
    const mime = asset.mimeType === 'image/png' ? 'image/png' : 'image/jpeg';
    const dataUrl = `data:${mime};base64,${asset.base64}`;

    setBusyRole(role);
    try {
      const res = await kairoApi.uploadArtwork({
        name: title.trim(),
        description: description.trim(),
        role,
        image: dataUrl,
      });
      updateDesign(role, {
        image: res.image,
        uri: res.uri,
        localPreview: res.image,
        generatedName: title.trim(),
        generatedDescription: description.trim(),
      });
      showToast(`${role} artwork uploaded!`);
    } catch (err: any) {
      showToast(err?.message || 'Could not upload artwork.');
    } finally {
      setBusyRole(null);
    }
  };

  const handlePublish = async () => {
    if (!session) {
      setWalletSheetOpen(true);
      return;
    }
    if (title.trim().length < 3 || club.trim().length < 2 || description.trim().length < 3 || venue.trim().length < 2) {
      showToast('Fill in title, club, description, and venue.');
      return;
    }
    if (!roles.length || roles.some(r => r.length > 40)) {
      showToast('Enter 1–8 roles, each up to 40 characters.');
      return;
    }

    const eventStartsAt = parseDateTime(startsAtText);
    const eventEndsAt = parseDateTime(endsAtText);
    const mintStartsAt = parseDateTime(mintStartsText);
    const mintEndsAt = parseDateTime(mintEndsText);

    if (
      ![eventStartsAt, eventEndsAt, mintStartsAt, mintEndsAt].every(Number.isFinite) ||
      eventStartsAt >= eventEndsAt ||
      mintStartsAt >= mintEndsAt
    ) {
      showToast('Check your event and minting dates (YYYY-MM-DD HH:MM).');
      return;
    }

    const roleArtwork = [];
    for (const role of roles) {
      const d = getDesign(role);
      const cap = Number(d.cap);
      if (!Number.isInteger(cap) || cap < 1 || cap > 10000) {
        showToast(`Enter 1–10,000 drops for ${role}.`);
        return;
      }
      if (!d.uri || !d.image || d.generatedName !== title.trim() || d.generatedDescription !== description.trim()) {
        showToast(`Generate or upload badge artwork for ${role} with the current title & description.`);
        return;
      }
      roleArtwork.push({
        role,
        cap,
        image: d.image,
        uri: d.uri,
        ...(d.animationUrl ? { animationUrl: d.animationUrl } : {}),
      });
    }

    setPublishing(true);
    setPublishStatus('Submitting to Kairo relayer…');
    try {
      const pubId = makeUuid();
      await kairoApi.publishEvent({
        id: pubId,
        title: title.trim(),
        description: description.trim(),
        club: club.trim(),
        category,
        campus: campus.trim(),
        venue: venue.trim(),
        approximateAttendees: Math.max(...roleArtwork.map(r => r.cap)),
        eventStartsAt,
        eventEndsAt,
        mintStartsAt,
        mintEndsAt,
        roleArtwork,
      });

      setPublishStatus('Confirming on Sepolia…');
      for (let i = 0; i < 12; i++) {
        await new Promise(r => setTimeout(r, 4000));
        const progress = await kairoApi.getPublication(pubId);
        if (progress.status === 'live') {
          await SecureStore.deleteItemAsync(DRAFT_KEY).catch(() => {});
          await refreshAll();
          showToast('Event published! Awaiting super-admin approval.');
          const createdId = progress.events[0]?.id;
          if (createdId) router.replace(`/manage/${createdId}`);
          else router.replace('/(tabs)/organize');
          return;
        }
        if (progress.status === 'failed') {
          throw new Error(progress.error || 'Publication failed on-chain.');
        }
      }
      showToast('Saved! Track progress in Organizer Studio.');
      router.replace('/(tabs)/organize');
    } catch (err: any) {
      setPublishStatus(err?.message || 'Publication failed.');
      showToast(err?.message || 'Could not publish event.');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()}>
          <Text style={styles.backText}>← Studio</Text>
        </Pressable>
        <Pressable accessibilityRole="button" hitSlop={8} onPress={() => form.current?.scrollTo({ y: artworkTop.current })}>
          <Text style={styles.backText}>Artwork {roles.filter(role => getDesign(role).uri).length}/{roles.length} ↓</Text>
        </Pressable>
        <Pressable onPress={handleClearDraft}>
          <Text style={styles.clearText}>Clear form</Text>
        </Pressable>
      </View>

      <ScrollView ref={form} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>ORGANIZER STUDIO / EVENT EDITOR</Text>
        <Text style={styles.title}>Give your event a little forever.</Text>

        <View style={styles.card}>
          <KairoField label="Event title" value={title} onChangeText={setTitle} placeholder="Hackathon 2026" />
          <KairoField label="Club or community" value={club} onChangeText={setClub} placeholder="The Coding Club" />
          <KairoField
            label="Description"
            value={description}
            onChangeText={setDescription}
            multiline
            placeholder="What makes this moment special?"
          />

          <Text style={styles.label}>Category</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catRow}>
            {categories.map(cat => (
              <Pressable
                key={cat}
                onPress={() => setCategory(cat)}
                style={[styles.catChip, category === cat && styles.catChipActive]}
              >
                <Text style={[styles.catText, category === cat && styles.catTextActive]}>{cat}</Text>
              </Pressable>
            ))}
          </ScrollView>

          <KairoField label="Campus" value={campus} onChangeText={setCampus} placeholder="Main Campus" />
          <KairoField label="Venue" value={venue} onChangeText={setVenue} placeholder="Innovation Lab, Block A" />
          <KairoField
            label="Participation roles (comma-separated, max 8)"
            value={rolesText}
            onChangeText={setRolesText}
            placeholder="Attendee, Speaker, Organizer"
          />
          <KairoField
            label="Event starts (YYYY-MM-DD HH:MM)"
            value={startsAtText}
            onChangeText={setStartsAtText}
          />
          <KairoField
            label="Event ends (YYYY-MM-DD HH:MM)"
            value={endsAtText}
            onChangeText={setEndsAtText}
          />
          <KairoField
            label="Minting opens (YYYY-MM-DD HH:MM)"
            value={mintStartsText}
            onChangeText={setMintStartsText}
          />
          <KairoField
            label="Minting closes (YYYY-MM-DD HH:MM)"
            value={mintEndsText}
            onChangeText={setMintEndsText}
          />
        </View>

        <Text onLayout={e => { artworkTop.current = e.nativeEvent.layout.y; }} style={styles.sectionHeading}>Badge Artwork per Role</Text>
        {roles.map(role => {
          const d = getDesign(role);
          const isBusy = busyRole === role;
          return (
            <View key={role} style={styles.roleCard}>
              <View style={styles.roleHeader}>
                <Text style={styles.roleTitle}>{role} POAP</Text>
                {d.uri ? <StatusPill label="Ready" tone="success" /> : <StatusPill label="Needs design" tone="warning" />}
              </View>

              <KairoField
                label="Supply cap (1–10,000)"
                value={d.cap}
                onChangeText={val => updateDesign(role, { cap: val })}
                keyboardType="numeric"
              />

              {d.localPreview ? (
                <View style={styles.previewWrap}>
                  <EventArtwork uri={d.localPreview} size={140} />
                </View>
              ) : null}

              <View style={styles.roleBtns}>
                <KairoButton
                  label="Generate POAP ✧"
                  variant="accent"
                  loading={isBusy}
                  onPress={() => handleGenerateBadge(role)}
                  style={{ flex: 1 }}
                />
                <KairoButton
                  label="Upload image"
                  variant="light"
                  disabled={isBusy}
                  onPress={() => handlePickImage(role)}
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          );
        })}

        {publishStatus ? (
          <View style={styles.statusBox}>
            <Text style={styles.statusText}>{publishStatus}</Text>
          </View>
        ) : null}

        <KairoButton
          label={session ? 'Publish event on Sepolia ↗' : 'Connect wallet to publish ↗'}
          variant="dark"
          loading={publishing}
          onPress={handlePublish}
        />
      </ScrollView>
      <WalletSheet visible={walletSheetOpen} onClose={() => setWalletSheetOpen(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  backText: { fontFamily: FONTS.bodySemi, fontSize: 15, color: COLORS.ink },
  clearText: { fontFamily: FONTS.bodyMedium, fontSize: 13, color: COLORS.danger },
  content: { padding: SPACING.lg, paddingBottom: 40, gap: SPACING.md },
  eyebrow: { fontFamily: FONTS.bodySemi, fontSize: 10, letterSpacing: 1.3, color: COLORS.muted },
  title: { fontFamily: FONTS.headingBold, fontSize: 28, letterSpacing: -0.8, color: COLORS.ink },
  card: {
    backgroundColor: COLORS.paper,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  label: { fontFamily: FONTS.bodySemi, fontSize: 13, color: COLORS.ink, marginBottom: 8 },
  catRow: { gap: 8, marginBottom: SPACING.md },
  catChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.bg,
  },
  catChipActive: { backgroundColor: COLORS.ink, borderColor: COLORS.ink },
  catText: { fontFamily: FONTS.bodyMedium, fontSize: 12, color: COLORS.ink },
  catTextActive: { color: COLORS.paper },
  sectionHeading: { fontFamily: FONTS.headingBold, fontSize: 20, color: COLORS.ink, marginTop: 4 },
  roleCard: {
    backgroundColor: COLORS.paper,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.line,
    gap: 10,
  },
  roleHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  roleTitle: { fontFamily: FONTS.headingBold, fontSize: 18, color: COLORS.ink },
  previewWrap: { alignItems: 'center', paddingVertical: 8 },
  roleBtns: { flexDirection: 'row', gap: 10 },
  statusBox: {
    backgroundColor: COLORS.paper,
    padding: SPACING.md,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  statusText: { fontFamily: FONTS.bodyMedium, fontSize: 13, color: COLORS.ink },
});
