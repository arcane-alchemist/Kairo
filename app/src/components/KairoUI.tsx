import { Pressable } from './Motion';
import React from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
  type ViewStyle,
} from 'react-native';
import { COLORS, FONTS, RADIUS, SPACING } from '../theme/tokens';

export function KairoButton({
  label,
  onPress,
  variant = 'dark',
  disabled = false,
  loading = false,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: 'dark' | 'light' | 'outline' | 'accent' | 'danger';
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
}) {
  const bg =
    variant === 'dark'
      ? COLORS.violet
      : variant === 'accent'
        ? COLORS.iris
        : variant === 'danger'
          ? COLORS.danger
          : variant === 'outline'
            ? 'transparent'
            : COLORS.paper;

  const fg = variant === 'dark' || variant === 'danger' ? COLORS.paper : COLORS.ink;

  const borderColor = variant === 'outline' ? COLORS.ink : variant === 'light' ? COLORS.line : 'transparent';

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: bg,
          borderColor,
          borderWidth: variant === 'outline' || variant === 'light' ? 1 : 0,
        },
        variant === 'accent' && { borderWidth: 1, borderBottomWidth: 4, borderColor: COLORS.action },
        pressed && !disabled && !loading ? styles.buttonPressed : null,
        (disabled || loading) && styles.buttonDisabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : (
        <Text style={[styles.buttonText, { color: fg }]}>{label}</Text>
      )}
    </Pressable>
  );
}

export function StatusPill({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'accent';
}) {
  const palette =
    tone === 'success'
      ? { bg: COLORS.successBg, fg: COLORS.success }
      : tone === 'warning'
        ? { bg: COLORS.warningBg, fg: COLORS.warning }
        : tone === 'danger'
          ? { bg: COLORS.dangerBg, fg: COLORS.danger }
          : tone === 'accent'
            ? { bg: COLORS.accent, fg: COLORS.ink }
            : { bg: COLORS.bg, fg: COLORS.ink };

  return (
    <View style={[styles.pill, { backgroundColor: palette.bg }]}>
      <Text style={[styles.pillText, { color: palette.fg }]}>{label}</Text>
    </View>
  );
}

export function LoadingBlock({ label = 'Loading…' }: { label?: string }) {
  return (
    <View style={styles.loadingBox} accessibilityRole="progressbar" accessibilityLabel={label}>
      <ActivityIndicator size="small" color={COLORS.ink} />
      <Text style={styles.loadingText}>{label}</Text>
    </View>
  );
}

export function EmptyState({
  title,
  message,
  actionLabel,
  onAction,
}: {
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.emptyBox}>
      <Text style={styles.emptySpark}>✧</Text>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyBody}>{message}</Text>
      {actionLabel && onAction ? (
        <KairoButton label={actionLabel} onPress={onAction} variant="dark" style={styles.emptyBtn} />
      ) : null}
    </View>
  );
}

export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View style={styles.errorBox} accessibilityRole="alert">
      <Text style={styles.errorText}>{message}</Text>
      {onRetry ? (
        <Pressable onPress={onRetry} style={styles.retryChip} accessibilityRole="button">
          <Text style={styles.retryText}>Retry ↻</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function KairoField({
  label,
  hint,
  ...inputProps
}: {
  label: string;
  hint?: string;
} & TextInputProps) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        placeholderTextColor={COLORS.muted}
        {...inputProps}
        style={[styles.input, inputProps.multiline ? styles.textarea : null, inputProps.style]}
      />
      {hint ? <Text style={styles.fieldHint}>{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 50,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.md,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  buttonPressed: {
    opacity: 0.88,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonText: {
    fontFamily: FONTS.bodySemi,
    fontSize: 15,
  },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    alignSelf: 'flex-start',
  },
  pillText: {
    fontFamily: FONTS.bodySemi,
    fontSize: 11,
  },
  loadingBox: {
    padding: SPACING.xxl,
    backgroundColor: COLORS.paper,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.line,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 14,
    color: COLORS.ink,
  },
  emptyBox: {
    padding: SPACING.xxl,
    backgroundColor: COLORS.paper,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.lineStrong,
    alignItems: 'center',
  },
  emptySpark: {
    fontSize: 28,
    color: COLORS.ink,
    marginBottom: 8,
  },
  emptyTitle: {
    fontFamily: FONTS.headingBold,
    fontSize: 20,
    color: COLORS.ink,
    textAlign: 'center',
    marginBottom: 6,
  },
  emptyBody: {
    fontFamily: FONTS.body,
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.muted,
    textAlign: 'center',
  },
  emptyBtn: {
    marginTop: SPACING.lg,
  },
  errorBox: {
    backgroundColor: COLORS.dangerBg,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  errorText: {
    flex: 1,
    fontFamily: FONTS.bodyMedium,
    fontSize: 13,
    color: COLORS.danger,
  },
  retryChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: COLORS.paper,
    borderRadius: RADIUS.sm,
  },
  retryText: {
    fontFamily: FONTS.bodySemi,
    fontSize: 12,
    color: COLORS.ink,
  },
  field: {
    gap: 6,
    marginBottom: SPACING.md,
  },
  fieldLabel: {
    fontFamily: FONTS.bodySemi,
    fontSize: 13,
    color: COLORS.ink,
  },
  input: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: FONTS.body,
    fontSize: 15,
    color: COLORS.ink,
    minHeight: 48,
  },
  textarea: {
    minHeight: 96,
    textAlignVertical: 'top',
  },
  fieldHint: {
    fontFamily: FONTS.body,
    fontSize: 12,
    color: COLORS.muted,
  },
});
