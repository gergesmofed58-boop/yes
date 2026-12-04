import {
  ARABIC_WEEKDAYS,
  DayLogEntry,
  MonthRecord,
  SalarySettings,
  WorkReminderSettings,
  createDefaultReminders,
  getDayEntryFromAllMonths,
  getRegularWorkEndTime,
  toIsoDateLocal,
} from './types';

export interface ActiveReminderAlert {
  id: string;
  title: string;
  body: string;
  timeLabel: string;
  kind: 'start' | 'end' | 'forgot_checkout' | 'custom' | 'test';
  targetDateIso?: string;
  defaultCheckOutHHMM?: string;
}

export interface ForgottenShiftInfo {
  dateIso: string;
  entry: DayLogEntry;
  elapsedMinutes: number;
  thresholdMinutes: number;
  suggestedEndTime: string;
  isFromPreviousDay: boolean;
}

/**
 * Returns the user-configured delay in exact minutes after regular work hours
 * before the smart forgotten-checkout alert fires (default 240 min = 4 hours).
 */
export function getForgotCheckoutExtraMinutes(rem: WorkReminderSettings): number {
  if (
    typeof rem.forgotCheckoutAfterMinutes === 'number' &&
    Number.isFinite(rem.forgotCheckoutAfterMinutes) &&
    rem.forgotCheckoutAfterMinutes >= 1
  ) {
    return Math.max(1, Math.min(16 * 60, Math.round(rem.forgotCheckoutAfterMinutes)));
  }
  const hrs =
    typeof rem.forgotCheckoutAfterHours === 'number' && Number.isFinite(rem.forgotCheckoutAfterHours)
      ? rem.forgotCheckoutAfterHours
      : 4;
  return Math.max(1, Math.min(16 * 60, Math.round(hrs * 60)));
}

/**
 * Resolves the real local epoch ms when a shift started (persisted timestamp if valid,
 * otherwise dateIso + checkInTime).
 */
export function resolveShiftStartTimestampMs(
  entry: Pick<DayLogEntry, 'dateIso' | 'checkInTime' | 'checkInTimestampMs' | 'shift'>,
  nowMs: number = Date.now()
): number {
  if (
    typeof entry.checkInTimestampMs === 'number' &&
    Number.isFinite(entry.checkInTimestampMs) &&
    entry.checkInTimestampMs > 0 &&
    Math.abs(nowMs - entry.checkInTimestampMs) < 8 * 24 * 3600 * 1000
  ) {
    return entry.checkInTimestampMs;
  }
  const [y, mo, d] = entry.dateIso.split('-').map(Number);
  const startMins = parseTimeToMinutes(entry.checkInTime || '08:00');
  const candidate = new Date(
    y || new Date(nowMs).getFullYear(),
    (mo || 1) - 1,
    d || 1,
    Math.floor(startMins / 60),
    startMins % 60,
    0,
    0
  ).getTime();
  if (candidate > nowMs + 60_000 && (entry.shift === 'night' || candidate - nowMs > 3600_000)) {
    return candidate - 24 * 3600 * 1000;
  }
  return candidate;
}

/**
 * Computes the exact Unix timestamp (ms) when regular work hours finish and overtime begins:
 *  - When overtimeCalcRule === 'after_daily_hours': shift start + dailyWorkHours
 *  - Otherwise ('after_end_time', default): the user's configured regularWorkEndTime (default 06:00 ص)
 *    occurring at or after the shift start (rolling to the next calendar day for overnight shifts).
 */
export function getShiftOvertimeStartTimestampMs(
  entry: Pick<DayLogEntry, 'dateIso' | 'checkInTime' | 'checkInTimestampMs' | 'shift'>,
  settings: SalarySettings,
  nowMs: number = Date.now()
): number {
  const startMs = resolveShiftStartTimestampMs(entry, nowMs);
  if (settings.overtimeCalcRule === 'after_daily_hours') {
    const dailyMins = Math.max(60, Math.round((settings.dailyWorkHours || 8) * 60));
    return startMs + dailyMins * 60 * 1000;
  }

  const endHHMM = getRegularWorkEndTime(settings);
  const endMins = parseTimeToMinutes(endHHMM);
  const startDate = new Date(startMs);
  const target = new Date(
    startDate.getFullYear(),
    startDate.getMonth(),
    startDate.getDate(),
    Math.floor(endMins / 60),
    endMins % 60,
    0,
    0
  );
  // Overnight shift: e.g. started at 22:00 with end time 06:00 -> next morning 06:00
  if (target.getTime() < startMs - 4 * 3600 * 1000) {
    target.setDate(target.getDate() + 1);
  }
  return target.getTime();
}

/**
 * Computes the exact Unix timestamp (ms) when the user-configured Smart Forgotten-Checkout
 * alert should fire for an open shift — supports both:
 *  - 'after_shift': regular work end (overtime start) + custom exact minutes
 *  - 'fixed_time': user's chosen exact clock time (HH:MM) after the shift starts
 */
export function getForgotCheckoutTriggerTimestampMs(
  entry: Pick<DayLogEntry, 'dateIso' | 'checkInTime' | 'checkInTimestampMs' | 'shift'>,
  settings: SalarySettings,
  nowMs: number = Date.now()
): number {
  const rem = getNormalizedReminders(settings.reminders);
  const startMs = resolveShiftStartTimestampMs(entry, nowMs);

  if (rem.forgotCheckoutMode === 'fixed_time' && rem.forgotCheckoutFixedTime) {
    const fixedMins = parseTimeToMinutes(rem.forgotCheckoutFixedTime);
    const startDate = new Date(startMs);
    const target = new Date(
      startDate.getFullYear(),
      startDate.getMonth(),
      startDate.getDate(),
      Math.floor(fixedMins / 60),
      fixedMins % 60,
      0,
      0
    );
    // If fixed alert time is earlier than or equal to shift start (e.g. night shift), roll to next day
    if (target.getTime() <= startMs + 60_000) {
      target.setDate(target.getDate() + 1);
    }
    return target.getTime();
  }

  const otStartMs = getShiftOvertimeStartTimestampMs(entry, settings, nowMs);
  const extraMins = getForgotCheckoutExtraMinutes(rem);
  return otStartMs + extraMins * 60 * 1000;
}

/**
 * Checks today and the past 7 days for any shift that was started (`checkInTime`)
 * without being ended (`!checkOutTime`) and has passed the user's configured
 * smart forgotten-checkout alert threshold (custom duration OR fixed clock time).
 */
export function findForgottenOpenShift(
  allMonths: Record<string, MonthRecord>,
  settings: SalarySettings,
  now: Date = new Date()
): ForgottenShiftInfo | null {
  const dailyHours = Math.max(1, settings.dailyWorkHours || 8);
  const regularEndHHMM = getRegularWorkEndTime(settings);
  const nowMs = now.getTime();

  // Check from today back 7 days (prefer most recent open forgotten shift)
  for (let dayOffset = 0; dayOffset <= 7; dayOffset++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dayOffset);
    const dateIso = toIsoDateLocal(d);
    const entry = getDayEntryFromAllMonths(allMonths, dateIso);
    if (!entry || !entry.checkInTime || entry.checkOutTime) continue;

    const startMs = resolveShiftStartTimestampMs(entry, nowMs);
    const triggerMs = getForgotCheckoutTriggerTimestampMs(entry, settings, nowMs);
    const elapsedMinutes = Math.max(0, Math.floor((nowMs - startMs) / 60000));
    const thresholdMinutes = Math.max(1, Math.round((triggerMs - startMs) / 60000));

    if (nowMs >= triggerMs) {
      const startMins = parseTimeToMinutes(entry.checkInTime);
      const computedRegularEnd = minutesToHHMM(startMins + Math.round(dailyHours * 60));
      const suggestedEndTime =
        settings.overtimeCalcRule === 'after_daily_hours'
          ? computedRegularEnd
          : regularEndHHMM;

      return {
        dateIso,
        entry,
        elapsedMinutes,
        thresholdMinutes,
        suggestedEndTime,
        isFromPreviousDay: dayOffset > 0,
      };
    }
  }

  return null;
}

export function getNormalizedReminders(
  reminders?: WorkReminderSettings
): WorkReminderSettings {
  const defaults = createDefaultReminders();
  if (!reminders) return defaults;
  return {
    ...defaults,
    ...reminders,
    activeDays: Array.isArray(reminders.activeDays)
      ? reminders.activeDays
      : defaults.activeDays,
    customReminders: Array.isArray(reminders.customReminders)
      ? reminders.customReminders
      : [],
  };
}

export function parseTimeToMinutes(hhmm: string): number {
  const [hStr, mStr] = (hhmm || '08:00').split(':');
  const h = Math.max(0, Math.min(23, parseInt(hStr, 10) || 0));
  const m = Math.max(0, Math.min(59, parseInt(mStr, 10) || 0));
  return h * 60 + m;
}

export function minutesToHHMM(totalMinutes: number): string {
  const wrapped = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatTimeAr12h(hhmm: string): string {
  const mins = parseTimeToMinutes(hhmm);
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const suffix = h24 >= 12 ? 'م' : 'ص';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

const AUDIO_DB_NAME = 'my_work_salary_audio_db';
const AUDIO_STORE_NAME = 'tones';
const AUDIO_TONE_KEY = 'reminder_tone';

let activeAudioElement: HTMLAudioElement | null = null;
let activeAudioUrl: string | null = null;
let activeAudioStopTimer: number | null = null;

function openAudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB not supported'));
      return;
    }
    const req = indexedDB.open(AUDIO_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(AUDIO_STORE_NAME)) {
        db.createObjectStore(AUDIO_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open audio DB'));
  });
}

export async function saveCustomToneFile(file: File): Promise<void> {
  const db = await openAudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(AUDIO_STORE_NAME, 'readwrite');
    tx.objectStore(AUDIO_STORE_NAME).put(file, AUDIO_TONE_KEY);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to save custom tone'));
    };
  });
}

export async function loadCustomToneBlob(): Promise<Blob | null> {
  try {
    const db = await openAudioDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(AUDIO_STORE_NAME, 'readonly');
      const req = tx.objectStore(AUDIO_STORE_NAME).get(AUDIO_TONE_KEY);
      req.onsuccess = () => {
        db.close();
        resolve(req.result instanceof Blob ? req.result : null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    });
  } catch {
    return null;
  }
}

export async function clearCustomToneFile(): Promise<void> {
  stopReminderAudio();
  try {
    const db = await openAudioDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(AUDIO_STORE_NAME, 'readwrite');
      tx.objectStore(AUDIO_STORE_NAME).delete(AUDIO_TONE_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // ignore
  }
}

export function stopReminderAudio(): void {
  if (activeAudioStopTimer !== null) {
    window.clearTimeout(activeAudioStopTimer);
    activeAudioStopTimer = null;
  }
  if (activeAudioElement) {
    try {
      activeAudioElement.pause();
      activeAudioElement.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudioElement = null;
  }
  if (activeAudioUrl) {
    URL.revokeObjectURL(activeAudioUrl);
    activeAudioUrl = null;
  }
}

export function playReminderChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [587.33, 783.99, 1046.5]; // D5 -> G5 -> C6 pleasant chime
    const now = ctx.currentTime;

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);

      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.32);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.35);
    });

    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1200);
  } catch {
    // Audio playback may be blocked until user interaction
  }
}

export function vibrateAlarmPhone(): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([400, 200, 400, 200, 600]);
    }
  } catch {
    // ignore unsupported vibration
  }
}

/**
 * Plays the user's custom phone audio tone (from IndexedDB) if configured,
 * falling back cleanly to the built-in chime.
 * When `loopForAlarm` is true, rings repeatedly until stopped (capped at 45s).
 */
export async function playReminderSound(
  useCustomTone: boolean,
  onEnded?: () => void,
  loopForAlarm = false
): Promise<boolean> {
  stopReminderAudio();
  if (loopForAlarm) {
    vibrateAlarmPhone();
  }
  if (useCustomTone) {
    const blob = await loadCustomToneBlob();
    if (blob) {
      try {
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audio.loop = loopForAlarm;
        activeAudioElement = audio;
        activeAudioUrl = url;
        audio.onended = () => {
          if (!loopForAlarm) {
            stopReminderAudio();
            onEnded?.();
          }
        };
        await audio.play();
        activeAudioStopTimer = window.setTimeout(() => {
          stopReminderAudio();
          onEnded?.();
        }, loopForAlarm ? 45000 : 25000);
        return true;
      } catch {
        stopReminderAudio();
      }
    }
  }
  playReminderChime();
  if (loopForAlarm) {
    // Repeat pleasant chime 2 more times while alarm banner is up
    activeAudioStopTimer = window.setTimeout(() => {
      playReminderChime();
      vibrateAlarmPhone();
    }, 1500);
  }
  onEnded?.();
  return false;
}

export const WORK_END_ACTION_TYPE_ID = 'WORK_END_ACTIONS';
export const ACTION_CONTINUE_OVERTIME = 'continue_overtime';
export const ACTION_STOP_WORK_NOW = 'stop_work_now';

interface CapacitorLocalNotifPlugin {
  checkPermissions?: () => Promise<{ display?: string }>;
  requestPermissions?: () => Promise<{ display?: string }>;
  getPending?: () => Promise<{ notifications: Array<{ id: number }> }>;
  cancel?: (opts: { notifications: Array<{ id: number }> }) => Promise<void>;
  registerActionTypes?: (opts: {
    types: Array<{
      id: string;
      actions: Array<{
        id: string;
        title: string;
        foreground?: boolean;
        destructive?: boolean;
      }>;
    }>;
  }) => Promise<void>;
  addListener?: (
    eventName: 'localNotificationActionPerformed',
    listenerFunc: (event: { actionId?: string; notification?: { id?: number } }) => void
  ) => Promise<{ remove: () => Promise<void> }>;
  schedule?: (opts: {
    notifications: Array<{
      id: number;
      title: string;
      body: string;
      actionTypeId?: string;
      schedule:
        | {
            on: { weekday: number; hour: number; minute: number };
            repeats: boolean;
            allowWhileIdle?: boolean;
          }
        | {
            at: Date;
            allowWhileIdle?: boolean;
          };
    }>;
  }) => Promise<void>;
}

async function ensureWorkEndActionTypesRegistered(
  plugin: CapacitorLocalNotifPlugin
): Promise<void> {
  try {
    await plugin.registerActionTypes?.({
      types: [
        {
          id: WORK_END_ACTION_TYPE_ID,
          actions: [
            {
              id: ACTION_CONTINUE_OVERTIME,
              title: 'أكمّل شغل (إضافي)',
              foreground: true,
            },
            {
              id: ACTION_STOP_WORK_NOW,
              title: 'أوقف على كدا (إنهاء)',
              foreground: true,
            },
          ],
        },
      ],
    });
  } catch {
    // ignore if unsupported
  }
}

export function subscribeNativeReminderActions(handlers: {
  onContinueWork: () => void;
  onStopWork: () => void;
}): () => void {
  const plugin = getCapacitorLocalNotifPlugin();
  if (!plugin || typeof plugin.addListener !== 'function') {
    return () => {};
  }

  let removed = false;
  let handleRef: { remove: () => Promise<void> } | null = null;

  void ensureWorkEndActionTypesRegistered(plugin);
  void plugin
    .addListener('localNotificationActionPerformed', (event) => {
      if (event?.actionId === ACTION_STOP_WORK_NOW) {
        handlers.onStopWork();
      } else if (event?.actionId === ACTION_CONTINUE_OVERTIME) {
        handlers.onContinueWork();
      }
    })
    .then((handle) => {
      if (removed) {
        void handle.remove();
      } else {
        handleRef = handle;
      }
    })
    .catch(() => {});

  return () => {
    removed = true;
    if (handleRef) {
      void handleRef.remove().catch(() => {});
    }
  };
}

function getCapacitorLocalNotifPlugin(): CapacitorLocalNotifPlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (
    window as unknown as {
      Capacitor?: {
        isNativePlatform?: () => boolean;
        Plugins?: { LocalNotifications?: CapacitorLocalNotifPlugin };
      };
    }
  ).Capacitor;
  if (!cap?.isNativePlatform?.() || !cap.Plugins?.LocalNotifications) return null;
  return cap.Plugins.LocalNotifications;
}

export async function requestPhoneNotificationPermission(): Promise<
  'granted' | 'denied' | 'default' | 'unsupported'
> {
  const nativePlugin = getCapacitorLocalNotifPlugin();
  if (nativePlugin) {
    try {
      const res = await nativePlugin.requestPermissions?.();
      return res?.display === 'granted' ? 'granted' : 'denied';
    } catch {
      return 'denied';
    }
  }
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

/**
 * When running inside the compiled Android APK (Capacitor), automatically syncs
 * repeating weekly OS-level alarms for every selected weekday so reminders ring
 * even when the app is closed in the background.
 */
export async function syncNativeAndroidReminders(
  reminders: WorkReminderSettings
): Promise<boolean> {
  const plugin = getCapacitorLocalNotifPlugin();
  if (!plugin) return false;

  try {
    const perm = await plugin.checkPermissions?.();
    if (perm?.display !== 'granted') {
      const req = await plugin.requestPermissions?.();
      if (req?.display !== 'granted') return false;
    }

    // Cancel previously scheduled Hodory weekly alarms (IDs 4000..4990)
    const pending = await plugin.getPending?.();
    const oldIds = (pending?.notifications ?? [])
      .map((n) => n.id)
      .filter((id) => id >= 4000 && id <= 4990)
      .map((id) => ({ id }));
    if (oldIds.length > 0) {
      await plugin.cancel?.({ notifications: oldIds });
    }

    if (!reminders.enabled || reminders.activeDays.length === 0) {
      return true;
    }

    await ensureWorkEndActionTypesRegistered(plugin);

    const notifications: Array<{
      id: number;
      title: string;
      body: string;
      actionTypeId?: string;
      schedule: {
        on: { weekday: number; hour: number; minute: number };
        repeats: boolean;
        allowWhileIdle: boolean;
      };
    }> = [];

    let nextId = 4001;
    const overtimeAlertOn = reminders.remindOvertimeStartEnabled !== false;

    for (const jsDay of reminders.activeDays) {
      // Capacitor weekday: 1 = Sunday .. 7 = Saturday
      const capWeekday = ((jsDay % 7) + 7) % 7 + 1;

      if (reminders.remindStartEnabled) {
        const startAlertMins =
          parseTimeToMinutes(reminders.workStartTime) -
          Math.max(0, reminders.remindBeforeMinutes || 0);
        const wrapped = ((startAlertMins % 1440) + 1440) % 1440;
        const hour = Math.floor(wrapped / 60);
        const minute = wrapped % 60;
        notifications.push({
          id: nextId++,
          title:
            reminders.remindBeforeMinutes > 0
              ? `قرب ميعاد الشغل (بعد ${reminders.remindBeforeMinutes} دقيقة)`
              : 'حان ميعاد بداية العمل — حضوري',
          body: `ميعاد شغلك الساعة ${formatTimeAr12h(reminders.workStartTime)} — بالتوفيق في يومك!`,
          schedule: {
            on: { weekday: capWeekday, hour, minute },
            repeats: true,
            allowWhileIdle: true,
          },
        });
      }

      if (reminders.remindEndEnabled || overtimeAlertOn) {
        const endMins = parseTimeToMinutes(reminders.workEndTime);
        notifications.push({
          id: nextId++,
          title: overtimeAlertOn
            ? 'ساعات العمل خلصت — واللي بعد كدا إضافي!'
            : 'انتهى وقت العمل — سجّل يومك في حضوري',
          body: overtimeAlertOn
            ? `الساعة ${formatTimeAr12h(
                reminders.workEndTime
              )} — اختار: تكمل شغل إضافي ولا توقف على كدا وتنهي الوردية؟`
            : `الساعة ${formatTimeAr12h(
                reminders.workEndTime
              )} — اختار: تكمل شغل إضافي ولا توقف على كدا؟`,
          actionTypeId: WORK_END_ACTION_TYPE_ID,
          schedule: {
            on: {
              weekday: capWeekday,
              hour: Math.floor(endMins / 60),
              minute: endMins % 60,
            },
            repeats: true,
            allowWhileIdle: true,
          },
        });
      }

      for (const cr of reminders.customReminders) {
        if (!cr.enabled) continue;
        const cMins = parseTimeToMinutes(cr.time);
        notifications.push({
          id: nextId++,
          title: cr.label || 'تنبيه موعد عمل — حضوري',
          body: `تذكير مجدول الساعة ${formatTimeAr12h(cr.time)}`,
          schedule: {
            on: {
              weekday: capWeekday,
              hour: Math.floor(cMins / 60),
              minute: cMins % 60,
            },
            repeats: true,
            allowWhileIdle: true,
          },
        });
      }
    }

    if (notifications.length > 0) {
      await plugin.schedule?.({ notifications });
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Schedules a one-shot exact OS notification on Android APK for when today's
 * regular work hours finish and overtime starts (either regularWorkEndTime e.g. 6:00 ص
 * or checkInTime + dailyWorkHours).
 */
export async function scheduleTodayOvertimeStartNativeNotification(
  enabled: boolean,
  entry: DayLogEntry | undefined,
  settings: SalarySettings
): Promise<boolean> {
  const plugin = getCapacitorLocalNotifPlugin();
  if (!plugin) return false;

  try {
    await plugin.cancel?.({ notifications: [{ id: 4999 }] });
    if (!enabled || !entry?.checkInTime || entry.checkOutTime) return true;

    const perm = await plugin.checkPermissions?.();
    if (perm?.display !== 'granted') return false;

    const nowMs = Date.now();
    const otStartMs = getShiftOvertimeStartTimestampMs(entry, settings, nowMs);
    if (otStartMs <= nowMs + 5000) return true;

    const target = new Date(otStartMs);
    const otHHMM = `${String(target.getHours()).padStart(2, '0')}:${String(
      target.getMinutes()
    ).padStart(2, '0')}`;

    await ensureWorkEndActionTypesRegistered(plugin);

    await plugin.schedule?.({
      notifications: [
        {
          id: 4999,
          title: 'ساعات العمل الطبيعي خلصت — واللي بعد كدا إضافي!',
          body: `وصلنا للساعة ${formatTimeAr12h(
            otHHMM
          )} (نهاية العمل الطبيعي) — أي وقت زيادة من دلوقتي بيتحسب إضافي. اختار: تكمل شغل إضافي ولا توقف على كدا؟`,
          actionTypeId: WORK_END_ACTION_TYPE_ID,
          schedule: {
            at: target,
            allowWhileIdle: true,
          },
        },
      ],
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Schedules a one-shot Android OS notification (ID 4998) at the exact user-configured
 * smart forgotten-checkout trigger time (custom duration OR fixed clock time).
 */
export async function scheduleTodayForgotCheckoutNativeNotification(
  enabled: boolean,
  entry: DayLogEntry | undefined,
  settings: SalarySettings
): Promise<boolean> {
  const plugin = getCapacitorLocalNotifPlugin();
  if (!plugin) return false;

  try {
    await plugin.cancel?.({ notifications: [{ id: 4998 }] });
    if (!enabled || !entry?.checkInTime || entry.checkOutTime) return true;

    const perm = await plugin.checkPermissions?.();
    if (perm?.display !== 'granted') return false;

    const nowMs = Date.now();
    const triggerMs = getForgotCheckoutTriggerTimestampMs(entry, settings, nowMs);
    if (triggerMs <= nowMs + 5000) return true;

    const target = new Date(triggerMs);
    const targetHHMM = `${String(target.getHours()).padStart(2, '0')}:${String(
      target.getMinutes()
    ).padStart(2, '0')}`;

    await ensureWorkEndActionTypesRegistered(plugin);

    await plugin.schedule?.({
      notifications: [
        {
          id: 4998,
          title: 'نسيت تقفل الوردية؟ — حضوري',
          body: `الوردية شغالة من الساعة ${formatTimeAr12h(
            entry.checkInTime
          )} (وصلنا لميعاد التنبيه ${formatTimeAr12h(
            targetHHMM
          )}). افتح التطبيق لتقفيلها أو تعديل وقت خروجك يدوياً.`,
          actionTypeId: WORK_END_ACTION_TYPE_ID,
          schedule: {
            at: target,
            allowWhileIdle: true,
          },
        },
      ],
    });
    return true;
  } catch {
    return false;
  }
}

export function sendBrowserNotification(title: string, body: string): boolean {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  // On Android Chrome / Installed PWA, ServiceWorkerRegistration.showNotification is required
  if ('serviceWorker' in navigator) {
    void navigator.serviceWorker.ready
      .then((reg) =>
        reg.showNotification(title, {
          body,
          dir: 'rtl',
          lang: 'ar',
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: 'hodory-work-alert',
        })
      )
      .catch(() => {
        try {
          new Notification(title, { body, dir: 'rtl', lang: 'ar', icon: '/pwa-192x192.png' });
        } catch {
          // ignore
        }
      });
    return true;
  }

  try {
    new Notification(title, {
      body,
      dir: 'rtl',
      lang: 'ar',
      icon: '/pwa-192x192.png',
    });
    return true;
  } catch {
    return false;
  }
}

export function getNextReminderSummary(reminders: WorkReminderSettings): string {
  if (!reminders.enabled) return 'التنبيهات متوقفة حالياً';
  if (reminders.activeDays.length === 0) return 'اختر أيام العمل لتفعيل التنبيه';

  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const todayJsDay = now.getDay();

  const candidateEvents: Array<{ dayOffset: number; minutes: number; label: string }> = [];

  for (let offset = 0; offset <= 7; offset++) {
    const jsDay = (todayJsDay + offset) % 7;
    if (!reminders.activeDays.includes(jsDay)) continue;

    if (reminders.remindStartEnabled) {
      const startMins = parseTimeToMinutes(reminders.workStartTime);
      const alertMins = startMins - Math.max(0, reminders.remindBeforeMinutes || 0);
      const normalizedDayOffset = alertMins < 0 ? offset - 1 : offset;
      const wrappedMins = ((alertMins % 1440) + 1440) % 1440;
      if (
        normalizedDayOffset > 0 ||
        (normalizedDayOffset === 0 && wrappedMins > nowMinutes)
      ) {
        candidateEvents.push({
          dayOffset: normalizedDayOffset,
          minutes: wrappedMins,
          label:
            reminders.remindBeforeMinutes > 0
              ? `قبل الشغل بـ ${reminders.remindBeforeMinutes} د`
              : 'بداية الشغل',
        });
      }
    }

    if (reminders.remindEndEnabled) {
      const endMins = parseTimeToMinutes(reminders.workEndTime);
      if (offset > 0 || endMins > nowMinutes) {
        candidateEvents.push({
          dayOffset: offset,
          minutes: endMins,
          label: 'نهاية الشغل وتسجيل اليوم',
        });
      }
    }

    for (const cr of reminders.customReminders) {
      if (!cr.enabled) continue;
      const cMins = parseTimeToMinutes(cr.time);
      if (offset > 0 || cMins > nowMinutes) {
        candidateEvents.push({
          dayOffset: offset,
          minutes: cMins,
          label: cr.label || 'تنبيه مخصص',
        });
      }
    }
  }

  if (candidateEvents.length === 0) return 'لا يوجد تنبيه مفعّل';

  candidateEvents.sort((a, b) =>
    a.dayOffset !== b.dayOffset ? a.dayOffset - b.dayOffset : a.minutes - b.minutes
  );

  const next = candidateEvents[0];
  const dayLabel =
    next.dayOffset === 0
      ? 'اليوم'
      : next.dayOffset === 1
      ? 'بكرة'
      : ARABIC_WEEKDAYS[(todayJsDay + next.dayOffset) % 7];

  return `التنبيه القادم: ${next.label} · ${dayLabel} الساعة ${formatTimeAr12h(
    minutesToHHMM(next.minutes)
  )}`;
}
