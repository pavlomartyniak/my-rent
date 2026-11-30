import { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { type CheckinSettings, errorText, EVERY_OPTIONS, saveCheckinSettings, WEEKDAY_OPTIONS } from '@/lib/checkin';
import { haptic } from '@/lib/haptics';

import { ThemedText } from './themed-text';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { Icon, type IconName } from './ui/icon';
import { IconButton } from './ui/icon-button';
import { SwitchTabs } from './ui/switch-tabs';

const EVERY_LABELS = EVERY_OPTIONS.map((o) => o.label);
const WEEKDAY_ACCUSATIVE = ['у неділю', 'у понеділок', 'у вівторок', 'у середу', 'у четвер', 'у пʼятницю', 'у суботу'];

type Props = { visible: boolean; dealId: string; settings: CheckinSettings; onClose: () => void; onSaved: () => void };

/** Умови регулярного звіту (лише для власника). Налаштовуються рідко, тому живуть окремим листом і не відсувають самі звіти */
export function CheckinSettingsSheet({ visible, onClose, ...rest }: Props) {
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <Form onClose={onClose} {...rest} />
    </Modal>
  );
}

/** Чернетка живе, доки лист відкритий: закрили без збереження — зміни відкинуто */
function Form({ dealId, settings, onClose, onSaved }: Omit<Props, 'visible'>) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  // Вимкнений звіт відкривають, щоб увімкнути: чернетка одразу з увімкненим
  const [s, setDraft] = useState<CheckinSettings>(() => (settings.enabled ? settings : { ...settings, enabled: true }));
  const [saving, setSaving] = useState(false);
  const dirty = JSON.stringify(s) !== JSON.stringify(settings);
  const patch = (changes: Partial<CheckinSettings>) => setDraft((d) => ({ ...d, ...changes }));

  async function save() {
    setSaving(true);
    try {
      await saveCheckinSettings(dealId, s);
      haptic.success();
      onSaved();
      onClose();
    } catch (e) {
      Alert.alert('Не вдалося зберегти', errorText(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <ThemedText type="subtitle" style={styles.flex}>
          Умови звіту
        </ThemedText>
        <IconButton icon="close" label="Закрити" tone="neutral" onPress={onClose} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Card style={styles.masterCard}>
          <View style={styles.rowBetween}>
            <Bubble icon="camera" tone={s.enabled ? 'accent' : 'neutral'} />
            <View style={styles.flex}>
              <ThemedText type="headline">Звіт від орендаря</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {s.enabled ? 'Увімкнено: орендар знімає авто й надсилає фото та пробіг' : 'Вимкнено. Увімкніть, щоб бачити стан авто під час оренди'}
              </ThemedText>
            </View>
            <Switch value={s.enabled} onValueChange={(enabled) => patch({ enabled })} trackColor={{ true: theme.accent }} />
          </View>
        </Card>

        {s.enabled ? (
          <>
            <SectionLabel>Розклад</SectionLabel>
            <Card style={styles.card}>
              <SwitchTabs options={EVERY_LABELS} value={EVERY_OPTIONS.find((o) => o.value === s.every)!.label} onChange={(l) => patch({ every: EVERY_OPTIONS.find((o) => o.label === l)!.value })} />
              {s.every !== 'monthly' ? (
                <>
                  <View style={styles.days}>
                    {WEEKDAY_OPTIONS.map((d) => {
                      const on = d.value === s.weekday;
                      return (
                        <Pressable
                          key={d.value}
                          accessibilityRole="radio"
                          accessibilityState={{ selected: on, checked: on }}
                          accessibilityLabel={d.label}
                          onPress={() => {
                            haptic.select();
                            patch({ weekday: d.value });
                          }}
                          style={[styles.day, { backgroundColor: on ? theme.ink : theme.backgroundSelected }]}
                        >
                          <ThemedText type="smallBold" style={{ color: on ? theme.onInk : theme.text }}>
                            {d.label}
                          </ThemedText>
                        </Pressable>
                      );
                    })}
                  </View>
                  <ThemedText type="small" themeColor="textSecondary">
                    {s.every === 'weekly' ? 'Щотижня' : 'Раз на два тижні'}, {WEEKDAY_ACCUSATIVE[s.weekday]}. Першого звіту чекаємо не раніше ніж через{' '}
                    {s.every === 'weekly' ? 'тиждень' : 'два тижні'} після початку оренди.
                  </ThemedText>
                </>
              ) : (
                <ThemedText type="small" themeColor="textSecondary">
                  Щомісяця, у той самий день, коли почалась оренда.
                </ThemedText>
              )}
            </Card>

            <SectionLabel>Що сфотографувати</SectionLabel>
            <Card style={styles.list}>
              <ItemRow icon="speedometer-outline" title="Панель приладів" subtitle="Пробіг, паливо, помилки" locked value onChange={() => {}} />
              <Divider />
              <ItemRow icon="car-sport-outline" title="Кузов з усіх боків" subtitle="4 фото: спереду, ззаду, зліва, справа" value={s.body} onChange={(body) => patch({ body })} />
              <Divider />
              <ItemRow icon="people-outline" title="Салон" subtitle="Передні й задні сидіння" value={s.interior} onChange={(interior) => patch({ interior })} />
            </Card>
            <ThemedText type="small" themeColor="textSecondary" style={styles.footnote}>
              Фото орендар знімає камерою в застосунку, галерея недоступна. Умови з’являться в договорі, якщо його ще не підписано.
            </ThemedText>
          </>
        ) : null}
      </ScrollView>

      <View style={[styles.bar, { borderTopColor: theme.border, paddingBottom: Math.max(insets.bottom, Spacing.three) }]}>
        <Button title={saving ? 'Зберігаємо…' : !s.enabled ? 'Вимкнути звіт' : settings.enabled ? 'Зберегти' : 'Увімкнути звіт'} loading={saving} disabled={saving || !dirty} onPress={() => void save()} />
        <ThemedText type="small" themeColor="textSecondary" style={styles.barNote}>
          {dirty ? 'Орендар отримає повідомлення в чаті' : 'Змін поки немає'}
        </ThemedText>
      </View>
    </View>
  );
}

function Bubble({ icon, tone }: { icon: IconName; tone: 'accent' | 'neutral' }) {
  const theme = useTheme();
  return (
    <View style={[styles.bubble, { backgroundColor: tone === 'accent' ? theme.accentSoft : theme.backgroundSelected }]}>
      <Icon name={icon} size={22} color={tone === 'accent' ? 'accent' : 'textSecondary'} />
    </View>
  );
}

function SectionLabel({ children }: { children: string }) {
  return (
    <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
      {children.toUpperCase()}
    </ThemedText>
  );
}

function Divider() {
  const theme = useTheme();
  return <View style={[styles.divider, { backgroundColor: theme.border }]} />;
}

function ItemRow({
  icon,
  title,
  subtitle,
  value,
  disabled,
  locked,
  onChange,
}: {
  icon: IconName;
  title: string;
  subtitle: string;
  value: boolean;
  disabled?: boolean;
  locked?: boolean;
  onChange: (v: boolean) => void;
}) {
  const theme = useTheme();
  return (
    <View style={styles.item}>
      <Bubble icon={icon} tone={value ? 'accent' : 'neutral'} />
      <View style={styles.flex}>
        <ThemedText type="default" style={styles.itemTitle}>
          {title}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {subtitle}
        </ThemedText>
      </View>
      {locked ? (
        <View style={styles.locked}>
          <Icon name="lock-closed" size={14} color="textSecondary" />
          <ThemedText type="small" themeColor="textSecondary">
            Завжди
          </ThemedText>
        </View>
      ) : (
        <Switch value={value} disabled={disabled} onValueChange={onChange} trackColor={{ true: theme.accent }} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingHorizontal: Spacing.three, paddingTop: Spacing.three, paddingBottom: Spacing.two },
  content: { paddingHorizontal: Spacing.three, paddingBottom: Spacing.four, gap: 20 },
  card: { gap: Spacing.three },
  masterCard: { gap: 0, paddingVertical: Spacing.three },
  rowBetween: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  bubble: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  sectionLabel: { marginBottom: -Spacing.two, paddingHorizontal: Spacing.one, letterSpacing: 0.6 },
  days: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
  day: { flex: 1, aspectRatio: 1, maxWidth: 48, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  list: { gap: 0, paddingVertical: Spacing.one },
  item: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.two },
  itemTitle: { fontWeight: 600 },
  locked: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingRight: Spacing.one },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 44 + Spacing.three },
  footnote: { paddingHorizontal: Spacing.one, marginTop: -Spacing.two },
  bar: { paddingHorizontal: Spacing.three, paddingTop: Spacing.three, gap: Spacing.one, borderTopWidth: StyleSheet.hairlineWidth },
  barNote: { textAlign: 'center' },
});
