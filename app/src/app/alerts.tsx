import * as WebBrowser from 'expo-web-browser';
import { useMemo, useState } from 'react';
import { Alert, RefreshControl, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Card, Notice, Section, Txt } from '@/components/ui';
import { Space, useTheme } from '@/constants/theme';
import { SITE_URL } from '@/data/latest';
import { describeBusy, describeQuiet, prefLines, snoozeLabel, type MyProfile } from '@/data/profile';
import { useLatest } from '@/data/use-latest';
import { useMyProfile } from '@/data/use-profile';

const openSite = (path: string) => void WebBrowser.openBrowserAsync(SITE_URL + path);

function ImportForm({ onSubmit, working, message }: { onSubmit: (pasted: string) => Promise<string | null>; working: boolean; message: string | null }) {
  const t = useTheme();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    setError(await onSubmit(text));
  };

  return (
    <>
      {message ? <Notice>{message}</Notice> : null}
      <Txt kind="title" accessibilityRole="header">My alerts</Txt>
      <Txt style={styles.gap}>
        Already get surf alerts from the Swellpeak website? Bring your profile in here to see your breaks, your ideal conditions
        and your busy times, and to end a snooze.
      </Txt>

      <Section title="Your private link">
        <Txt muted>
          On the website, open My alerts and find “Your private link”. Copy the whole link, then paste it below.
        </Txt>
        <TextInput
          value={text}
          onChangeText={setText}
          onSubmitEditing={() => void submit()}
          placeholder="https://swellpeak.app/profile/#…"
          placeholderTextColor={t.ink2}
          accessibilityLabel="Your private link"
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          keyboardType="url"
          textContentType="URL"
          returnKeyType="go"
          style={[styles.input, { color: t.ink, borderColor: error ? t.danger : t.hair, backgroundColor: t.surface }]}
        />
        {error ? (
          <Txt kind="small" style={{ color: t.danger }} accessibilityRole="alert">{error}</Txt>
        ) : null}
        <Button title="Bring in my profile" onPress={() => void submit()} busy={working} disabled={!text.trim()} />
        <Txt kind="small" muted>
          Keep the link to yourself: anyone who has it can change your alerts. It stays on this phone.
        </Txt>
      </Section>

      <Section title="No profile yet?">
        <Txt muted>Make one on the website. It takes a minute, then come back and bring it in.</Txt>
        <Button title="Open My alerts on the website" kind="secondary" onPress={() => openSite('profile/')} />
      </Section>
    </>
  );
}

function ProfileView({
  profile,
  remembered,
  working,
  flash,
  onResume,
  onForget,
}: {
  profile: MyProfile;
  remembered: boolean;
  working: boolean;
  flash: string | null;
  onResume: () => void;
  onForget: () => void;
}) {
  const t = useTheme();
  const { data } = useLatest();
  const names = useMemo(() => new Map((data?.rows ?? []).map((r) => [r.slug, r.name])), [data]);
  // When this screen was drawn, so "snoozed until" and "snooze over" are judged against one moment.
  const [now] = useState(() => Date.now());
  const until = snoozeLabel(profile.snoozedUntil, now);
  const { alerts } = profile;

  const confirmForget = () =>
    Alert.alert(
      'Remove from this phone?',
      'Your profile and your alerts stay exactly as they are. You can bring the profile back with your private link.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: onForget },
      ],
    );

  return (
    <>
      {flash ? <Notice>{flash}</Notice> : null}
      {!remembered ? (
        <Notice>This phone couldn’t save your link, so you’ll need to bring it in again next time you open the app.</Notice>
      ) : null}

      <Txt kind="title" accessibilityRole="header">{profile.name || 'Your alerts'}</Txt>

      <Card style={styles.gap}>
        {until ? (
          <>
            <Txt kind="heading">Alerts are snoozed</Txt>
            <Txt muted>Until {until} (Pacific). You pressed “Snooze until tomorrow” on an alert.</Txt>
            <Button title="Resume alerts now" onPress={onResume} busy={working} />
          </>
        ) : (
          <>
            <Txt kind="heading">Alerts are on</Txt>
            <Txt muted>You’ll hear about waves that match your conditions about {alerts.leadMin ?? 60} minutes before they line up.</Txt>
          </>
        )}
      </Card>

      <Section title={`Your breaks (${profile.breaks.length})`}>
        {profile.breaks.length ? (
          profile.breaks.map((slug) => <Txt key={slug}>{names.get(slug) ?? slug}</Txt>)
        ) : (
          <Txt muted>No breaks picked.</Txt>
        )}
      </Section>

      <Section title="Your ideal conditions">
        {prefLines(profile.prefs).map((line) => (
          <View key={line.label} style={styles.row}>
            <Txt muted style={styles.label}>{line.label}</Txt>
            <Txt style={styles.value}>{line.value}</Txt>
          </View>
        ))}
        {profile.overrideCount > 0 ? (
          <Txt kind="small" muted>
            {profile.overrideCount === 1 ? '1 break has its own settings.' : `${profile.overrideCount} breaks have their own settings.`} See
            them on the website.
          </Txt>
        ) : null}
        {alerts.minHours && alerts.minHours > 1 ? <Txt kind="small" muted>Conditions need to hold for at least {alerts.minHours} hours.</Txt> : null}
      </Section>

      <Section title="Your busy times">
        {alerts.busy.length ? (
          <>
            {alerts.busy.map((b, i) => (
              <Txt key={i}>{describeBusy(b)}</Txt>
            ))}
            <Txt kind="small" muted>Pacific time. You won’t get alerts during these times.</Txt>
          </>
        ) : (
          <Txt muted>None set. Add some on the website to skip alerts while you’re at work or school.</Txt>
        )}
        {alerts.quiet ? <Txt muted>Quiet hours: {describeQuiet(alerts.quiet)}</Txt> : null}
      </Section>

      <View style={styles.notice}>
        <Notice>
          Alerts still arrive in the ntfy app for now. Alerts from Swellpeak itself are planned for a later version of this app.
        </Notice>
      </View>

      <View style={styles.actions}>
        <Button title="Edit on the website" kind="secondary" onPress={() => openSite(`profile/#${profile.id}`)} hint="Opens your private link in the browser" />
        <Button title="Remove from this phone" kind="danger" onPress={confirmForget} />
      </View>
      <Txt kind="small" muted style={{ color: t.ink2 }}>Removing it here doesn’t delete your profile or stop your alerts.</Txt>
    </>
  );
}

export default function Alerts() {
  const insets = useSafeAreaInsets();
  const { state, working, refreshing, bringIn, refresh, resume, forget } = useMyProfile();
  const [flash, setFlash] = useState<string | null>(null);

  const onResume = async () => {
    const error = await resume();
    setFlash(error ?? 'Alerts resumed.');
  };

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      refreshControl={state.phase === 'ready' || state.phase === 'failed' ? <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} /> : undefined}
      contentContainerStyle={{ padding: Space.m, paddingBottom: insets.bottom + Space.xl }}>
      {state.phase === 'loading' ? <Txt muted>Loading…</Txt> : null}
      {state.phase === 'none' ? <ImportForm onSubmit={bringIn} working={working} message={state.message} /> : null}
      {state.phase === 'failed' ? (
        <>
          <Notice>{state.message}</Notice>
          <Txt style={styles.gap}>Your profile is saved on this phone, but the app couldn’t load it just now.</Txt>
          <View style={styles.actions}>
            <Button title="Try again" onPress={() => void refresh()} busy={refreshing} />
            <Button title="Remove from this phone" kind="danger" onPress={() => void forget()} />
          </View>
        </>
      ) : null}
      {state.phase === 'ready' ? (
        <ProfileView
          profile={state.profile}
          remembered={state.remembered}
          working={working}
          flash={flash}
          onResume={() => void onResume()}
          onForget={() => void forget()}
        />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  gap: { marginTop: Space.s, marginBottom: Space.s },
  input: { minHeight: 48, borderWidth: 1, borderRadius: 12, paddingHorizontal: Space.m, fontSize: 16 },
  row: { flexDirection: 'row', gap: Space.m },
  label: { width: 130 },
  value: { flex: 1 },
  actions: { gap: Space.s, marginTop: Space.l },
  notice: { marginTop: Space.l },
});
