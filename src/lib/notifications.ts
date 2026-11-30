import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { type Car, type Reminder, reminderTitle } from '@/types';

import { fromISODate } from './date';

const supported = Platform.OS !== 'web';

if (supported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

export async function ensureNotificationPermission() {
  if (!supported) return false;
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

function at(iso: string, daysBefore: number, hour: number) {
  const d = fromISODate(iso);
  d.setDate(d.getDate() - daysBefore);
  d.setHours(hour, 0, 0, 0);
  return d;
}

/** Сповіщення, яке має чекати на телефоні */
export type PlannedNotification = { id: string; title: string; body: string; date: Date };

/** Нагадування власника: за день (10:00) і в сам день (9:00). Виконані не плануються */
export function reminderPlan(reminders: Reminder[], cars: Car[]): PlannedNotification[] {
  return reminders
    .filter((r) => !r.done)
    .flatMap((r) => {
      const car = cars.find((c) => c.id === r.carId);
      const title = car ? `${car.brand} ${car.model}` : 'Авто';
      return [
        { id: `reminder-${r.id}-eve`, title, body: `Завтра: ${reminderTitle(r)}`, date: at(r.date, 1, 10) },
        { id: `reminder-${r.id}-day`, title, body: `Сьогодні: ${reminderTitle(r)}`, date: at(r.date, 0, 9) },
      ];
    });
}

/** Нагадування орендарю про регулярний звіт про авто: за день (10:00) і в день строку (9:00) */
export function checkinPlan(items: { dealId: string; title: string; due: string | null }[]): PlannedNotification[] {
  return items.flatMap(({ dealId, title, due }) =>
    due
      ? [
          { id: `checkin-${dealId}-eve`, title, body: 'Завтра час надіслати звіт про авто', date: at(due, 1, 10) },
          { id: `checkin-${dealId}-day`, title, body: 'Сьогодні час надіслати звіт про авто', date: at(due, 0, 9) },
        ]
      : [],
  );
}

/** iOS тримає не більше 64 запланованих сповіщень: лишаємо найближчі */
const MAX_PENDING = 60;

let applied: string | null = null;
let queue: Promise<void> = Promise.resolve();

async function apply(plan: PlannedNotification[]) {
  const upcoming = plan
    .filter((n) => n.date.getTime() > Date.now())
    .sort((a, b) => a.date.getTime() - b.date.getTime())
    .slice(0, MAX_PENDING);
  const signature = JSON.stringify(upcoming);
  if (signature === applied) return;
  applied = null;
  // Усі заплановані сповіщення ставить лише ця функція, тож прибираємо всі: так зникають і ті, про які вже нічого не відомо
  await Notifications.cancelAllScheduledNotificationsAsync();
  // Без дозволу не перепитуємо на кожному оновленні екрана: наступна спроба буде зі зміною списку чи перезапуском
  if (upcoming.length && !(await ensureNotificationPermission())) {
    applied = signature;
    return;
  }
  for (const n of upcoming) {
    await Notifications.scheduleNotificationAsync({
      identifier: n.id,
      content: { title: n.title, body: n.body },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: n.date },
    });
  }
  applied = signature;
}

/**
 * Приводить заплановані на телефоні сповіщення у відповідність до актуальних даних: зайві (оренду розірвано, нагадування видалено,
 * вихід з акаунту) зникають, нові додаються. Порожній список скасовує все. Виклики виконуються по черзі; невдалий повториться з наступним.
 */
export function syncNotifications(plan: PlannedNotification[]) {
  if (!supported) return;
  queue = queue.then(() => apply(plan)).catch(() => undefined);
}
