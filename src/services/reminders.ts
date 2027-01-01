import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { ReminderConfig } from '../types/bible';

export const DEFAULT_REMINDERS: ReminderConfig = {
  enabled: false,
  time: '07:30',
  eveningNudge: false,
  eveningTime: '20:30',
};

const MORNING_ID = 1001;
const EVENING_ID = 1002;
const TEST_ID = 1099;

function parseTimeHHMM(raw: string, fallbackHour: number, fallbackMinute: number): { hour: number; minute: number } {
  const m = String(raw || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return { hour: fallbackHour, minute: fallbackMinute };
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return { hour: fallbackHour, minute: fallbackMinute };
  }
  return { hour, minute };
}

export function isNativeNotificationPlatform(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('LocalNotifications');
  } catch {
    return false;
  }
}

export async function syncDailyReminders(
  config: ReminderConfig
): Promise<{ ok: boolean; message: string }> {
  const morning = parseTimeHHMM(config.time, 7, 30);
  const evening = parseTimeHHMM(config.eveningTime, 20, 30);

  if (isNativeNotificationPlatform()) {
    try {
      await LocalNotifications.cancel({
        notifications: [{ id: MORNING_ID }, { id: EVENING_ID }],
      }).catch(() => {});

      if (!config.enabled) {
        return { ok: true, message: 'Daily reading reminders turned off.' };
      }

      const perm = await LocalNotifications.checkPermissions();
      let display = perm.display;
      if (display !== 'granted') {
        const req = await LocalNotifications.requestPermissions();
        display = req.display;
      }
      if (display !== 'granted') {
        return {
          ok: false,
          message: 'Allow notifications for Selah in Android Settings to receive daily reminders.',
        };
      }

      const notifications = [
        {
          id: MORNING_ID,
          title: 'Time for Today’s Reading',
          body: 'Open Selah to read today’s chapters and daily Apostolic devotional.',
          schedule: {
            on: { hour: morning.hour, minute: morning.minute },
            repeats: true,
            allowWhileIdle: true,
          },
          smallIcon: 'ic_stat_icon_config_sample',
          sound: undefined,
        },
      ];

      if (config.eveningNudge) {
        notifications.push({
          id: EVENING_ID,
          title: 'Keep Your Reading Streak Going',
          body: 'A few quiet minutes in the Word tonight finishes today’s reading.',
          schedule: {
            on: { hour: evening.hour, minute: evening.minute },
            repeats: true,
            allowWhileIdle: true,
          },
          smallIcon: 'ic_stat_icon_config_sample',
          sound: undefined,
        });
      }

      await LocalNotifications.schedule({
        notifications: notifications.map((n) => ({
          id: n.id,
          title: n.title,
          body: n.body,
          schedule: n.schedule,
        })),
      });

      return {
        ok: true,
        message: config.eveningNudge
          ? `Reminders scheduled for ${config.time} and ${config.eveningTime}.`
          : `Daily reminder scheduled for ${config.time}.`,
      };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Unable to schedule device reminders.',
      };
    }
  }

  // Web / Desktop fallback
  if (!config.enabled) {
    return { ok: true, message: 'Daily reminders turned off.' };
  }
  if (typeof window !== 'undefined' && 'Notification' in window) {
    try {
      if (Notification.permission === 'default') {
        const res = await Notification.requestPermission();
        if (res !== 'granted') {
          return { ok: false, message: 'Browser notification permission denied.' };
        }
      } else if (Notification.permission === 'denied') {
        return { ok: false, message: 'Notifications are blocked in your browser settings.' };
      }
      return {
        ok: true,
        message: `Reminder preference saved (${config.time}). Full background scheduling runs on the Android app.`,
      };
    } catch {
      return { ok: true, message: `Reminder saved (${config.time}).` };
    }
  }
  return { ok: true, message: `Reminder saved (${config.time}).` };
}

export async function sendTestReminder(): Promise<{ ok: boolean; message: string }> {
  if (isNativeNotificationPlatform()) {
    try {
      const perm = await LocalNotifications.checkPermissions();
      let display = perm.display;
      if (display !== 'granted') {
        const req = await LocalNotifications.requestPermissions();
        display = req.display;
      }
      if (display !== 'granted') {
        return {
          ok: false,
          message: 'Enable notifications in Android Settings to send a test reminder.',
        };
      }
      await LocalNotifications.schedule({
        notifications: [
          {
            id: TEST_ID,
            title: 'Selah Reading Reminder',
            body: 'Your daily Bible reading reminders are working!',
            schedule: { at: new Date(Date.now() + 2000), allowWhileIdle: true },
          },
        ],
      });
      return { ok: true, message: 'Test reminder sent! Check your notifications in 2 seconds.' };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Unable to send test notification.',
      };
    }
  }

  if (typeof window !== 'undefined' && 'Notification' in window) {
    try {
      if (Notification.permission === 'default') {
        const res = await Notification.requestPermission();
        if (res !== 'granted') {
          return { ok: false, message: 'Notification permission denied.' };
        }
      } else if (Notification.permission === 'denied') {
        return { ok: false, message: 'Notifications are blocked in your browser settings.' };
      }
      new Notification('Selah Reading Reminder', {
        body: 'Your daily Bible reading reminders are working!',
      });
      return { ok: true, message: 'Test notification displayed!' };
    } catch {
      return { ok: false, message: 'Unable to display browser notification.' };
    }
  }

  return { ok: false, message: 'Notifications are not supported in this browser.' };
}
