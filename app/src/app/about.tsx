import Constants from 'expo-constants';
import * as WebBrowser from 'expo-web-browser';
import { Pressable, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Section, Txt } from '@/components/ui';
import { Space, useTheme } from '@/constants/theme';
import { PRIVACY_URL, SITE_URL } from '@/data/latest';
import { useLatest } from '@/data/use-latest';

function LinkText({ url, children }: { url: string; children: string }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="link" onPress={() => void WebBrowser.openBrowserAsync(url)} style={styles.link}>
      <Txt style={{ color: t.link }}>{children}</Txt>
    </Pressable>
  );
}

export default function About() {
  const insets = useSafeAreaInsets();
  const { data } = useLatest();
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: Space.m, paddingBottom: insets.bottom + Space.xl }}>
      <Txt>
        Swellpeak (formerly Swell Check) is a free surf-conditions guide for San Diego County. It rates 28 breaks from 1 to 10
        against each break’s own recent history, so a 7 means the same thing at every break.
      </Txt>

      <Section title="Swell and surf sizes">
        <Txt>
          Swell height is what the buoys measure offshore. Surf is the estimated height of the waves you’d see at the beach,
          about 1.2 times the swell height and shown as a range. It is one estimate for the whole county: a sheltered break can run
          smaller, and a reef or point can run bigger.
        </Txt>
      </Section>

      <Section title="Where the data comes from">
        {data?.sources.length ? data.sources.map((s) => <Txt key={s} muted>{s}</Txt>) : <Txt muted>NOAA buoys and tide predictions, and Open-Meteo marine and weather forecasts.</Txt>}
      </Section>

      <Section title="Please note">
        <Txt>
          Informational only. Forecasts are wrong, buoys go offline, and the ocean is dangerous. Check conditions yourself and
          surf within your ability.
        </Txt>
      </Section>

      <Section title="More">
        <LinkText url={PRIVACY_URL}>Privacy</LinkText>
        <LinkText url={SITE_URL}>The Swellpeak website</LinkText>
      </Section>

      <Txt kind="small" muted style={{ marginTop: Space.l }}>
        Prototype, version {Constants.expoConfig?.version ?? '1.0.0'}. Source-available under the PolyForm Strict License.
      </Txt>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  link: { paddingVertical: Space.xs },
});
