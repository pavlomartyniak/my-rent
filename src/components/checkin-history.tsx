import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { CheckinReport } from '@/lib/checkin';
import { formatDate, monthKey, monthTitle, shiftMonth, todayISO } from '@/lib/date';
import { formatKm, plural } from '@/lib/format';

import { ThemedText } from './themed-text';
import { Card } from './ui/card';
import { DateField } from './ui/date-field';
import { EmptyState } from './ui/empty-state';
import { PillButton } from './ui/pill-button';
import { SectionHeader } from './ui/section-header';
import { Segmented } from './ui/segmented';

const PERIODS = ['Усі', 'Цей місяць', 'Минулий місяць', 'Свій період'] as const;
type Period = (typeof PERIODS)[number];

/** Скільки карток із фото показувати за раз: за рік щотижневих звітів їх пів сотні */
const PAGE = 8;

const stamp = (iso: string) => `${formatDate(iso.slice(0, 10))}, ${new Date(iso).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' })}`;

type Props = { reports: CheckinReport[]; totalKm: number | null; lastKm: number | null; onOpen: (urls: string[], index: number) => void };

/**
 * Історія звітів: фільтр за датою звіту (та, що в заголовку картки), порядок «нові чи старі спершу», підсумок пробігу за вибране
 * й поділ за місяцями, коли їх кілька.
 */
export function CheckinHistory({ reports, totalKm, lastKm, onOpen }: Props) {
  const today = todayISO();
  const dues = reports.map((r) => r.due).sort();
  const [period, setPeriod] = useState<Period>('Усі');
  const [newestFirst, setNewestFirst] = useState(true);
  const [range, setRange] = useState<{ from: string; to: string } | null>(null);
  const [limit, setLimit] = useState(PAGE);

  // Свій період спершу охоплює всю історію: далі людина звужує його з потрібного боку
  const newest = dues.at(-1)!;
  const { from, to } = range ?? { from: dues[0]!, to: newest > today ? newest : today };
  const month = period === 'Цей місяць' ? monthKey(today) : period === 'Минулий місяць' ? shiftMonth(monthKey(today), -1) : null;
  const invalid = period === 'Свій період' && from > to;

  const shown = reports
    .filter((r) => (month ? monthKey(r.due) === month : period === 'Свій період' ? r.due >= from && r.due <= to : true))
    .sort((a, b) => (newestFirst ? b.due.localeCompare(a.due) || b.at.localeCompare(a.at) : a.due.localeCompare(b.due) || a.at.localeCompare(b.at)));
  const driven = shown.reduce((sum, r) => sum + Math.max(0, r.deltaKm ?? 0), 0);
  const visible = shown.slice(0, limit);
  const grouped = new Set(shown.map((r) => monthKey(r.due))).size > 1;
  const count = `${shown.length} ${plural(shown.length, 'звіт', 'звіти', 'звітів')}`;

  const choose = (next: Period) => {
    setPeriod(next);
    setLimit(PAGE);
  };

  return (
    <>
      <SectionHeader
        title="Звіти"
        action={reports.length > 1 ? (newestFirst ? '↓ Спершу нові' : '↑ Спершу старі') : undefined}
        onAction={() => {
          setNewestFirst((v) => !v);
          setLimit(PAGE);
        }}
      />

      <Segmented scroll options={PERIODS} value={period} onChange={choose} />

      {period === 'Свій період' ? (
        <View style={styles.range}>
          <DateField label="Від" value={from} onChange={(v) => setRange({ from: v, to })} />
          <DateField label="До" value={to} onChange={(v) => setRange({ from, to: v })} />
        </View>
      ) : null}

      {invalid ? (
        <ThemedText type="small" themeColor="negative" accessibilityRole="alert">
          Початок періоду пізніший за кінець.
        </ThemedText>
      ) : shown.length === 0 ? (
        <EmptyState icon="calendar-outline" title="Звітів за цей період немає" text="Оберіть інші дати або перегляньте всі звіти." action="Показати всі" onAction={() => choose('Усі')} />
      ) : (
        <>
          <ThemedText type="small" themeColor="textSecondary">
            {period === 'Усі'
              ? `${count}${totalKm !== null ? ` · з початку оренди ${formatKm(totalKm)}` : ''}${lastKm !== null ? ` · зараз ${formatKm(lastKm)}` : ''}`
              : `${count} · пробіг за цими звітами ${formatKm(driven)}`}
          </ThemedText>
          {visible.map((r, i) => (
            <View key={r.id} style={styles.entry}>
              {grouped && (i === 0 || monthKey(visible[i - 1]!.due) !== monthKey(r.due)) ? (
                <ThemedText type="smallBold" themeColor="textSecondary" style={styles.month} accessibilityRole="header">
                  {monthTitle(monthKey(r.due)).toUpperCase()}
                </ThemedText>
              ) : null}
              <ReportCard report={r} onOpen={(index) => onOpen(r.photos.map((p) => p.url), index)} />
            </View>
          ))}
          {shown.length > visible.length ? <PillButton title={`Показати ще ${Math.min(PAGE, shown.length - visible.length)}`} onPress={() => setLimit((n) => n + PAGE)} /> : null}
        </>
      )}
    </>
  );
}

function ReportCard({ report, onOpen }: { report: CheckinReport; onOpen: (index: number) => void }) {
  const theme = useTheme();
  return (
    <Card style={styles.card}>
      <View style={styles.rowBetween}>
        <View style={styles.flex}>
          <ThemedText type="headline">Звіт за {formatDate(report.due)}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Надіслано {stamp(report.at)}
          </ThemedText>
        </View>
        <View style={styles.km}>
          <ThemedText type="headline">{formatKm(report.km)}</ThemedText>
          {report.deltaKm !== null && report.deltaKm >= 0 ? (
            <ThemedText type="smallBold" themeColor="positive">
              +{formatKm(report.deltaKm)}
            </ThemedText>
          ) : null}
        </View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
        {report.photos.map((p, i) => (
          <Pressable
            key={p.slot}
            accessibilityRole="button"
            accessibilityLabel={`${p.label}: відкрити фото`}
            onPress={() => onOpen(i)}
            style={[styles.thumb, { borderColor: theme.border }]}
          >
            <Image source={{ uri: p.url }} style={StyleSheet.absoluteFill} contentFit="cover" />
            <View style={styles.thumbLabel}>
              <ThemedText type="small" style={styles.thumbText} numberOfLines={1}>
                {p.label}
              </ThemedText>
            </View>
          </Pressable>
        ))}
      </ScrollView>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  range: { gap: Spacing.three },
  entry: { gap: Spacing.two },
  month: { letterSpacing: 0.6, paddingHorizontal: Spacing.one },
  card: { gap: Spacing.three },
  rowBetween: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  km: { alignItems: 'flex-end' },
  strip: { gap: Spacing.two },
  thumb: { width: 104, height: 78, borderRadius: Radius.sm, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, justifyContent: 'flex-end' },
  thumbLabel: { backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 6, paddingVertical: 2 },
  thumbText: { color: '#FFFFFF', fontSize: 11 },
});
