import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type TextProps, type ViewProps } from 'react-native';

import { BandStyle, Space, useTheme } from '@/constants/theme';
import { bandIcon, type Band } from '@/data/latest';

type Kind = 'title' | 'heading' | 'body' | 'small' | 'kicker' | 'big';

export function Txt({ kind = 'body', muted, style, ...rest }: TextProps & { kind?: Kind; muted?: boolean }) {
  const t = useTheme();
  return <Text style={[{ color: muted ? t.ink2 : t.ink }, text[kind], style]} {...rest} />;
}

export function Card({ style, ...rest }: ViewProps) {
  const t = useTheme();
  return <View style={[card.base, { backgroundColor: t.surface, borderColor: t.hair }, style]} {...rest} />;
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={card.section}>
      <Txt kind="heading" accessibilityRole="header">{title}</Txt>
      {children}
    </View>
  );
}

/** The rating as a coloured pill: icon, number and, in the larger size, the word. */
export function RatingPill({ rating, band, label, compact }: { rating: number; band: Band; label?: string; compact?: boolean }) {
  const { bg, fg } = BandStyle[band];
  return (
    <View
      style={[pill.base, { backgroundColor: bg }, compact && pill.compact]}
      accessible
      accessibilityLabel={`${rating.toFixed(1)} out of 10${label ? `, ${label}` : ''}`}>
      <Text style={[pill.text, { color: fg }, compact && pill.textCompact]}>
        {bandIcon(band)} {rating.toFixed(1)}
        {!compact && label ? `  ${label}` : ''}
      </Text>
    </View>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  const t = useTheme();
  return (
    <View style={[card.notice, { borderColor: t.hair, backgroundColor: t.surface }]} accessibilityRole="alert">
      <Txt kind="small" muted>{children}</Txt>
    </View>
  );
}

const text = StyleSheet.create({
  title: { fontSize: 28, lineHeight: 34, fontWeight: '700' },
  heading: { fontSize: 19, lineHeight: 25, fontWeight: '600' },
  body: { fontSize: 16, lineHeight: 23 },
  small: { fontSize: 13, lineHeight: 18 },
  kicker: { fontSize: 12, lineHeight: 16, letterSpacing: 1.2, textTransform: 'uppercase' },
  big: { fontSize: 40, lineHeight: 46, fontWeight: '700', fontVariant: ['tabular-nums'] },
});

const card = StyleSheet.create({
  base: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, padding: Space.m },
  section: { gap: Space.s, marginTop: Space.l },
  notice: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, padding: Space.s + 2, marginBottom: Space.m },
});

const pill = StyleSheet.create({
  base: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  compact: { paddingHorizontal: 9, paddingVertical: 3 },
  text: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  textCompact: { fontSize: 13 },
});
