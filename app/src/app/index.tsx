import { useRouter } from 'expo-router';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Notice, RatingPill, Txt } from '@/components/ui';
import { Space, useTheme } from '@/constants/theme';
import { ageLabel, ageMinutes, formatSurf, isOld, type BreakRow, type Latest } from '@/data/latest';
import { useLatest } from '@/data/use-latest';

function Row({ row, latest }: { row: BreakRow; latest: Latest }) {
  const t = useTheme();
  const router = useRouter();
  const surf = latest.spots[row.slug]?.now?.surfFt ?? null;
  const detail = [row.area, surf ? `surf ${formatSurf(surf)}` : '', row.size ? `${row.size} swell` : ''].filter(Boolean).join(' · ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${row.name}, ${row.rating.toFixed(1)} out of 10, ${row.label}`}
      onPress={() => router.push({ pathname: '/break/[slug]', params: { slug: row.slug } })}
      style={({ pressed }) => [styles.row, { borderColor: t.hair, opacity: pressed ? 0.6 : 1 }]}>
      <View style={styles.rowText}>
        <Txt kind="heading">{row.name}</Txt>
        <Txt kind="small" muted numberOfLines={1}>{detail}</Txt>
      </View>
      <RatingPill rating={row.rating} band={row.band} compact />
    </Pressable>
  );
}

export default function Today() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { data, fetchedAt, fromCache, error, loading, refreshing, refresh } = useLatest();

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
        <Txt kind="small" muted style={{ marginTop: Space.s }}>Loading the surf…</Txt>
      </View>
    );
  }

  if (!data) {
    return (
      <View style={[styles.center, { padding: Space.l }]}>
        <Txt kind="heading" style={{ textAlign: 'center' }}>Couldn’t load the surf</Txt>
        <Txt muted style={{ textAlign: 'center', marginTop: Space.s }}>{error}</Txt>
        <Pressable onPress={refresh} accessibilityRole="button" style={[styles.retry, { borderColor: t.hair }]}>
          <Txt style={{ color: t.link }}>Try again</Txt>
        </Pressable>
      </View>
    );
  }

  const age = ageMinutes(data.generated, new Date(fetchedAt));
  const h = data.headline;
  return (
    <FlatList
      data={data.rows}
      keyExtractor={(r) => r.slug}
      renderItem={({ item }) => <Row row={item} latest={data} />}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ padding: Space.m, paddingBottom: insets.bottom + Space.l }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
      ListHeaderComponent={
        <View style={{ marginBottom: Space.m }}>
          {error ? (
            <Notice>
              Couldn’t refresh. {fromCache ? 'Showing the copy saved on this phone' : 'Showing the last data we have'}, from {data.generatedLabel}. {error}
            </Notice>
          ) : null}
          {isOld(age) ? <Notice>This data is {ageLabel(age)}. Pull down to refresh.</Notice> : null}
          {h ? (
            <>
              {h.kicker ? <Txt kind="kicker" muted>{h.kicker}</Txt> : null}
              <Txt kind="title" style={{ marginTop: Space.xs }}>{h.title}</Txt>
              {h.sub ? <Txt muted style={{ marginTop: Space.s }}>{h.sub}</Txt> : null}
            </>
          ) : null}
          <Txt kind="small" muted style={{ marginTop: Space.m }}>
            Updated {data.generatedLabel}{age !== null ? ` (${ageLabel(age)})` : ''}
          </Txt>
        </View>
      }
      ListFooterComponent={
        <Txt kind="small" muted style={{ marginTop: Space.m }}>
          Surf size is an estimate. Swell is the measured height offshore. See About.
        </Txt>
      }
    />
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  retry: { marginTop: Space.m, borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, paddingHorizontal: Space.l, paddingVertical: Space.s + 2 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Space.m, paddingVertical: Space.m - 2, borderBottomWidth: StyleSheet.hairlineWidth },
  rowText: { flex: 1, gap: 2 },
});
