import { useEffect } from 'react';

import { type PlannedNotification, syncNotifications } from '@/lib/notifications';

/**
 * Тримає сповіщення телефона у відповідності до даних. Викликається лише з одного місця на роль (панелі вкладок), щоб копії списків
 * з різних екранів не перебивали одна одну. null — дані ще не завантажені. Повторний виклик з тим самим списком нічого не робить.
 */
export function useNotificationSync(plan: PlannedNotification[] | null) {
  useEffect(() => {
    if (plan) syncNotifications(plan);
  });
}
