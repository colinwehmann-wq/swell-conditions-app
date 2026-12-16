import { Link, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';

import { Txt } from '@/components/ui';
import { useTheme } from '@/constants/theme';
import { LatestProvider } from '@/data/use-latest';

export default function RootLayout() {
  const t = useTheme();
  return (
    <LatestProvider>
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: t.page },
          headerTintColor: t.ink,
          headerShadowVisible: false,
          headerBackButtonDisplayMode: 'minimal',
          contentStyle: { backgroundColor: t.page },
        }}>
        <Stack.Screen
          name="index"
          options={{
            title: 'Swellpeak',
            headerRight: () => (
              <View style={{ flexDirection: 'row', gap: 16 }}>
                <Link href="/alerts" accessibilityRole="link">
                  <Txt kind="small" style={{ color: t.link }}>My alerts</Txt>
                </Link>
                <Link href="/about" accessibilityRole="link">
                  <Txt kind="small" style={{ color: t.link }}>About</Txt>
                </Link>
              </View>
            ),
          }}
        />
        <Stack.Screen name="break/[slug]" options={{ title: '' }} />
        <Stack.Screen name="alerts" options={{ title: 'My alerts' }} />
        <Stack.Screen name="about" options={{ title: 'About' }} />
      </Stack>
    </LatestProvider>
  );
}
