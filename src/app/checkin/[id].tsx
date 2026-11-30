import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { CheckinHistory } from '@/components/checkin-history';
import { CheckinSettingsSheet } from '@/components/checkin-settings-sheet';
import { PhotoViewer } from '@/components/photo-viewer';
import { ReportStatus } from '@/components/report-status';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Icon } from '@/components/ui/icon';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useReport } from '@/hooks/use-report';
import { useTheme } from '@/hooks/use-theme';
import { type CheckinSettings, type CheckinView, dueText, errorText, EVERY_OPTIONS, remindCheckin, WEEKDAY_OPTIONS } from '@/lib/checkin';
import { daysUntil, formatDate } from '@/lib/date';
import { haptic } from '@/lib/haptics';

/** «Щотижня, Вт» і перелік фото: умови одним поглядом */
function conditions(s: CheckinSettings) {
  const every = EVERY_OPTIONS.find((o) => o.value === s.every)!.label;
  const when = s.every === 'monthly' ? every : `${s.every === 'weekly' ? every : 'Раз на 2 тижні'}, ${WEEKDAY_OPTIONS.find((d) => d.value === s.weekday)!.label}`;
  return { when, photos: ['Панель приладів', ...(s.body ? ['кузов'] : []), ...(s.interior ? ['салон'] : [])].join(', ') };
}

/**
 * Регулярний фотозвіт орендаря про авто. Зверху одна картка: стан найближчого звіту й його умови (власник змінює їх окремим листом),
 * нижче історія звітів із фільтром за датами. Власник вмикає звіт, орендар надсилає його камерою.
 */
export default function CheckinScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useTheme();
  const { data, loading, error, retry } = useReport<CheckinView>(`/checkin/${id}`, { useCache: false, refetchOnFocus: true });
  const [editing, setEditing] = useState(false);
  const [reminding, setReminding] = useState(false);
  const [viewer, setViewer] = useState<{ urls: string[]; index: number } | null>(null);

  if (!data) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Звіти про авто', headerBackTitle: 'Назад' }} />
        <ReportStatus loading={loading} error={error} onRetry={retry} />
      </Screen>
    );
  }

  const owner = data.role === 'owner';
  const { enabled } = data.settings;
  const { state, due } = data.status;
  const editable = owner && data.canConfigure;

  async function remind() {
    setReminding(true);
    try {
      await remindCheckin(String(id));
      retry();
      Alert.alert('Нагадування надіслано', 'Орендар побачить його в чаті.');
    } catch (e) {
      Alert.alert('Не вдалося надіслати', errorText(e));
    } finally {
      setReminding(false);
    }
  }

  const status = (() => {
    if (!enabled || !due) return null;
    const text = `${dueText(state, daysUntil(due), data.status.overdueDays)} · ${formatDate(due)}`;
    if (state === 'overdue') return { head: 'Звіт прострочено', text, icon: 'alert-circle' as const, color: 'negative' as const, soft: theme.negativeSoft };
    if (state === 'open') return { head: owner ? 'Чекаємо звіт від орендаря' : 'Час надіслати звіт', text, icon: 'camera' as const, color: 'warning' as const, soft: theme.backgroundSelected };
    return { head: 'Наступний звіт', text, icon: 'calendar-outline' as const, color: 'accent' as const, soft: theme.accentSoft };
  })();
  const terms = enabled ? conditions(data.settings) : null;

  return (
    <>
      <Screen>
        <Stack.Screen options={{ title: 'Звіти про авто', headerBackTitle: 'Назад' }} />

        {terms ? (
          <Card style={styles.card}>
            {status ? (
              <View style={styles.row}>
                <View style={[styles.bubble, { backgroundColor: status.soft }]}>
                  <Icon name={status.icon} size={22} color={status.color} />
                </View>
                <View style={styles.flex}>
                  <ThemedText type="headline" themeColor={state === 'upcoming' ? 'text' : status.color}>
                    {status.head}
                  </ThemedText>
                  <ThemedText type="callout" themeColor={state === 'upcoming' ? 'textSecondary' : status.color}>
                    {status.text}
                  </ThemedText>
                </View>
              </View>
            ) : null}

            {!owner && data.canSubmit ? <Button title="Зробити звіт" icon="camera-outline" onPress={() => router.push({ pathname: '/checkin/report', params: { dealId: String(id) } })} /> : null}
            {owner && data.canRemind ? (
              <Button title="Нагадати орендарю" icon="notifications-outline" variant="secondary" loading={reminding} disabled={reminding} onPress={() => void remind()} />
            ) : null}

            {status ? <View style={[styles.divider, { backgroundColor: theme.border }]} /> : null}

            <Pressable
              accessibilityRole={editable ? 'button' : undefined}
              accessibilityLabel={`Умови звіту: ${terms.when}. ${terms.photos}${editable ? '. Змінити' : ''}`}
              disabled={!editable}
              onPress={() => {
                haptic.select();
                setEditing(true);
              }}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            >
              <View style={styles.flex}>
                <ThemedText type="callout" style={styles.bold}>
                  {terms.when}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {terms.photos}
                </ThemedText>
              </View>
              {editable ? (
                <View style={styles.edit}>
                  <ThemedText type="smallBold" themeColor="accent">
                    Змінити
                  </ThemedText>
                  <Icon name="chevron-forward" size={16} color="accent" />
                </View>
              ) : null}
            </Pressable>
          </Card>
        ) : owner ? (
          <Card style={styles.card}>
            <View style={styles.row}>
              <View style={[styles.bubble, { backgroundColor: theme.backgroundSelected }]}>
                <Icon name="camera" size={22} color="textSecondary" />
              </View>
              <View style={styles.flex}>
                <ThemedText type="headline">Звіт вимкнено</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {editable ? 'Увімкніть, щоб бачити стан авто й пробіг під час оренди' : 'Для цієї оренди звіти не вимагались'}
                </ThemedText>
              </View>
            </View>
            {editable ? <Button title="Увімкнути звіт" icon="camera-outline" onPress={() => setEditing(true)} /> : null}
          </Card>
        ) : (
          <EmptyState icon="camera-outline" title="Звіт не вимагається" text="Власник не просить регулярних звітів про авто. Якщо попросить, ви отримаєте повідомлення в чаті." />
        )}

        {data.reports.length ? (
          <CheckinHistory reports={data.reports} totalKm={data.totalKm} lastKm={data.lastKm} onOpen={(urls, index) => setViewer({ urls, index })} />
        ) : enabled ? (
          <EmptyState icon="images-outline" title="Звітів поки немає" text={owner ? 'Щойно орендар надішле перший, він з’явиться тут і в чаті.' : 'Надіслані звіти з’являться тут.'} />
        ) : null}

        {viewer ? <PhotoViewer photos={viewer.urls} startIndex={viewer.index} onClose={() => setViewer(null)} /> : null}
      </Screen>
      {editable ? <CheckinSettingsSheet visible={editing} dealId={String(id)} settings={data.settings} onClose={() => setEditing(false)} onSaved={retry} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { gap: Spacing.three },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  bubble: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  divider: { height: StyleSheet.hairlineWidth },
  edit: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  bold: { fontWeight: 600 },
  pressed: { opacity: 0.7 },
});
