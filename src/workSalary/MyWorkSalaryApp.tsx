import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CalendarDays,
  Check,
  Clock,
  Eye,
  EyeOff,
  Lock,
  Moon,
  ReceiptText,
  Search,
  Share2,
  SlidersHorizontal,
  Sun,
  Wallet,
  X,
} from 'lucide-react';
import {
  CustomHolidayItem,
  DEFAULT_TATBEEQ_CHECKOUT_TIME,
  DEFAULT_TATBEEQ_PERMISSION_HOURS,
  DailyExpenseItem,
  DayLogEntry,
  DayStatus,
  InstallmentItem,
  ManualAttendancePayload,
  MonthlyCommitment,
  PermissionType,
  SaharType,
  SalaryRaiseRecord,
  SalarySettings,
  SalaryTransaction,
  SavingsGoalItem,
  WorkReminderSettings,
  WorkSalaryState,
  createCleanInitialState,
  createDemoInitialState,
  createEmptyMonthRecord,
  formatDayDateAr,
  getCurrentHHMM,
  getCurrentMonthKey,
  getDayEntryFromAllMonths,
  getImpliedRegularStartTime,
  getJsDayFromIso,
  getNormalizedShiftPresets,
  getPayrollPeriodDates,
  getPostEndTimeQuickOptions,
  getRegularWorkEndTime,
  getTodayIso,
  getWeeklyOffDays,
  isWeeklyOffDate,
} from './types';
import { deleteDayAttachment } from './attachmentUtils';
import {
  buildWhatsappPayslip,
  calculateShiftTimes,
  computeMonthlyPayroll,
  formatHoursToHrMinAr,
} from './calculations';
import { DashboardView } from './DashboardView';
import { CalendarLogView } from './CalendarLogView';
import { TransactionsView } from './TransactionsView';
import { SettingsView } from './SettingsView';
import { DayEntryModal } from './DayEntryModal';
import { PinLockScreen } from './PinLockScreen';
import { PrivacyProvider } from './PrivacyContext';
import { createSavingsGoalRecord } from './SavingsGoalsPanel';
import { GlobalSearchModal } from './GlobalSearchModal';
import { OfflineIndicator } from './PWAInstallButton';
import { ManualTimeInput } from './ManualTimeInput';
import { copyTextMobileSafe } from './mobileUtils';
import hodoryLogo from '../assets/images/hodory_app_logo_1795935345056.jpg';
import {
  AppearancePrefs,
  applyAppearancePrefsToDom,
  loadAppearancePrefs,
  saveAndApplyAppearancePrefs,
} from './themePrefs';
import {
  ActiveReminderAlert,
  ForgottenShiftInfo,
  findForgottenOpenShift,
  formatTimeAr12h,
  getNormalizedReminders,
  getShiftOvertimeStartTimestampMs,
  minutesToHHMM,
  parseTimeToMinutes,
  playReminderSound,
  scheduleTodayForgotCheckoutNativeNotification,
  scheduleTodayOvertimeStartNativeNotification,
  sendBrowserNotification,
  stopReminderAudio,
  subscribeNativeReminderActions,
  syncNativeAndroidReminders,
} from './reminderUtils';

type TabKey = 'dashboard' | 'calendar' | 'transactions' | 'settings';

const STORAGE_KEY = 'my_work_salary_tracker_v1';
const THEME_KEY = 'my_work_salary_theme_v1';
const FIRED_REMINDERS_KEY = 'my_work_salary_fired_reminders_v1';
const PIN_STORAGE_KEY = 'my_work_salary_pin_v1';
const PRIVACY_STORAGE_KEY = 'my_work_salary_privacy_v1';

interface MyWorkSalaryAppProps {
  onSwitchToShiftTracker?: () => void;
}

function loadInitialState(): WorkSalaryState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WorkSalaryState;
      if (parsed && parsed.settings && parsed.months && Array.isArray(parsed.transactions)) {
        const currentMonth = getCurrentMonthKey();
        const activeMonthKey = parsed.activeMonthKey || currentMonth;
        if (!parsed.months[activeMonthKey]) {
          parsed.months[activeMonthKey] = createEmptyMonthRecord(activeMonthKey);
        }
        return {
          ...parsed,
          settings: {
            ...parsed.settings,
            salaryMode: 'monthly',
          },
          activeMonthKey,
          commitments: Array.isArray(parsed.commitments) ? parsed.commitments : [],
          installments: Array.isArray(parsed.installments) ? parsed.installments : [],
          savingsGoals: Array.isArray(parsed.savingsGoals) ? parsed.savingsGoals : [],
          salaryHistory: Array.isArray(parsed.salaryHistory) ? parsed.salaryHistory : [],
          dailyExpenses: Array.isArray(parsed.dailyExpenses) ? parsed.dailyExpenses : [],
          vaultDocs: Array.isArray(parsed.vaultDocs) ? parsed.vaultDocs : [],
          customHolidays: Array.isArray(parsed.customHolidays) ? parsed.customHolidays : [],
          shiftTasks: Array.isArray(parsed.shiftTasks) ? parsed.shiftTasks : [],
        };
      }
    }
  } catch {
    // fallback to demo state
  }
  return createDemoInitialState();
}

function loadSavedPin(): string | null {
  try {
    const raw = localStorage.getItem(PIN_STORAGE_KEY);
    if (raw && /^\d{4}$/.test(raw)) return raw;
  } catch {
    // ignore
  }
  return null;
}

function loadPrivacyMode(): boolean {
  try {
    return localStorage.getItem(PRIVACY_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export const MyWorkSalaryApp: React.FC<MyWorkSalaryAppProps> = () => {
  const [state, setState] = useState<WorkSalaryState>(() => loadInitialState());
  const [pinCode, setPinCode] = useState<string | null>(() => loadSavedPin());
  const [isLocked, setIsLocked] = useState<boolean>(() => Boolean(loadSavedPin()));
  const [isPrivate, setIsPrivate] = useState<boolean>(() => loadPrivacyMode());
  const [appearance, setAppearance] = useState<AppearancePrefs>(() => loadAppearancePrefs());
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<TabKey>('dashboard');

  useEffect(() => {
    applyAppearancePrefsToDom(appearance);
  }, [appearance]);

  const handleChangeAppearance = (next: AppearancePrefs) => {
    setAppearance(next);
    saveAndApplyAppearancePrefs(next);
  };
  const [editingDateIso, setEditingDateIso] = useState<string | null>(null);
  const [copiedPayslip, setCopiedPayslip] = useState(false);
  const [activeAlert, setActiveAlert] = useState<ActiveReminderAlert | null>(null);
  const [shiftChoiceNotice, setShiftChoiceNotice] = useState<string | null>(null);
  const [dismissedForgottenDates, setDismissedForgottenDates] = useState<Record<string, boolean>>({});
  const [forgottenShift, setForgottenShift] = useState<ForgottenShiftInfo | null>(null);
  const [forgotManualIn, setForgotManualIn] = useState('08:00');
  const [forgotManualOut, setForgotManualOut] = useState('16:00');
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
    } catch {
      // ignore
    }
    return false;
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', isDark ? '#0B1120' : '#047857');
    }
    try {
      localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [isDark]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota errors
    }
  }, [state]);

  const triggerAlert = useCallback(
    (alert: ActiveReminderAlert, soundEnabled: boolean, useCustomTone = false) => {
      setActiveAlert(alert);
      if (soundEnabled) {
        void playReminderSound(useCustomTone, undefined, true);
      }
      sendBrowserNotification(alert.title, alert.body);
    },
    []
  );

  // Sync repeating weekly OS alarms whenever running inside Android APK (Capacitor)
  useEffect(() => {
    const rem = getNormalizedReminders(state.settings.reminders);
    void syncNativeAndroidReminders(rem);
  }, [state.settings.reminders]);

  // Sync dynamic one-shot Android OS notifications for today's check-in:
  // (1) overtime-start alert (ID 4999) + (2) smart forgotten-checkout alert (ID 4998)
  const todayIsoForAlarm = getTodayIso();
  const todayEntryForAlarm = getDayEntryFromAllMonths(state.months, todayIsoForAlarm);
  useEffect(() => {
    const rem = getNormalizedReminders(state.settings.reminders);
    const overtimeAlertOn = rem.enabled && rem.remindOvertimeStartEnabled !== false;
    const forgotAlertOn = rem.enabled && rem.remindForgotCheckoutEnabled !== false;
    void scheduleTodayOvertimeStartNativeNotification(
      overtimeAlertOn,
      todayEntryForAlarm,
      state.settings
    );
    void scheduleTodayForgotCheckoutNativeNotification(
      forgotAlertOn,
      todayEntryForAlarm,
      state.settings
    );
  }, [
    state.settings,
    todayEntryForAlarm,
  ]);

  // Continuously check for any forgotten open shift (today OR previous days)
  useEffect(() => {
    const rem = getNormalizedReminders(state.settings.reminders);
    if (rem.remindForgotCheckoutEnabled === false) {
      setForgottenShift(null);
      return;
    }

    const refreshForgotten = () => {
      const found = findForgottenOpenShift(state.months, state.settings, new Date());
      if (found && !dismissedForgottenDates[found.dateIso]) {
        setForgottenShift((prev) => {
          if (!prev || prev.dateIso !== found.dateIso) {
            setForgotManualIn(found.entry.checkInTime || '08:00');
            setForgotManualOut(found.suggestedEndTime);
          }
          return found;
        });
      } else {
        setForgottenShift(null);
      }
    };

    refreshForgotten();
    const intervalId = window.setInterval(refreshForgotten, 60000);
    return () => window.clearInterval(intervalId);
  }, [state.months, state.settings, dismissedForgottenDates]);

  // Live Work Schedule Reminder Checker (checks every 15s, deduplicated per day)
  useEffect(() => {
    const rem = getNormalizedReminders(state.settings.reminders);
    if (!rem.enabled) return;

    const checkNow = () => {
      const now = new Date();
      const todayIso = getTodayIso();
      const jsDay = now.getDay();

      const currentHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(
        now.getMinutes()
      ).padStart(2, '0')}`;

      let firedMap: Record<string, boolean> = {};
      try {
        const raw = localStorage.getItem(FIRED_REMINDERS_KEY);
        if (raw) firedMap = JSON.parse(raw) as Record<string, boolean>;
      } catch {
        firedMap = {};
      }

      const markFired = (key: string) => {
        firedMap[key] = true;
        // Keep only today's keys so storage never grows
        const pruned: Record<string, boolean> = {};
        for (const k of Object.keys(firedMap)) {
          if (k.startsWith(todayIso)) pruned[k] = true;
        }
        try {
          localStorage.setItem(FIRED_REMINDERS_KEY, JSON.stringify(pruned));
        } catch {
          // ignore
        }
      };

      const overtimeAlertOn = rem.remindOvertimeStartEnabled !== false;

      // Dynamic Check-In Overtime Start Alert (fires at configured regularWorkEndTime e.g. 6:00 ص, or after dailyWorkHours)
      const todayEntryNow = getDayEntryFromAllMonths(state.months, todayIso);
      if (overtimeAlertOn && todayEntryNow?.checkInTime && !todayEntryNow.checkOutTime) {
        const otStartMs = getShiftOvertimeStartTimestampMs(
          todayEntryNow,
          state.settings,
          now.getTime()
        );
        const otDate = new Date(otStartMs);
        const otStartHHMM = `${String(otDate.getHours()).padStart(2, '0')}:${String(
          otDate.getMinutes()
        ).padStart(2, '0')}`;
        const otKey = `${todayIso}_ot_start_${otStartHHMM}`;
        if (currentHHMM === otStartHHMM && !firedMap[otKey]) {
          markFired(otKey);
          triggerAlert(
            {
              id: otKey,
              kind: 'end',
              timeLabel: formatTimeAr12h(otStartHHMM),
              title: 'ساعات العمل الطبيعي خلصت — واللي بعد كدا إضافي!',
              body: `وصلنا للساعة ${formatTimeAr12h(
                otStartHHMM
              )} (نهاية العمل الطبيعي) — أي وقت زيادة من دلوقتي بيتحسبلك إضافي!`,
            },
            rem.soundEnabled,
            Boolean(rem.customToneName)
          );
          return;
        }
      }

      // Smart Forgotten Check-Out Alert (fires once per threshold config if any shift is left open)
      if (rem.remindForgotCheckoutEnabled !== false) {
        const forgotten = findForgottenOpenShift(state.months, state.settings, now);
        if (forgotten && !dismissedForgottenDates[forgotten.dateIso]) {
          const forgotKey = `${todayIso}_forgot_${forgotten.dateIso}_${forgotten.thresholdMinutes}`;
          if (!firedMap[forgotKey]) {
            markFired(forgotKey);
            const hrs = Math.floor(forgotten.elapsedMinutes / 60);
            const mins = forgotten.elapsedMinutes % 60;
            triggerAlert(
              {
                id: forgotKey,
                kind: 'forgot_checkout',
                timeLabel: formatTimeAr12h(currentHHMM),
                targetDateIso: forgotten.dateIso,
                defaultCheckOutHHMM: forgotten.suggestedEndTime,
                title: forgotten.isFromPreviousDay
                  ? `نسيت تقفل وردية ${formatDayDateAr(forgotten.dateIso)}؟`
                  : 'نسيت تقفل الوردية النهاردة؟',
                body: `الوردية شغالة من الساعة ${formatTimeAr12h(
                  forgotten.entry.checkInTime || '08:00'
                )} (عدّى عليها ${hrs} س${mins > 0 ? ` و${mins} د` : ''}). عدّل وقت خروجك الفعلي يدوياً الآن عشان الإضافي يتحسب صح.`,
              },
              rem.soundEnabled,
              Boolean(rem.customToneName)
            );
            return;
          }
        }
      }

      if (!rem.activeDays.includes(jsDay)) return;

      if (rem.remindStartEnabled) {
        const startAlertMins =
          parseTimeToMinutes(rem.workStartTime) - Math.max(0, rem.remindBeforeMinutes || 0);
        const startAlertHHMM = minutesToHHMM(startAlertMins);
        const key = `${todayIso}_start_${startAlertHHMM}`;
        if (currentHHMM === startAlertHHMM && !firedMap[key]) {
          markFired(key);
          triggerAlert(
            {
              id: key,
              kind: 'start',
              timeLabel: formatTimeAr12h(rem.workStartTime),
              title:
                rem.remindBeforeMinutes > 0
                  ? `قرب ميعاد الشغل (بعد ${rem.remindBeforeMinutes} دقيقة)`
                  : 'حان ميعاد بداية العمل',
              body: `ميعاد شغلك الساعة ${formatTimeAr12h(rem.workStartTime)} — بالتوفيق في يومك!`,
            },
            rem.soundEnabled,
            Boolean(rem.customToneName)
          );
          return;
        }
      }

      if (rem.remindEndEnabled || overtimeAlertOn) {
        const key = `${todayIso}_end_${rem.workEndTime}`;
        if (currentHHMM === rem.workEndTime && !firedMap[key]) {
          markFired(key);
          triggerAlert(
            {
              id: key,
              kind: 'end',
              timeLabel: formatTimeAr12h(rem.workEndTime),
              title: overtimeAlertOn
                ? 'ساعات العمل خلصت — واللي بعد كدا إضافي!'
                : 'انتهى وقت العمل — سجّل يومك الآن',
              body: overtimeAlertOn
                ? `الساعة ${formatTimeAr12h(
                    rem.workEndTime
                  )} — خلصت ساعات شغلك الرسمية، وأي وقت زيادة من دلوقتي بيتحسبلك إضافي.`
                : `الساعة ${formatTimeAr12h(
                    rem.workEndTime
                  )} — ما تنساش تسجّل حضور النهاردة أو أي ساعات إضافي.`,
            },
            rem.soundEnabled,
            Boolean(rem.customToneName)
          );
          return;
        }
      }

      for (const cr of rem.customReminders) {
        if (!cr.enabled) continue;
        const key = `${todayIso}_custom_${cr.id}_${cr.time}`;
        if (currentHHMM === cr.time && !firedMap[key]) {
          markFired(key);
          triggerAlert(
            {
              id: key,
              kind: 'custom',
              timeLabel: formatTimeAr12h(cr.time),
              title: cr.label || 'تنبيه موعد عمل',
              body: `تذكير مجدول الساعة ${formatTimeAr12h(cr.time)}`,
            },
            rem.soundEnabled,
            Boolean(rem.customToneName)
          );
          return;
        }
      }
    };

    checkNow();
    const timer = window.setInterval(checkNow, 15000);
    return () => window.clearInterval(timer);
  }, [
    state.settings,
    state.months,
    dismissedForgottenDates,
    triggerAlert,
  ]);

  const handleTestReminder = () => {
    const rem = getNormalizedReminders(state.settings.reminders);
    triggerAlert(
      {
        id: `test_${Date.now()}`,
        kind: 'end',
        timeLabel: formatTimeAr12h(rem.workEndTime),
        title: 'ساعات العمل خلصت — واللي بعد كدا إضافي!',
        body: `مواعيدك: ${formatTimeAr12h(rem.workStartTime)} إلى ${formatTimeAr12h(
          rem.workEndTime
        )}. اختار الآن: تكمل شغل إضافي ولا توقف على كدا وتنهي الوردية؟`,
      },
      rem.soundEnabled,
      Boolean(rem.customToneName)
    );
  };

  const activeMonth = useMemo(() => {
    return (
      state.months[state.activeMonthKey] ?? createEmptyMonthRecord(state.activeMonthKey)
    );
  }, [state.months, state.activeMonthKey]);

  const summary = useMemo(
    () =>
      computeMonthlyPayroll(
        state.settings,
        state.months,
        state.activeMonthKey,
        state.transactions
      ),
    [state.settings, state.months, state.activeMonthKey, state.transactions]
  );

  const handleChangeMonth = (monthKey: string) => {
    setState((prev) => ({
      ...prev,
      activeMonthKey: monthKey,
      months: prev.months[monthKey]
        ? prev.months
        : { ...prev.months, [monthKey]: createEmptyMonthRecord(monthKey) },
    }));
  };

  const handleSaveDay = (entry: DayLogEntry) => {
    const monthKey = entry.dateIso.slice(0, 7);
    setState((prev) => {
      const monthRec = prev.months[monthKey] ?? createEmptyMonthRecord(monthKey);
      return {
        ...prev,
        isDemoData: false,
        months: {
          ...prev.months,
          [monthKey]: {
            ...monthRec,
            days: {
              ...monthRec.days,
              [entry.dateIso]: entry,
            },
          },
        },
      };
    });
  };

  const handleDeleteDay = (dateIso: string) => {
    const monthKey = dateIso.slice(0, 7);
    void deleteDayAttachment(dateIso).catch(() => {});
    setState((prev) => {
      const monthRec = prev.months[monthKey];
      if (!monthRec) return prev;
      const nextDays = { ...monthRec.days };
      delete nextDays[dateIso];
      return {
        ...prev,
        months: {
          ...prev.months,
          [monthKey]: {
            ...monthRec,
            days: nextDays,
          },
        },
      };
    });
  };

  const handleQuickLogToday = (
    status: DayStatus,
    overtimeHours = 0,
    isTatbeeq?: boolean,
    saharType?: SaharType
  ) => {
    const todayIso = getTodayIso();
    const existing = getDayEntryFromAllMonths(state.months, todayIso);
    const effectiveStatus: DayStatus =
      status === 'present' && isWeeklyOffDate(todayIso, state.settings) ? 'extra_day' : status;
    const isWorkingStatus =
      effectiveStatus === 'present' ||
      effectiveStatus === 'half_day' ||
      effectiveStatus === 'extra_day';
    const nextSahar: SaharType | undefined = isWorkingStatus
      ? saharType !== undefined
        ? saharType === 'none'
          ? undefined
          : saharType
        : existing?.saharType
      : undefined;
    const isEnablingTatbeeq = isWorkingStatus && isTatbeeq === true;
    const nextIsTatbeeq = isWorkingStatus
      ? isTatbeeq !== undefined
        ? isTatbeeq || undefined
        : existing?.isTatbeeq
      : undefined;
    // Tatbeeq in work counts as a normal day (present) with default checkout 1:00 م and 4h permission (adjustable <4h)
    const finalStatus: DayStatus = isEnablingTatbeeq ? 'present' : effectiveStatus;
    const nextCheckOutTime = isEnablingTatbeeq
      ? existing?.checkOutTime || DEFAULT_TATBEEQ_CHECKOUT_TIME
      : existing?.checkOutTime;
    const nextPermType: PermissionType | undefined = isEnablingTatbeeq
      ? existing?.permissionType ?? 'evening'
      : existing?.permissionType;
    const nextPermHours: number | undefined = isEnablingTatbeeq
      ? existing?.permissionHours !== undefined
        ? existing.permissionHours
        : DEFAULT_TATBEEQ_PERMISSION_HOURS
      : existing?.permissionHours;

    handleSaveDay({
      dateIso: todayIso,
      status: finalStatus,
      isTatbeeq: nextIsTatbeeq,
      saharType: nextSahar,
      leaveKind: finalStatus === 'paid_leave' ? existing?.leaveKind ?? 'annual' : undefined,
      shift: existing?.shift ?? 'morning',
      checkInTime: existing?.checkInTime,
      checkInTimestampMs: isEnablingTatbeeq ? undefined : existing?.checkInTimestampMs,
      checkOutTime: nextCheckOutTime,
      lateMinutes: existing?.lateMinutes,
      isCarDelay: existing?.isCarDelay,
      carDelayMinutes: existing?.carDelayMinutes,
      permissionType: nextPermType,
      permissionHours: nextPermHours,
      overtimeHours: isEnablingTatbeeq ? 0 : overtimeHours,
      dailyBonus: existing?.dailyBonus ?? 0,
      dailyDeduction: existing?.dailyDeduction ?? 0,
      note: existing?.note,
      hasAttachment: existing?.hasAttachment,
      attachmentName: existing?.attachmentName,
    });
  };

  const handlePunchTodayIn = (shiftOverride?: 'morning' | 'night') => {
    const todayIso = getTodayIso();
    const nowHHMM = getCurrentHHMM();
    const existing = getDayEntryFromAllMonths(state.months, todayIso);
    const defaultShiftByHour: 'morning' | 'night' =
      new Date().getHours() >= 18 || new Date().getHours() < 4 ? 'night' : 'morning';
    const shiftKey =
      shiftOverride ??
      (existing?.shift === 'night'
        ? 'night'
        : existing?.shift === 'morning'
        ? 'morning'
        : defaultShiftByHour);
    const shiftPreset = getNormalizedShiftPresets(state.settings)[shiftKey];
    const overtimeRule = state.settings.overtimeCalcRule ?? 'after_end_time';

    let overtimeHours = existing?.overtimeHours ?? 0;
    let workHours = existing?.workHours;
    let lateMinutes: number | undefined;

    if (existing?.checkOutTime) {
      const calc = calculateShiftTimes(
        nowHHMM,
        existing.checkOutTime,
        overtimeRule === 'after_end_time'
          ? getImpliedRegularStartTime(
              getRegularWorkEndTime(state.settings),
              state.settings.dailyWorkHours
            )
          : shiftPreset.startTime,
        state.settings.dailyWorkHours,
        overtimeRule === 'after_end_time'
          ? getRegularWorkEndTime(state.settings)
          : shiftPreset.endTime,
        overtimeRule
      );
      overtimeHours = calc.overtimeHours;
      lateMinutes = calc.lateMinutes > 0 ? calc.lateMinutes : undefined;
      if (state.settings.salaryMode === 'hourly') workHours = calc.workedHours;
    } else {
      const diffLate = parseTimeToMinutes(nowHHMM) - parseTimeToMinutes(shiftPreset.startTime || '08:00');
      lateMinutes = diffLate > 0 && diffLate <= 240 ? diffLate : undefined;
    }

    const isOffDayToday = isWeeklyOffDate(todayIso, state.settings);
    const manualNote =
      existing?.note ||
      `بدء الوردية يدوياً (${shiftKey === 'night' ? 'ليلية' : 'صباحية'}${
        isOffDayToday ? ' · يوم راحة إضافي' : ''
      }) الساعة ${formatTimeAr12h(nowHHMM)}`;

    handleSaveDay({
      dateIso: todayIso,
      status: existing?.status === 'extra_day' || isOffDayToday ? 'extra_day' : 'present',
      shift: shiftKey,
      isTatbeeq: existing?.isTatbeeq,
      saharType: existing?.saharType,
      checkInTime: nowHHMM,
      checkInTimestampMs: existing?.checkOutTime ? undefined : Date.now(),
      checkOutTime: existing?.checkOutTime,
      lateMinutes,
      isCarDelay: existing?.isCarDelay,
      carDelayMinutes: existing?.carDelayMinutes,
      permissionType: existing?.permissionType,
      permissionHours: existing?.permissionHours,
      workHours,
      overtimeHours,
      dailyBonus: existing?.dailyBonus ?? 0,
      dailyDeduction: existing?.dailyDeduction ?? 0,
      note: manualNote,
      hasAttachment: existing?.hasAttachment,
      attachmentName: existing?.attachmentName,
    });
  };

  const handlePunchTodayOut = () => {
    const todayIso = getTodayIso();
    const nowHHMM = getCurrentHHMM();
    const existing = getDayEntryFromAllMonths(state.months, todayIso);
    const shiftKey = existing?.shift ?? 'morning';
    const shiftPreset = getNormalizedShiftPresets(state.settings)[shiftKey];
    const overtimeRule = state.settings.overtimeCalcRule ?? 'after_end_time';
    const regularEndHHMM = getRegularWorkEndTime(state.settings);
    const expectedStart =
      overtimeRule === 'after_end_time'
        ? getImpliedRegularStartTime(regularEndHHMM, state.settings.dailyWorkHours)
        : shiftPreset.startTime;
    const expectedEnd =
      overtimeRule === 'after_end_time' ? regularEndHHMM : shiftPreset.endTime;
    const inTime = existing?.checkInTime || expectedStart || '22:00';

    const calc = calculateShiftTimes(
      inTime,
      nowHHMM,
      expectedStart,
      state.settings.dailyWorkHours,
      expectedEnd,
      overtimeRule
    );

    const isOffDayToday = isWeeklyOffDate(todayIso, state.settings);

    handleSaveDay({
      dateIso: todayIso,
      status: existing?.status === 'extra_day' || isOffDayToday ? 'extra_day' : 'present',
      shift: shiftKey,
      isTatbeeq: existing?.isTatbeeq,
      saharType: existing?.saharType,
      checkInTime: inTime,
      checkInTimestampMs: undefined,
      checkOutTime: nowHHMM,
      lateMinutes: calc.lateMinutes > 0 ? calc.lateMinutes : undefined,
      permissionType: existing?.permissionType,
      permissionHours: existing?.permissionHours,
      workHours: state.settings.salaryMode === 'hourly' ? calc.workedHours : existing?.workHours,
      overtimeHours: calc.overtimeHours,
      dailyBonus: existing?.dailyBonus ?? 0,
      dailyDeduction: existing?.dailyDeduction ?? 0,
      note: existing?.note,
      hasAttachment: existing?.hasAttachment,
      attachmentName: existing?.attachmentName,
    });
  };

  const handleContinueWorkingOvertime = () => {
    const todayIso = getTodayIso();
    const existing = getDayEntryFromAllMonths(state.months, todayIso);
    const rem = getNormalizedReminders(state.settings.reminders);
    const shiftKey = existing?.shift === 'night' ? 'night' : 'morning';
    const shiftPreset = getNormalizedShiftPresets(state.settings)[shiftKey];
    const startTime = existing?.checkInTime || shiftPreset.startTime || rem.workStartTime || '08:00';
    const isOffDayToday = isWeeklyOffDate(todayIso, state.settings);

    let startMs = existing?.checkInTimestampMs;
    if (!startMs || !Number.isFinite(startMs)) {
      const [y, mo, d] = todayIso.split('-').map(Number);
      const [hh, mm] = startTime.split(':').map(Number);
      const candidate = new Date(y, (mo || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0).getTime();
      startMs = candidate > Date.now() + 60_000 ? candidate - 24 * 3600 * 1000 : candidate;
    }

    handleSaveDay({
      dateIso: todayIso,
      status: existing?.status === 'extra_day' || isOffDayToday ? 'extra_day' : 'present',
      shift: shiftKey,
      isTatbeeq: existing?.isTatbeeq,
      saharType: existing?.saharType,
      checkInTime: startTime,
      checkInTimestampMs: startMs,
      checkOutTime: undefined, // keep shift running into overtime until user ends it
      lateMinutes: existing?.lateMinutes,
      permissionType: existing?.permissionType,
      permissionHours: existing?.permissionHours,
      workHours: existing?.workHours,
      overtimeHours: existing?.overtimeHours ?? 0,
      dailyBonus: existing?.dailyBonus ?? 0,
      dailyDeduction: existing?.dailyDeduction ?? 0,
      note: existing?.note,
      hasAttachment: existing?.hasAttachment,
      attachmentName: existing?.attachmentName,
    });

    setShiftChoiceNotice(
      'تمام! مكمل شغل — العدّاد شغال والوقت من دلوقتي بيتحسبلك إضافي لحد ما تضغط «إنهاء الوردية».'
    );
    window.setTimeout(() => setShiftChoiceNotice(null), 5000);
  };

  const nativeReminderHandlersRef = useRef({
    onContinueWork: () => {},
    onStopWork: () => {},
  });
  nativeReminderHandlersRef.current = {
    onContinueWork: () => {
      stopReminderAudio();
      setActiveAlert(null);
      handleContinueWorkingOvertime();
    },
    onStopWork: () => {
      stopReminderAudio();
      setActiveAlert(null);
      handlePunchTodayOut();
      setShiftChoiceNotice('تم إيقاف العمل وإنهاء الوردية وتسجيل وقت خروجك بنجاح.');
      window.setTimeout(() => setShiftChoiceNotice(null), 4500);
    },
  };

  // Listen for Android APK notification shade actions (Continue Working vs Stop Here)
  useEffect(() => {
    return subscribeNativeReminderActions({
      onContinueWork: () => nativeReminderHandlersRef.current.onContinueWork(),
      onStopWork: () => nativeReminderHandlersRef.current.onStopWork(),
    });
  }, []);

  const handleSaveShiftTimesForDate = (
    targetDateIso: string,
    checkInTime: string,
    checkOutTime: string
  ) => {
    const existing = getDayEntryFromAllMonths(state.months, targetDateIso);
    const shiftKey = existing?.shift ?? 'morning';
    const shiftPreset = getNormalizedShiftPresets(state.settings)[shiftKey];
    const overtimeRule = state.settings.overtimeCalcRule ?? 'after_end_time';
    const regularEndHHMM = getRegularWorkEndTime(state.settings);
    const expectedStart =
      overtimeRule === 'after_end_time'
        ? getImpliedRegularStartTime(regularEndHHMM, state.settings.dailyWorkHours)
        : shiftPreset.startTime;
    const expectedEnd =
      overtimeRule === 'after_end_time' ? regularEndHHMM : shiftPreset.endTime;

    const calc = calculateShiftTimes(
      checkInTime,
      checkOutTime,
      expectedStart,
      state.settings.dailyWorkHours,
      expectedEnd,
      overtimeRule
    );

    const isOffDay = isWeeklyOffDate(targetDateIso, state.settings);

    handleSaveDay({
      dateIso: targetDateIso,
      status: existing?.status === 'extra_day' || isOffDay ? 'extra_day' : 'present',
      shift: shiftKey,
      isTatbeeq: existing?.isTatbeeq,
      saharType: existing?.saharType,
      checkInTime,
      checkInTimestampMs: undefined,
      checkOutTime,
      lateMinutes: calc.lateMinutes > 0 ? calc.lateMinutes : undefined,
      isCarDelay: existing?.isCarDelay,
      carDelayMinutes: existing?.carDelayMinutes,
      permissionType: existing?.permissionType,
      permissionHours: existing?.permissionHours,
      workHours: state.settings.salaryMode === 'hourly' ? calc.workedHours : existing?.workHours,
      overtimeHours: calc.overtimeHours,
      dailyBonus: existing?.dailyBonus ?? 0,
      dailyDeduction: existing?.dailyDeduction ?? 0,
      note: existing?.note,
      hasAttachment: existing?.hasAttachment,
      attachmentName: existing?.attachmentName,
    });
  };

  const handleSaveTodayShiftTimes = (checkInTime: string, checkOutTime: string) => {
    handleSaveShiftTimesForDate(getTodayIso(), checkInTime, checkOutTime);
    setShiftChoiceNotice(
      `تم حفظ أوقات الوردية يدوياً (${formatTimeAr12h(checkInTime)} – ${formatTimeAr12h(
        checkOutTime
      )}) وحساب الإضافي تلقائياً.`
    );
    window.setTimeout(() => setShiftChoiceNotice(null), 4500);
  };

  const handleSaveManualAttendance = (payload: ManualAttendancePayload) => {
    const existing = getDayEntryFromAllMonths(state.months, payload.dateIso);
    const shiftKey = existing?.shift ?? 'morning';
    const shiftPreset = getNormalizedShiftPresets(state.settings)[shiftKey];
    const overtimeRule = state.settings.overtimeCalcRule ?? 'after_end_time';
    const regularEndHHMM = getRegularWorkEndTime(state.settings);
    const expectedStart =
      overtimeRule === 'after_end_time'
        ? getImpliedRegularStartTime(regularEndHHMM, state.settings.dailyWorkHours)
        : shiftPreset.startTime;
    const expectedEnd =
      overtimeRule === 'after_end_time' ? regularEndHHMM : shiftPreset.endTime;

    const validPerm =
      payload.permissionType !== 'none' &&
      typeof payload.permissionHours === 'number' &&
      payload.permissionHours > 0;
    const nextPermType: PermissionType | undefined = validPerm
      ? payload.permissionType === 'morning'
        ? 'morning'
        : 'evening'
      : undefined;
    const nextPermHours: number | undefined = validPerm
      ? Math.round((payload.permissionHours || 0) * 10000) / 10000
      : undefined;

    const nextIsCarDelay =
      payload.isCarDelay !== undefined ? Boolean(payload.isCarDelay) : existing?.isCarDelay;
    const nextCarDelayMinutes = nextIsCarDelay
      ? payload.carDelayMinutes !== undefined
        ? payload.carDelayMinutes > 0
          ? Math.round(payload.carDelayMinutes)
          : undefined
        : existing?.carDelayMinutes
      : undefined;

    if (payload.isTatbeeq) {
      const inMins = parseTimeToMinutes(payload.checkInTime);
      let outMins = parseTimeToMinutes(payload.checkOutTime);
      if (outMins <= inMins) outMins += 1440;
      const workedHours = Math.round(((outMins - inMins) / 60) * 10000) / 10000;

      handleSaveDay({
        dateIso: payload.dateIso,
        status: 'present', // يوم عادي في حالة التطبيق
        shift: shiftKey,
        isTatbeeq: true,
        saharType: undefined,
        checkInTime: payload.checkInTime,
        checkInTimestampMs: undefined,
        checkOutTime: payload.checkOutTime,
        lateMinutes: undefined,
        isCarDelay: nextIsCarDelay || undefined,
        carDelayMinutes: nextCarDelayMinutes,
        permissionType: nextPermType,
        permissionHours: nextPermHours,
        workHours: state.settings.salaryMode === 'hourly' ? workedHours : existing?.workHours,
        overtimeHours: 0,
        dailyBonus: existing?.dailyBonus ?? 0,
        dailyDeduction: existing?.dailyDeduction ?? 0,
        note: existing?.note,
        hasAttachment: existing?.hasAttachment,
        attachmentName: existing?.attachmentName,
      });

      setShiftChoiceNotice(
        `تم تسجيل ${formatDayDateAr(payload.dateIso)} (تطبيق · يوم عادي): دخول ${formatTimeAr12h(
          payload.checkInTime
        )} — انصراف ${formatTimeAr12h(payload.checkOutTime)}${
          nextPermHours ? ` · إذن ${formatHoursToHrMinAr(nextPermHours)}` : ' · بدون إذن'
        }${nextIsCarDelay ? ' · تأخير سيارة' : ''}.`
      );
      window.setTimeout(() => setShiftChoiceNotice(null), 4500);
      return;
    }

    const calc = calculateShiftTimes(
      payload.checkInTime,
      payload.checkOutTime,
      expectedStart,
      state.settings.dailyWorkHours,
      expectedEnd,
      overtimeRule
    );
    const isOffDay = isWeeklyOffDate(payload.dateIso, state.settings);

    handleSaveDay({
      dateIso: payload.dateIso,
      status: existing?.status === 'extra_day' || isOffDay ? 'extra_day' : 'present',
      shift: shiftKey,
      isTatbeeq: undefined,
      saharType: existing?.saharType,
      checkInTime: payload.checkInTime,
      checkInTimestampMs: undefined,
      checkOutTime: payload.checkOutTime,
      lateMinutes: calc.lateMinutes > 0 ? calc.lateMinutes : undefined,
      isCarDelay: nextIsCarDelay || undefined,
      carDelayMinutes: nextCarDelayMinutes,
      permissionType: payload.permissionType !== undefined ? nextPermType : existing?.permissionType,
      permissionHours:
        payload.permissionHours !== undefined ? nextPermHours : existing?.permissionHours,
      workHours: state.settings.salaryMode === 'hourly' ? calc.workedHours : existing?.workHours,
      overtimeHours: calc.overtimeHours,
      dailyBonus: existing?.dailyBonus ?? 0,
      dailyDeduction: existing?.dailyDeduction ?? 0,
      note: existing?.note,
      hasAttachment: existing?.hasAttachment,
      attachmentName: existing?.attachmentName,
    });

    setShiftChoiceNotice(
      `تم تسجيل حضور وانصراف ${formatDayDateAr(payload.dateIso)} يدوياً (${formatTimeAr12h(
        payload.checkInTime
      )} – ${formatTimeAr12h(payload.checkOutTime)})${
        calc.overtimeHours > 0 ? ` · إضافي +${formatHoursToHrMinAr(calc.overtimeHours)}` : ''
      }${
        nextIsCarDelay
          ? ` · تأخير سيارة${nextCarDelayMinutes ? ` (${nextCarDelayMinutes} د)` : ''}`
          : ''
      }.`
    );
    window.setTimeout(() => setShiftChoiceNotice(null), 4500);
  };

  const handleAdjustRunningShiftStart = (checkInTime: string, checkInTimestampMs: number) => {
    const todayIso = getTodayIso();
    const existing = getDayEntryFromAllMonths(state.months, todayIso);
    const shiftKey = existing?.shift === 'night' ? 'night' : 'morning';
    const shiftPreset = getNormalizedShiftPresets(state.settings)[shiftKey];
    const diffLate =
      parseTimeToMinutes(checkInTime) - parseTimeToMinutes(shiftPreset.startTime || '08:00');
    const lateMinutes = diffLate > 0 && diffLate <= 240 ? diffLate : undefined;
    const isOffDayToday = isWeeklyOffDate(todayIso, state.settings);

    handleSaveDay({
      dateIso: todayIso,
      status: existing?.status === 'extra_day' || isOffDayToday ? 'extra_day' : 'present',
      shift: shiftKey,
      isTatbeeq: existing?.isTatbeeq,
      saharType: existing?.saharType,
      checkInTime,
      checkInTimestampMs,
      checkOutTime: undefined,
      lateMinutes,
      permissionType: existing?.permissionType,
      permissionHours: existing?.permissionHours,
      workHours: existing?.workHours,
      overtimeHours: existing?.overtimeHours ?? 0,
      dailyBonus: existing?.dailyBonus ?? 0,
      dailyDeduction: existing?.dailyDeduction ?? 0,
      note: existing?.note,
      hasAttachment: existing?.hasAttachment,
      attachmentName: existing?.attachmentName,
    });

    setShiftChoiceNotice(
      `تم تعديل العدّاد المباشر يدوياً (بداية الوردية ${formatTimeAr12h(
        checkInTime
      )}) والعدّاد مكمل شغال تلقائياً.`
    );
    window.setTimeout(() => setShiftChoiceNotice(null), 4500);
  };

  const handleUpdateForgotCheckoutAlert = (partial: Partial<WorkReminderSettings>) => {
    setState((prev) => {
      const currentRem = getNormalizedReminders(prev.settings.reminders);
      return {
        ...prev,
        settings: {
          ...prev.settings,
          reminders: {
            ...currentRem,
            ...partial,
          },
        },
      };
    });
    // Reset dismissed state so the user's new custom trigger takes effect immediately
    setDismissedForgottenDates({});
  };

  const handleUpdateRegularWorkEndTime = (nextHHMM: string) => {
    setState((prev) => {
      const currentRem = getNormalizedReminders(prev.settings.reminders);
      const currentPresets = getNormalizedShiftPresets(prev.settings);
      return {
        ...prev,
        settings: {
          ...prev.settings,
          overtimeCalcRule: 'after_end_time',
          regularWorkEndTime: nextHHMM,
          reminders: {
            ...currentRem,
            workEndTime: nextHHMM,
          },
          shiftPresets: {
            ...currentPresets,
            night: {
              ...currentPresets.night,
              endTime: nextHHMM,
            },
          },
        },
      };
    });
  };

  const handleLogTodayPermission = (type: PermissionType | 'none', hours: number) => {
    const todayIso = getTodayIso();
    const existing = getDayEntryFromAllMonths(state.months, todayIso);
    const isSet = type !== 'none' && hours > 0;
    handleSaveDay({
      dateIso: todayIso,
      status:
        existing?.status ?? (isWeeklyOffDate(todayIso, state.settings) ? 'extra_day' : 'present'),
      shift: existing?.shift ?? 'morning',
      isTatbeeq: existing?.isTatbeeq,
      leaveKind: existing?.leaveKind,
      checkInTime: existing?.checkInTime,
      checkInTimestampMs: existing?.checkInTimestampMs,
      checkOutTime: existing?.checkOutTime,
      lateMinutes: existing?.lateMinutes,
      permissionType: isSet ? type : undefined,
      permissionHours: isSet ? hours : undefined,
      workHours: existing?.workHours,
      overtimeHours: existing?.overtimeHours ?? 0,
      dailyBonus: existing?.dailyBonus ?? 0,
      dailyDeduction: existing?.dailyDeduction ?? 0,
      note: existing?.note,
      hasAttachment: existing?.hasAttachment,
      attachmentName: existing?.attachmentName,
    });
  };

  const handleFillMonthPresent = () => {
    const monthKey = state.activeMonthKey;
    const allDates = getPayrollPeriodDates(monthKey, state.settings.cycleStartDay ?? 1);
    const offDays = getWeeklyOffDays(state.settings);

    setState((prev) => {
      const nextMonths = { ...prev.months };
      for (const dIso of allDates) {
        const mk = dIso.slice(0, 7);
        const rec = nextMonths[mk] ?? createEmptyMonthRecord(mk);
        if (rec.days[dIso]) continue;
        const jsDay = getJsDayFromIso(dIso);
        nextMonths[mk] = {
          ...rec,
          days: {
            ...rec.days,
            [dIso]: {
              dateIso: dIso,
              status: offDays.includes(jsDay) ? 'weekly_off' : 'present',
              shift: 'morning',
              overtimeHours: 0,
              dailyBonus: 0,
              dailyDeduction: 0,
            },
          },
        };
      }
      return {
        ...prev,
        isDemoData: false,
        months: nextMonths,
      };
    });
  };

  const handleClearMonthDays = () => {
    const monthKey = state.activeMonthKey;
    const allDates = getPayrollPeriodDates(monthKey, state.settings.cycleStartDay ?? 1);
    setState((prev) => {
      const nextMonths = { ...prev.months };
      for (const dIso of allDates) {
        const mk = dIso.slice(0, 7);
        const rec = nextMonths[mk];
        if (!rec || !rec.days[dIso]) continue;
        const nextDays = { ...rec.days };
        delete nextDays[dIso];
        nextMonths[mk] = { ...rec, days: nextDays };
      }
      return {
        ...prev,
        isDemoData: false,
        months: nextMonths,
      };
    });
  };

  const handleSetMonthInsurance = (amount: number | undefined) => {
    const monthKey = state.activeMonthKey;
    setState((prev) => {
      const monthRec = prev.months[monthKey] ?? createEmptyMonthRecord(monthKey);
      return {
        ...prev,
        isDemoData: false,
        months: {
          ...prev.months,
          [monthKey]: {
            ...monthRec,
            manualInsurance: amount,
          },
        },
      };
    });
  };

  const handleSetActualReceived = (amount: number | undefined, note?: string) => {
    const monthKey = state.activeMonthKey;
    setState((prev) => {
      const monthRec = prev.months[monthKey] ?? createEmptyMonthRecord(monthKey);
      return {
        ...prev,
        isDemoData: false,
        months: {
          ...prev.months,
          [monthKey]: {
            ...monthRec,
            actualReceivedSalary: amount,
            actualReceivedNote: amount !== undefined ? note : undefined,
          },
        },
      };
    });
  };

  const handleAddTransaction = (tx: Omit<SalaryTransaction, 'id'>) => {
    const newTx: SalaryTransaction = {
      ...tx,
      id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    };
    setState((prev) => ({
      ...prev,
      isDemoData: false,
      transactions: [newTx, ...prev.transactions],
    }));
  };

  const handleDeleteTransaction = (id: string) => {
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((t) => t.id !== id),
    }));
  };

  const handleUpdateSettings = (patch: Partial<SalarySettings>) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        ...patch,
      },
    }));
  };

  const handleClearDemoData = () => {
    setState(createCleanInitialState());
    setActiveTab('settings');
  };

  const handleAddCommitment = (title: string, amount: number) => {
    const item: MonthlyCommitment = {
      id: `cmt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title,
      amount,
      paidMonths: {},
    };
    setState((prev) => ({
      ...prev,
      isDemoData: false,
      commitments: [...(prev.commitments ?? []), item],
    }));
  };

  const handleToggleCommitmentPaid = (id: string) => {
    const mk = state.activeMonthKey;
    setState((prev) => ({
      ...prev,
      commitments: (prev.commitments ?? []).map((c) => {
        if (c.id !== id) return c;
        const paidMonths = { ...(c.paidMonths ?? {}) };
        paidMonths[mk] = !paidMonths[mk];
        return { ...c, paidMonths };
      }),
    }));
  };

  const handleDeleteCommitment = (id: string) => {
    setState((prev) => ({
      ...prev,
      commitments: (prev.commitments ?? []).filter((c) => c.id !== id),
    }));
  };

  const handleAddInstallment = (item: Omit<InstallmentItem, 'id' | 'paidMonthKeys'>) => {
    const nextItem: InstallmentItem = {
      ...item,
      id: `inst_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      paidMonthKeys: {},
    };
    setState((prev) => ({
      ...prev,
      isDemoData: false,
      installments: [...(prev.installments ?? []), nextItem],
    }));
  };

  const handleToggleInstallmentMonthPaid = (id: string) => {
    const mk = state.activeMonthKey;
    setState((prev) => ({
      ...prev,
      installments: (prev.installments ?? []).map((item) => {
        if (item.id !== id) return item;
        const paidMonthKeys = { ...(item.paidMonthKeys ?? {}) };
        const wasPaid = Boolean(paidMonthKeys[mk]);
        if (wasPaid) {
          delete paidMonthKeys[mk];
          return {
            ...item,
            paidMonthKeys,
            paidMonthsCount: Math.max(0, item.paidMonthsCount - 1),
          };
        }
        paidMonthKeys[mk] = true;
        return {
          ...item,
          paidMonthKeys,
          paidMonthsCount: Math.min(item.totalMonths, item.paidMonthsCount + 1),
        };
      }),
    }));
  };

  const handleAdjustInstallmentCount = (id: string, delta: number) => {
    setState((prev) => ({
      ...prev,
      installments: (prev.installments ?? []).map((item) => {
        if (item.id !== id) return item;
        return {
          ...item,
          paidMonthsCount: Math.max(0, Math.min(item.totalMonths, item.paidMonthsCount + delta)),
        };
      }),
    }));
  };

  const handleDeleteInstallment = (id: string) => {
    setState((prev) => ({
      ...prev,
      installments: (prev.installments ?? []).filter((item) => item.id !== id),
    }));
  };

  const handleAddSavingsGoal = (goal: Omit<SavingsGoalItem, 'id' | 'createdAtIso'>) => {
    const nextGoal = createSavingsGoalRecord(goal);
    setState((prev) => ({
      ...prev,
      isDemoData: false,
      savingsGoals: [...(prev.savingsGoals ?? []), nextGoal],
    }));
  };

  const handleAdjustSavingsGoalSaved = (id: string, delta: number) => {
    setState((prev) => ({
      ...prev,
      savingsGoals: (prev.savingsGoals ?? []).map((g) => {
        if (g.id !== id) return g;
        return {
          ...g,
          savedAmount: Math.max(0, Math.round((g.savedAmount + delta) * 100) / 100),
        };
      }),
    }));
  };

  const handleDeleteSavingsGoal = (id: string) => {
    setState((prev) => ({
      ...prev,
      savingsGoals: (prev.savingsGoals ?? []).filter((g) => g.id !== id),
    }));
  };

  const handleRecordSalaryRaise = (
    record: Omit<SalaryRaiseRecord, 'id'>,
    applyToCurrentSalary: boolean
  ) => {
    const nextRec: SalaryRaiseRecord = {
      ...record,
      id: `raise_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    };
    setState((prev) => ({
      ...prev,
      isDemoData: false,
      settings: applyToCurrentSalary
        ? { ...prev.settings, baseAmount: record.newAmount }
        : prev.settings,
      salaryHistory: [nextRec, ...(prev.salaryHistory ?? [])],
    }));
  };

  const handleDeleteSalaryRaise = (id: string) => {
    setState((prev) => ({
      ...prev,
      salaryHistory: (prev.salaryHistory ?? []).filter((r) => r.id !== id),
    }));
  };

  const handleAddDailyExpense = (item: Omit<DailyExpenseItem, 'id'>) => {
    const nextItem: DailyExpenseItem = {
      ...item,
      id: `exp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    };
    setState((prev) => ({
      ...prev,
      isDemoData: false,
      dailyExpenses: [nextItem, ...(prev.dailyExpenses ?? [])],
    }));
  };

  const handleDeleteDailyExpense = (id: string) => {
    setState((prev) => ({
      ...prev,
      dailyExpenses: (prev.dailyExpenses ?? []).filter((e) => e.id !== id),
    }));
  };

  const handleAddCustomHoliday = (dateIso: string, name: string) => {
    const nextItem: CustomHolidayItem = {
      id: `hol_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      dateIso,
      name,
    };
    setState((prev) => ({
      ...prev,
      isDemoData: false,
      customHolidays: [...(prev.customHolidays ?? []), nextItem],
    }));
  };

  const handleDeleteCustomHoliday = (id: string) => {
    setState((prev) => ({
      ...prev,
      customHolidays: (prev.customHolidays ?? []).filter((h) => h.id !== id),
    }));
  };

  const handleTogglePrivacy = () => {
    setIsPrivate((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(PRIVACY_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleSetPin = (nextPin: string | null) => {
    setPinCode(nextPin);
    if (!nextPin) setIsLocked(false);
    try {
      if (nextPin) localStorage.setItem(PIN_STORAGE_KEY, nextPin);
      else localStorage.removeItem(PIN_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const handleImportState = (imported: WorkSalaryState) => {
    const activeMonthKey = imported.activeMonthKey || getCurrentMonthKey();
    setState({
      ...imported,
      settings: {
        ...imported.settings,
        salaryMode: 'monthly',
      },
      isDemoData: false,
      activeMonthKey,
      commitments: Array.isArray(imported.commitments) ? imported.commitments : [],
      installments: Array.isArray(imported.installments) ? imported.installments : [],
      savingsGoals: Array.isArray(imported.savingsGoals) ? imported.savingsGoals : [],
      salaryHistory: Array.isArray(imported.salaryHistory) ? imported.salaryHistory : [],
      dailyExpenses: Array.isArray(imported.dailyExpenses) ? imported.dailyExpenses : [],
      vaultDocs: Array.isArray(imported.vaultDocs) ? imported.vaultDocs : [],
      customHolidays: Array.isArray(imported.customHolidays) ? imported.customHolidays : [],
      shiftTasks: Array.isArray(imported.shiftTasks) ? imported.shiftTasks : [],
      months: imported.months[activeMonthKey]
        ? imported.months
        : { ...imported.months, [activeMonthKey]: createEmptyMonthRecord(activeMonthKey) },
    });
  };

  const handleCopyWhatsappPayslip = async () => {
    const text = buildWhatsappPayslip(state.settings, summary);
    const ok = await copyTextMobileSafe(text);
    if (ok) {
      setCopiedPayslip(true);
      window.setTimeout(() => setCopiedPayslip(false), 2200);
    }
  };

  const navItems: Array<{ id: TabKey; label: string; icon: React.ReactNode }> = [
    { id: 'dashboard', label: 'الملخص', icon: <Wallet className="w-5 h-5" /> },
    { id: 'calendar', label: 'سجل الأيام', icon: <CalendarDays className="w-5 h-5" /> },
    { id: 'transactions', label: 'السُلف والميزانية', icon: <ReceiptText className="w-5 h-5" /> },
    { id: 'settings', label: 'إعدادات المرتب', icon: <SlidersHorizontal className="w-5 h-5" /> },
  ];

  const editingEntry = editingDateIso
    ? getDayEntryFromAllMonths(state.months, editingDateIso)
    : undefined;

  if (isLocked && pinCode) {
    return (
      <PinLockScreen
        expectedPin={pinCode}
        onUnlock={() => setIsLocked(false)}
        onResetPin={(nextPin) => {
          handleSetPin(nextPin);
          setIsLocked(false);
        }}
      />
    );
  }

  return (
    <PrivacyProvider isPrivate={isPrivate} togglePrivacy={handleTogglePrivacy}>
      <div className="min-h-[100dvh] bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 flex flex-col">
        {/* 3-Zone Top Bar Contract (Single Row, Clean Wordmark — 4 Nav Links — Privacy & Primary Action) */}
        <header className="print:hidden sticky top-0 z-30 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 pt-safe">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-6">
            {/* Zone 1: Brand logo & wordmark */}
            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className="flex items-center gap-2.5 text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
            >
              <img
                src={hodoryLogo}
                alt="حضوري"
                referrerPolicy="no-referrer"
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl object-cover shadow-xs shrink-0"
              />
              <span>حضوري</span>
            </button>

            {/* Zone 2: 4 clean single-line text navigation links (Desktop) */}
            <nav
              aria-label="التنقل الرئيسي"
              className="hidden md:flex items-center gap-7 text-sm font-semibold"
            >
              {navItems.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`py-2 whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                      active
                        ? 'border-emerald-700 dark:border-emerald-400 text-emerald-700 dark:text-emerald-300'
                        : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>

            {/* Zone 3: Global Search + Privacy Eye Toggle + Primary Action */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                title="بحث شامل في كل الشهور"
                aria-label="بحث شامل"
                className="w-10 h-10 rounded-xl border bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors shrink-0"
              >
                <Search className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={handleTogglePrivacy}
                title={isPrivate ? 'إظهار الأرقام' : 'إخفاء الأرقام (وضع الخصوصية)'}
                aria-label={isPrivate ? 'إظهار الأرقام' : 'إخفاء الأرقام'}
                className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-colors shrink-0 ${
                  isPrivate
                    ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300'
                    : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {isPrivate ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={handleCopyWhatsappPayslip}
                className="min-h-[40px] px-3 sm:px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                {copiedPayslip ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Share2 className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline">
                  {copiedPayslip ? 'اتنسخ الكشف!' : 'نسخ كشف المرتب'}
                </span>
                <span className="sm:hidden">{copiedPayslip ? 'اتنسخ!' : 'نسخ'}</span>
              </button>
            </div>
          </div>
        </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-7 pb-24 md:pb-10 space-y-5">
        {/* Brief Confirmation Toast after choosing Continue Working or Stop Here */}
        {shiftChoiceNotice && (
          <div
            role="status"
            className="rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm font-bold text-indigo-900 dark:text-indigo-200"
          >
            <span>{shiftChoiceNotice}</span>
            <button
              type="button"
              onClick={() => setShiftChoiceNotice(null)}
              aria-label="إغلاق الرسالة"
              className="w-7 h-7 rounded-lg hover:bg-indigo-100 dark:hover:bg-indigo-900/60 flex items-center justify-center shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Smart Forgotten Check-Out Banner with Inline Manual Time Editor */}
        {forgottenShift && (() => {
          const shiftKey = forgottenShift.entry.shift === 'night' ? 'night' : 'morning';
          const shiftPreset = getNormalizedShiftPresets(state.settings)[shiftKey];
          const overtimeRule = state.settings.overtimeCalcRule ?? 'after_end_time';
          const regularEndHHMM = getRegularWorkEndTime(state.settings);
          const expectedStart =
            overtimeRule === 'after_end_time'
              ? getImpliedRegularStartTime(regularEndHHMM, state.settings.dailyWorkHours)
              : shiftPreset.startTime;
          const expectedEnd =
            overtimeRule === 'after_end_time' ? regularEndHHMM : shiftPreset.endTime;
          const opt830 = getPostEndTimeQuickOptions(regularEndHHMM).find(
            (o) => o.extraMinutes === 150
          );
          const preview = calculateShiftTimes(
            forgotManualIn,
            forgotManualOut,
            expectedStart,
            state.settings.dailyWorkHours,
            expectedEnd,
            overtimeRule
          );
          const elapsedHrs = Math.floor(forgottenShift.elapsedMinutes / 60);
          const elapsedMins = forgottenShift.elapsedMinutes % 60;
          const nowHHMM = getCurrentHHMM();
          const oneHourAgoHHMM = minutesToHHMM(parseTimeToMinutes(nowHHMM) - 60);

          return (
            <div
              role="alert"
              className="rounded-2xl bg-amber-50 dark:bg-amber-950/45 border-2 border-amber-400 dark:border-amber-600 p-4 sm:p-5 space-y-3.5 shadow-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <AlertTriangle className="w-5 h-5 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5" />
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-sm sm:text-base font-bold text-amber-950 dark:text-amber-100">
                      {forgottenShift.isFromPreviousDay
                        ? `نسيت تقفل وردية ${formatDayDateAr(forgottenShift.dateIso)}؟`
                        : 'تنبيه ذكي: هل نسيت تقفل الوردية النهاردة؟'}
                    </div>
                    <p className="text-xs sm:text-sm text-amber-900/90 dark:text-amber-200/90 leading-relaxed">
                      الوردية لسه مفتوحة من الساعة{' '}
                      <strong className="font-mono">
                        {formatTimeAr12h(forgottenShift.entry.checkInTime || '08:00')}
                      </strong>{' '}
                      (عدّى عليها{' '}
                      <strong className="font-mono">
                        {elapsedHrs} س{elapsedMins > 0 ? ` و${elapsedMins} د` : ''}
                      </strong>
                      ). اختار وقت خروجك الفعلي يدوياً تحت عشان الإضافي يتحسب مظبوط:
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    stopReminderAudio();
                    if (activeAlert?.kind === 'forgot_checkout') setActiveAlert(null);
                    setDismissedForgottenDates((prev) => ({
                      ...prev,
                      [forgottenShift.dateIso]: true,
                    }));
                  }}
                  aria-label="تجاهل التنبيه"
                  className="w-8 h-8 rounded-lg hover:bg-amber-200/60 dark:hover:bg-amber-900/60 flex items-center justify-center text-amber-800 dark:text-amber-200 shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Manual Check-In & Check-Out Time Pickers */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white/85 dark:bg-slate-900/80 rounded-xl border border-amber-200 dark:border-amber-800/80 p-3">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    وقت الدخول الفعلي
                  </label>
                  <ManualTimeInput
                    value={forgotManualIn}
                    stepMinutes={1}
                    ariaLabel="وقت الدخول الفعلي للوردية المفتوحة"
                    onChangeValue={setForgotManualIn}
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    وقت الخروج الفعلي (عدّله يدوياً بالدقيقة)
                  </label>
                  <ManualTimeInput
                    value={forgotManualOut}
                    stepMinutes={1}
                    ariaLabel="وقت الخروج الفعلي للوردية المفتوحة"
                    onChangeValue={setForgotManualOut}
                  />
                </div>
              </div>

              {/* Quick Exit Time Presets + Live Hours/Overtime Preview */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-amber-900/80 dark:text-amber-200/80 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    اختيار سريع:
                  </span>
                  <button
                    type="button"
                    onClick={() => setForgotManualOut(forgottenShift.suggestedEndTime)}
                    className="min-h-[32px] px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-[11px] font-bold text-amber-900 dark:text-amber-200 hover:bg-amber-100/70"
                  >
                    نهاية الطبيعي ({formatTimeAr12h(forgottenShift.suggestedEndTime)})
                  </button>
                  {opt830 && (
                    <button
                      type="button"
                      onClick={() => setForgotManualOut(opt830.hhmm)}
                      className="min-h-[32px] px-2.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-300 dark:border-indigo-700 text-[11px] font-bold text-indigo-900 dark:text-indigo-200 hover:bg-indigo-100/70"
                    >
                      إضافي {formatTimeAr12h(opt830.hhmm)} (+2 س 30 د)
                    </button>
                  )}
                  {!forgottenShift.isFromPreviousDay && (
                    <>
                      <button
                        type="button"
                        onClick={() => setForgotManualOut(oneHourAgoHHMM)}
                        className="min-h-[32px] px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-[11px] font-bold text-amber-900 dark:text-amber-200 hover:bg-amber-100/70"
                      >
                        قبل ساعة ({formatTimeAr12h(oneHourAgoHHMM)})
                      </button>
                      <button
                        type="button"
                        onClick={() => setForgotManualOut(nowHHMM)}
                        className="min-h-[32px] px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-[11px] font-bold text-amber-900 dark:text-amber-200 hover:bg-amber-100/70"
                      >
                        دلوقتي ({formatTimeAr12h(nowHHMM)})
                      </button>
                    </>
                  )}
                </div>

                <div className="font-bold text-slate-800 dark:text-slate-100 tabular-nums">
                  إجمالي الشغل:{' '}
                  <span className="font-mono">{formatHoursToHrMinAr(preview.workedHours)}</span>
                  {' · '}
                  <span className="text-indigo-700 dark:text-indigo-300">
                    {preview.overtimeHours > 0
                      ? `إضافي: +${formatHoursToHrMinAr(preview.overtimeHours)}`
                      : 'بدون إضافي'}
                  </span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    stopReminderAudio();
                    if (activeAlert?.kind === 'forgot_checkout') setActiveAlert(null);
                    handleSaveShiftTimesForDate(
                      forgottenShift.dateIso,
                      forgotManualIn,
                      forgotManualOut
                    );
                    setForgottenShift(null);
                    setShiftChoiceNotice(
                      `تم تعديل وقت خروج ${
                        forgottenShift.isFromPreviousDay
                          ? formatDayDateAr(forgottenShift.dateIso)
                          : 'اليوم'
                      } إلى ${formatTimeAr12h(forgotManualOut)} وإغلاق الوردية بنجاح.`
                    );
                    window.setTimeout(() => setShiftChoiceNotice(null), 5000);
                  }}
                  className="flex-1 min-w-[200px] min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Check className="w-4 h-4 shrink-0" />
                  <span>حفظ وقت الخروج وإغلاق الوردية</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopReminderAudio();
                    if (activeAlert?.kind === 'forgot_checkout') setActiveAlert(null);
                    setDismissedForgottenDates((prev) => ({
                      ...prev,
                      [forgottenShift.dateIso]: true,
                    }));
                    setShiftChoiceNotice(
                      'تمام! خلّينا العدّاد شغال زي ما هو لحد ما تقفل الوردية بنفسك.'
                    );
                    window.setTimeout(() => setShiftChoiceNotice(null), 4000);
                  }}
                  className="min-h-[44px] px-4 rounded-xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 hover:bg-amber-100/70 dark:hover:bg-amber-900/40 text-amber-950 dark:text-amber-100 text-xs font-bold whitespace-nowrap transition-colors"
                >
                  لسه شغال فعلاً (خلّي العدّاد شغال)
                </button>
              </div>
            </div>
          );
        })()}

        {/* Live Reminder Alert Banner */}
        {activeAlert && activeAlert.kind !== 'forgot_checkout' && (
          <div
            role="alert"
            className={`rounded-2xl text-white p-4 sm:p-5 space-y-3 shadow-md ${
              activeAlert.kind === 'end' ? 'bg-indigo-700' : 'bg-emerald-700'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <BellRing className="w-5 h-5 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-sm sm:text-base font-bold">{activeAlert.title}</div>
                  <p className="text-xs sm:text-sm text-white/90 mt-0.5">{activeAlert.body}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopReminderAudio();
                  setActiveAlert(null);
                }}
                aria-label="إيقاف الرنة وإغلاق التنبيه"
                className="w-9 h-9 rounded-xl bg-black/20 hover:bg-black/35 flex items-center justify-center text-white shrink-0 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {activeAlert.kind === 'end' ? (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    stopReminderAudio();
                    handleContinueWorkingOvertime();
                    setActiveAlert(null);
                  }}
                  className="flex-1 min-w-[165px] min-h-[44px] px-4 rounded-xl bg-white text-indigo-800 text-xs sm:text-sm font-bold whitespace-nowrap hover:bg-indigo-50 transition-colors"
                >
                  أكمّل شغل (احسب إضافي)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopReminderAudio();
                    handlePunchTodayOut();
                    setActiveAlert(null);
                    setShiftChoiceNotice(
                      'تم إيقاف العمل وإنهاء الوردية وتسجيل وقت خروجك الآن بنجاح.'
                    );
                    window.setTimeout(() => setShiftChoiceNotice(null), 4500);
                  }}
                  className="flex-1 min-w-[165px] min-h-[44px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold whitespace-nowrap transition-colors"
                >
                  أوقف على كدا (إنهاء الوردية)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const snoozedAlert = activeAlert;
                    const rem = getNormalizedReminders(state.settings.reminders);
                    stopReminderAudio();
                    setActiveAlert(null);
                    window.setTimeout(() => {
                      triggerAlert(
                        {
                          ...snoozedAlert,
                          id: `snooze_${Date.now()}`,
                          title: `تذكير بعد الغفوة — ${snoozedAlert.title}`,
                        },
                        rem.soundEnabled,
                        Boolean(rem.customToneName)
                      );
                    }, 5 * 60 * 1000);
                  }}
                  className="min-h-[44px] px-3.5 rounded-xl bg-black/20 hover:bg-black/35 text-white text-xs font-bold whitespace-nowrap transition-colors"
                >
                  غفوة 5 د
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    stopReminderAudio();
                    handlePunchTodayIn();
                    setActiveAlert(null);
                  }}
                  className="min-h-[40px] px-3.5 rounded-xl bg-white text-emerald-800 text-xs font-bold whitespace-nowrap hover:bg-emerald-50 transition-colors"
                >
                  ابدأ الوردية الآن
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const snoozedAlert = activeAlert;
                    const rem = getNormalizedReminders(state.settings.reminders);
                    stopReminderAudio();
                    setActiveAlert(null);
                    window.setTimeout(() => {
                      triggerAlert(
                        {
                          ...snoozedAlert,
                          id: `snooze_${Date.now()}`,
                          title: `تذكير بعد الغفوة — ${snoozedAlert.title}`,
                        },
                        rem.soundEnabled,
                        Boolean(rem.customToneName)
                      );
                    }, 5 * 60 * 1000);
                  }}
                  className="min-h-[40px] px-3 rounded-xl bg-emerald-800/80 hover:bg-emerald-900 text-white text-xs font-bold whitespace-nowrap transition-colors"
                >
                  غفوة 5 د
                </button>
              </div>
            )}
          </div>
        )}

        {activeTab === 'dashboard' && (
          <DashboardView
            settings={state.settings}
            activeMonth={activeMonth}
            allMonths={state.months}
            transactions={state.transactions}
            dailyExpenses={state.dailyExpenses ?? []}
            customHolidays={state.customHolidays ?? []}
            commitments={state.commitments ?? []}
            installments={state.installments ?? []}
            savingsGoals={state.savingsGoals ?? []}
            summary={summary}
            isDemoData={state.isDemoData}
            onChangeMonth={handleChangeMonth}
            onQuickLogToday={handleQuickLogToday}
            onPunchTodayIn={handlePunchTodayIn}
            onPunchTodayOut={handlePunchTodayOut}
            onSaveTodayShiftTimes={handleSaveTodayShiftTimes}
            onSaveManualAttendance={handleSaveManualAttendance}
            onAdjustRunningShiftStart={handleAdjustRunningShiftStart}
            onUpdateForgotCheckoutAlert={handleUpdateForgotCheckoutAlert}
            onUpdateRegularWorkEndTime={handleUpdateRegularWorkEndTime}
            onLogTodayPermission={handleLogTodayPermission}
            onOpenDayEditor={(dateIso) => setEditingDateIso(dateIso)}
            onSetMonthInsurance={handleSetMonthInsurance}
            onSetActualReceived={handleSetActualReceived}
            onNavigateTab={setActiveTab}
            onCopyWhatsappPayslip={handleCopyWhatsappPayslip}
            onClearDemoData={handleClearDemoData}
          />
        )}

        {activeTab === 'calendar' && (
          <CalendarLogView
            settings={state.settings}
            activeMonthKey={state.activeMonthKey}
            allMonths={state.months}
            customHolidays={state.customHolidays ?? []}
            summary={summary}
            onChangeMonth={handleChangeMonth}
            onOpenDayEditor={(dateIso) => setEditingDateIso(dateIso)}
            onFillMonthPresent={handleFillMonthPresent}
            onClearMonthDays={handleClearMonthDays}
          />
        )}

        {activeTab === 'transactions' && (
          <TransactionsView
            settings={state.settings}
            activeMonthKey={state.activeMonthKey}
            transactions={state.transactions}
            dailyExpenses={state.dailyExpenses ?? []}
            commitments={state.commitments ?? []}
            installments={state.installments ?? []}
            savingsGoals={state.savingsGoals ?? []}
            summary={summary}
            onAddTransaction={handleAddTransaction}
            onDeleteTransaction={handleDeleteTransaction}
            onAddDailyExpense={handleAddDailyExpense}
            onDeleteDailyExpense={handleDeleteDailyExpense}
            onAddCommitment={handleAddCommitment}
            onToggleCommitmentPaid={handleToggleCommitmentPaid}
            onDeleteCommitment={handleDeleteCommitment}
            onAddInstallment={handleAddInstallment}
            onToggleInstallmentMonthPaid={handleToggleInstallmentMonthPaid}
            onAdjustInstallmentCount={handleAdjustInstallmentCount}
            onDeleteInstallment={handleDeleteInstallment}
            onAddSavingsGoal={handleAddSavingsGoal}
            onAdjustSavingsGoalSaved={handleAdjustSavingsGoalSaved}
            onDeleteSavingsGoal={handleDeleteSavingsGoal}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            settings={state.settings}
            fullState={state}
            salaryHistory={state.salaryHistory ?? []}
            customHolidays={state.customHolidays ?? []}
            appearance={appearance}
            pinCode={pinCode}
            onUpdateSettings={handleUpdateSettings}
            onChangeAppearance={handleChangeAppearance}
            onRecordSalaryRaise={handleRecordSalaryRaise}
            onDeleteSalaryRaise={handleDeleteSalaryRaise}
            onAddCustomHoliday={handleAddCustomHoliday}
            onDeleteCustomHoliday={handleDeleteCustomHoliday}
            onSetPin={handleSetPin}
            onLockNow={() => setIsLocked(true)}
            onTestReminder={handleTestReminder}
            onImportState={handleImportState}
            onResetAllData={() => setState(createCleanInitialState())}
          />
        )}
      </main>

      {/* Quiet Footer with Theme Toggle & Lock Button */}
      <footer className="print:hidden max-w-6xl w-full mx-auto px-4 sm:px-6 pb-24 md:pb-8 pt-2">
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span>حضوري · حفظ تلقائي على الجهاز بدون إنترنت</span>
          <div className="flex flex-wrap items-center gap-2.5">
            {pinCode && (
              <button
                type="button"
                onClick={() => setIsLocked(true)}
                className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-900 font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>قفل التطبيق</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsDark((d) => !d)}
              className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-900 font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{isDark ? 'الوضع الفاتح' : 'الوضع الداكن'}</span>
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile Fixed Bottom Navigation Bar (4 Touch Tabs, >=44px Hitboxes) */}
      <nav
        aria-label="شريط التنقل السفلي"
        className="print:hidden md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe"
      >
        <div className="grid grid-cols-4 h-16">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center gap-1 min-h-[44px] transition-colors ${
                  active
                    ? 'text-emerald-700 dark:text-emerald-400 font-bold'
                    : 'text-slate-500 dark:text-slate-400 font-medium'
                }`}
              >
                {item.icon}
                <span className="text-[10px] leading-none whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

        {/* Day Editor Modal / Bottom Sheet */}
        <DayEntryModal
          dateIso={editingDateIso}
          existingEntry={editingEntry}
          settings={state.settings}
          customHolidays={state.customHolidays ?? []}
          onSave={handleSaveDay}
          onDelete={handleDeleteDay}
          onClose={() => setEditingDateIso(null)}
        />

        {/* Global Search Modal across All Months */}
        <GlobalSearchModal
          open={searchOpen}
          state={state}
          onSelectDay={(dateIso) => {
            handleChangeMonth(dateIso.slice(0, 7));
            setActiveTab('calendar');
            setEditingDateIso(dateIso);
          }}
          onSelectTransactionMonth={(monthKey) => {
            handleChangeMonth(monthKey);
            setActiveTab('transactions');
          }}
          onClose={() => setSearchOpen(false)}
        />

        {/* Offline Status Toast Indicator */}
        <OfflineIndicator />
      </div>
    </PrivacyProvider>
  );
};
