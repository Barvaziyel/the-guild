/**
 * "Your crew is back" notices. In a browser they can only fire while the page
 * is open (the tab may be in the background). The Android app uses Capacitor's
 * local notifications, which the system fires with the app closed.
 */
import { LocalNotifications } from '@capacitor/local-notifications';
import { syncNotices } from './notice-sync.ts';
import { noticeNumber, type PlannedNotice } from './runs-view.ts';

export type NoticePermission = 'granted' | 'denied' | 'default' | 'unsupported';

export interface Notifier {
  permission(): NoticePermission;
  /** Ask the player. Resolves to whether notices are allowed now. */
  request(): Promise<boolean>;
  /** Make the scheduled notices exactly these (adds new ones, drops the rest). */
  sync(notices: readonly PlannedNotice[]): void;
}

export function webNotifier(): Notifier {
  // By notice id: the timer, and the time it was set for.
  const timers = new Map<string, { timer: number; at: number }>();
  const supported = typeof window !== 'undefined' && 'Notification' in window;

  const fire = (n: PlannedNotice): void => {
    timers.delete(n.id);
    // While the game is on screen, the in-game banner says it.
    if (!supported || Notification.permission !== 'granted' || document.visibilityState === 'visible') return;
    try {
      new Notification(n.title, { body: n.body, tag: n.id });
    } catch {
      // Some browsers only allow notices from a service worker; the in-game banner still shows.
    }
  };

  return {
    permission: () => (supported ? Notification.permission : 'unsupported'),
    async request() {
      if (!supported) return false;
      if (Notification.permission === 'granted') return true;
      return (await Notification.requestPermission()) === 'granted';
    },
    sync(notices) {
      const wanted = new Map(notices.map((n) => [n.id, n]));
      for (const [id, t] of timers) {
        // Gone, or moved (a crew answered on the radio comes back at another time).
        if (wanted.get(id)?.at !== t.at) {
          window.clearTimeout(t.timer);
          timers.delete(id);
        }
      }
      for (const n of notices) {
        if (timers.has(n.id)) continue;
        // Browsers cap timers at about 24.8 days; runs are hours at most.
        const delay = Math.min(Math.max(0, n.at - Date.now()), 2 ** 31 - 1);
        timers.set(n.id, { timer: window.setTimeout(() => fire(n), delay), at: n.at });
      }
    },
  };
}

/**
 * Android: notices scheduled with the system, so they fire with the game
 * closed. Each notice carries its id, so tapping it opens what it's about, and
 * its time, so it can be moved.
 *
 * Only the usual notifications permission (Aviel, 2026-12-03: "I'd rather not use that kind of permission and use
 * the usual notifications permission"): no exact alarms, so Android may hold a notice back a little; the notices
 * are written for that (clock times, and late ones taken down, 3.7.4). From 3.9.1 to 3.28.0 the player could
 * allow "Alarms & reminders" for notices on the minute; those set that way are scheduled again, once, without it.
 */
export function nativeNotifier(): Notifier {
  let permission: NoticePermission = 'default';
  const toPermission = (display: string): NoticePermission => (display === 'granted' ? 'granted' : display === 'denied' ? 'denied' : 'default');
  void LocalNotifications.checkPermissions().then((p) => (permission = toPermission(p.display)));

  // Calls are chained so two syncs never race each other.
  let queue: Promise<void> = Promise.resolve();
  // Set as exact alarms by an older version: all scheduled again, once.
  let again = readExactMark() !== false;
  const run = (notices: readonly PlannedNotice[]): void => {
    queue = queue
      .then(async () => {
        await syncNative(notices, again);
        again = false;
        writeExactMark();
      })
      .catch(() => undefined);
  };

  return {
    permission: () => permission,
    async request() {
      const p = await LocalNotifications.requestPermissions();
      permission = toPermission(p.display);
      return permission === 'granted';
    },
    sync: run,
  };
}

/** Kept on the phone since 3.9.1: '1' while notices were set on the minute, '0' once they're set the usual way. */
const EXACT_MARK = 'the-guild:notices:exact';

function readExactMark(): boolean | null {
  try {
    const v = window.localStorage.getItem(EXACT_MARK);
    return v === null ? null : v === '1';
  } catch {
    return null;
  }
}

function writeExactMark(): void {
  try {
    window.localStorage.setItem(EXACT_MARK, '0');
  } catch {
    // Nothing to do: at worst the held notices are scheduled again next time.
  }
}

/**
 * Make the system's pending notices match `notices`: cancel the rest, (re)schedule what's missing or moved.
 * `again`: everything held is scheduled anew (once, for notices an older version set on the minute).
 */
async function syncNative(notices: readonly PlannedNotice[], again: boolean): Promise<void> {
  const held = (await LocalNotifications.getPending()).notifications;
  const { cancel, schedule } = again ? { cancel: held.map((p) => p.id), schedule: syncNotices([], notices, Date.now()).schedule } : syncNotices(held, notices, Date.now());
  if (cancel.length > 0) await LocalNotifications.cancel({ notifications: cancel.map((id) => ({ id })) });

  // Never prompt from here: the player turns notices on in Settings.
  if ((await LocalNotifications.checkPermissions()).display !== 'granted') return;
  if (schedule.length === 0) return;
  await LocalNotifications.schedule({
    notifications: schedule.map((n) => ({
      id: noticeNumber(n.id),
      title: n.title,
      body: n.body,
      schedule: { at: new Date(n.at), allowWhileIdle: true },
      isExactNotification: false,
      extra: { runId: n.id, at: n.at, ...(n.until !== undefined ? { until: n.until } : {}) },
    })),
  });
}
