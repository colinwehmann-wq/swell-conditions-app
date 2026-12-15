import { Stack, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Card, Notice, RatingPill, Section, Txt } from '@/components/ui';
import { Space, useTheme } from '@/constants/theme';
import { formatSurf, pacificTime, type Spot } from '@/data/latest';
import { useLatest } from '@/data/use-latest';

function Fact({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <View style={styles.fact}>
      <Txt kind="kicker" muted>{label}</Txt>
      <Txt kind="heading">{value}</Txt>
      {note ? <Txt kind="small" muted>{note}</Txt> : null}
    </View>
  );
}

function Now({ spot }: { spot: Spot }) {
  const n = spot.now;
  if (!n) return null;
  const swell = [n.swellFt !== null ? `${n.swellFt} ft` : '', n.periodS !== null ? `at ${n.periodS} s` : '', n.swellDir ? `from ${n.swellDir}` : ''].filter(Boolean).join(' ');
  const wind = [n.windKn !== null ? `${n.windKn} kt` : '', n.windDir, n.windRelation ? `(${n.windRelation})` : ''].filter(Boolean).join(' ');
  const tide = [n.tideFt !== null ? `${n.tideFt} ft` : '', n.tideState].filter(Boolean).join(', ');
  return (
    <Section title="Right now">
      <Card style={styles.grid}>
        <Fact label="Surf (est.)" value={formatSurf(n.surfFt)} note={n.words.size} />
        <Fact label="Swell" value={swell || '–'} note={n.words.power} />
        <Fact label="Wind" value={wind || '–'} note={n.words.wind} />
        <Fact label="Tide" value={tide || '–'} note={n.words.tide} />
      </Card>
    </Section>
  );
}

export default function BreakScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { data } = useLatest();

  const row = data?.rows.find((r) => r.slug === slug);
  const spot = slug ? data?.spots[slug] : undefined;

  if (!data || !row) {
    return (
      <View style={styles.pad}>
        <Stack.Screen options={{ title: '' }} />
        <Txt kind="heading">Break not found</Txt>
        <Txt muted style={{ marginTop: Space.s }}>It may have been renamed. Go back and pick it from the list.</Txt>
      </View>
    );
  }

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: Space.m, paddingBottom: insets.bottom + Space.xl }}>
      <Stack.Screen options={{ title: row.name }} />
      <Txt kind="title" accessibilityRole="header">{row.name}</Txt>
      <Txt muted style={{ marginTop: Space.xs, marginBottom: Space.m }}>{row.area}</Txt>
      <RatingPill rating={row.rating} band={row.band} label={row.label} />

      {!spot ? (
        <View style={{ marginTop: Space.l }}>
          <Notice>More detail for this break isn’t in the data yet. {row.size ? `Swell: ${row.size}.` : ''}</Notice>
        </View>
      ) : (
        <>
          <Now spot={spot} />

          {spot.window ? (
            <Section title="Next good window">
              <Card>
                <Txt kind="heading">{pacificTime(spot.window.start)} – {pacificTime(spot.window.end)}</Txt>
                <Txt muted>
                  Peak around {pacificTime(spot.window.peak)}{spot.window.peakRating !== null ? `, rated ${spot.window.peakRating.toFixed(1)}` : ''}.
                </Txt>
              </Card>
            </Section>
          ) : null}

          {spot.timeline.length > 0 ? (
            <Section title={spot.timelineLabel ? `${spot.timelineLabel}, hour by hour` : 'Hour by hour'}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: Space.s }}>
                {spot.timeline.slice(0, 14).map((p) => (
                  <Card key={p.time} style={styles.hour}>
                    <Txt kind="small" muted>{pacificTime(p.time)}</Txt>
                    <RatingPill rating={p.rating} band={p.band} compact />
                    <Txt kind="small">{formatSurf(p.surfFt)}</Txt>
                  </Card>
                ))}
              </ScrollView>
            </Section>
          ) : null}

          {spot.outlook.length > 0 ? (
            <Section title="This week">
              {spot.outlook.map((o) => (
                <View key={o.day} style={[styles.day, { borderColor: t.hair }]}>
                  <View style={{ flex: 1 }}>
                    <Txt>{o.weekday} {o.day}</Txt>
                    {o.confidence ? <Txt kind="small" muted>{o.confidence} confidence</Txt> : null}
                  </View>
                  <Txt kind="small" style={{ marginRight: Space.s }}>{formatSurf(o.surfFt)}</Txt>
                  <RatingPill rating={o.rating} band={o.band} compact />
                </View>
              ))}
            </Section>
          ) : null}

          <Section title="Good to know">
            <Card style={{ gap: Space.m }}>
              {spot.waterTempF !== null ? <Fact label="Water" value={`${Math.round(spot.waterTempF)}°F`} note={[spot.wetsuit, spot.wetsuitHint].filter(Boolean).join(': ')} /> : null}
              {spot.board ? <Fact label="Board" value={spot.board} note={spot.boardWhy} /> : null}
              {spot.sunrise && spot.sunset ? <Fact label="Daylight" value={`${pacificTime(spot.sunrise)} – ${pacificTime(spot.sunset)}`} /> : null}
            </Card>
          </Section>

          {spot.notes ? (
            <Section title={`About ${spot.name}`}>
              <Txt>{spot.notes}</Txt>
            </Section>
          ) : null}
        </>
      )}

      <Txt kind="small" muted style={{ marginTop: Space.l }}>
        Surf is an estimate, about 1.2 times the swell height and shown as a range. Swell is the measured height offshore.
        Forecasts are wrong and the ocean is dangerous: check conditions yourself and surf within your ability.
      </Txt>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pad: { padding: Space.l },
  grid: { gap: Space.m },
  fact: { gap: 2 },
  hour: { alignItems: 'center', gap: Space.xs + 2, paddingVertical: Space.s + 2, paddingHorizontal: Space.s + 4, minWidth: 82 },
  day: { flexDirection: 'row', alignItems: 'center', paddingVertical: Space.s + 2, borderBottomWidth: StyleSheet.hairlineWidth },
});
