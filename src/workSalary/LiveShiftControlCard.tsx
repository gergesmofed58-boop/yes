import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  Edit3,
  LogIn,
  LogOut,
  Moon,
  Play,
  Square,
  Sun,
  X,
  Zap,
} from 'lucide-react';
import {
  DEFAULT_REGULAR_WORK_END_TIME,
  DayLogEntry,
  ForgotCheckoutMode,
  SalarySettings,
  WorkReminderSettings,
  getCurrentHHMM,
  getImpliedRegularStartTime,
  getNormalizedShiftPresets,
  getPostEndTimeQuickOptions,
  getRegularWorkEndTime,
} from './types';
import { calculateShiftTimes, formatCleanNum, formatHoursToHrMinAr } from './calculations';
import {
  formatTimeAr12h,
  getForgotCheckoutExtraMinutes,
  getForgotCheckoutTriggerTimestampMs,
  getNormalizedReminders,
  getShiftOvertimeStartTimestampMs,
  parseTimeToMinutes,
  resolveShiftStartTimestampMs,
} from './reminderUtils';
import { useMaskedMoney } from './PrivacyContext';
import { ManualTimeInput } from './ManualTimeInput';
import { ManualDurationInput } from './ManualDurationInput';

interface LiveShiftControlCardProps {
  settings: SalarySettings;
  todayEntry: DayLogEntry | undefined;
  effectiveOvertimeHourRate: number;
  overtimeAlertEnabled: boolean;
  onStartShift: (shift: 'morning' | 'night') => void;
  onEndShift: () => void;
  onSaveManualShiftTimes?: (checkInTime: string, checkOutTime: string) => void;
  onAdjustRunningShiftStart?: (checkInTime: string, checkInTimestampMs: number) => void;
  onUpdateForgotCheckoutAlert?: (partial: Partial<WorkReminderSettings>) => void;
  onUpdateRegularWorkEndTime?: (nextHHMM: string) => void;
}

function getDefaultShiftByCurrentHour(): 'morning' | 'night' {
  const h = new Date().getHours();
  return h >= 18 || h < 4 ? 'night' : 'morning';
}

function formatDurationHMS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatHoursMinutesAr(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  if (h === 0) return `${m} د`;
  if (m === 0) return `${h} س`;
  return `${h} س ${m} د`;
}

function dateMsToHHMM(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export const LiveShiftControlCard: React.FC<LiveShiftControlCardProps> = ({
  settings,
  todayEntry,
  effectiveOvertimeHourRate,
  overtimeAlertEnabled,
  onStartShift,
  onEndShift,
  onSaveManualShiftTimes,
  onAdjustRunningShiftStart,
  onUpdateForgotCheckoutAlert,
  onUpdateRegularWorkEndTime,
}) => {
  const m = useMaskedMoney();
  const [selectedShift, setSelectedShift] = useState<'morning' | 'night'>(() =>
    todayEntry?.shift === 'night'
      ? 'night'
      : todayEntry?.shift === 'morning'
      ? 'morning'
      : getDefaultShiftByCurrentHour()
  );
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [showManualEdit, setShowManualEdit] = useState(false);
  const [showSmartAlertConfig, setShowSmartAlertConfig] = useState(false);
  const [showRegularEndConfig, setShowRegularEndConfig] = useState(false);
  const [manualEditTab, setManualEditTab] = useState<'live_counter' | 'close_shift'>('live_counter');
  const [manualInDraft, setManualInDraft] = useState('22:00');
  const [manualOutDraft, setManualOutDraft] = useState('06:00');
  const [liveElapsedHoursDraft, setLiveElapsedHoursDraft] = useState(0);
  const [liveStartDraft, setLiveStartDraft] = useState('22:00');

  const isShiftRunning = Boolean(todayEntry?.checkInTime && !todayEntry?.checkOutTime);
  const isShiftCompleted = Boolean(todayEntry?.checkInTime && todayEntry?.checkOutTime);

  useEffect(() => {
    if (todayEntry?.shift === 'night' || todayEntry?.shift === 'morning') {
      setSelectedShift(todayEntry.shift);
    }
  }, [todayEntry?.shift]);

  // Real wall-clock 1-second timer + instant mobile wake-up sync (screen lock / background safe)
  useEffect(() => {
    if (!isShiftRunning) return;
    const syncNow = () => setNowTick(Date.now());
    syncNow();
    const id = window.setInterval(syncNow, 1000);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') syncNow();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', syncNow);
    window.addEventListener('pageshow', syncNow);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', syncNow);
      window.removeEventListener('pageshow', syncNow);
    };
  }, [isShiftRunning]);

  const rem = getNormalizedReminders(settings.reminders);
  const presets = getNormalizedShiftPresets(settings);
  const activeShiftKey = todayEntry?.shift === 'night' ? 'night' : 'morning';
  const activeShiftPreset = presets[activeShiftKey];
  const dailyWorkHours = Math.max(1, settings.dailyWorkHours || 8);
  const overtimeRule = settings.overtimeCalcRule ?? 'after_end_time';
  const regularEndHHMM = getRegularWorkEndTime(settings);
  const impliedRegularStartHHMM = getImpliedRegularStartTime(regularEndHHMM, dailyWorkHours);
  const expectedStartForCalc =
    overtimeRule === 'after_end_time' ? impliedRegularStartHHMM : activeShiftPreset.startTime;
  const expectedEndForCalc =
    overtimeRule === 'after_end_time' ? regularEndHHMM : activeShiftPreset.endTime;
  const postEndQuickOptions = getPostEndTimeQuickOptions(regularEndHHMM);
  const regularTargetSeconds = Math.round(dailyWorkHours * 3600);
  const forgotEnabled = rem.remindForgotCheckoutEnabled !== false;
  const forgotMode: ForgotCheckoutMode =
    rem.forgotCheckoutMode === 'fixed_time' ? 'fixed_time' : 'after_shift';
  const forgotExtraMins = getForgotCheckoutExtraMinutes(rem);
  const forgotExtraHoursVal = Math.round((forgotExtraMins / 60) * 10000) / 10000;
  const forgotFixedTimeVal = rem.forgotCheckoutFixedTime || '22:00';

  // Compute real wall-clock elapsed seconds & overtime boundary from persisted epoch timestamp
  let elapsedSeconds = 0;
  let overtimeStartHHMM = regularEndHHMM;
  let otStartMs = 0;
  let regularSpanSeconds = regularTargetSeconds;
  let forgotTriggerMs = 0;
  let forgotTriggerHHMM = '';
  if (isShiftRunning && todayEntry?.checkInTime) {
    const realStartMs = resolveShiftStartTimestampMs(todayEntry, nowTick);
    elapsedSeconds = Math.max(0, Math.floor((nowTick - realStartMs) / 1000));
    otStartMs = getShiftOvertimeStartTimestampMs(todayEntry, settings, nowTick);
    overtimeStartHHMM = dateMsToHHMM(otStartMs);
    regularSpanSeconds = Math.max(60, Math.floor((otStartMs - realStartMs) / 1000));
    forgotTriggerMs = getForgotCheckoutTriggerTimestampMs(todayEntry, settings, nowTick);
    forgotTriggerHHMM = dateMsToHHMM(forgotTriggerMs);
  }

  const inOvertimeNow = isShiftRunning && otStartMs > 0 && nowTick >= otStartMs;
  const isRunningTooLong =
    isShiftRunning && forgotEnabled && forgotTriggerMs > 0 && nowTick >= forgotTriggerMs;
  const remainingSeconds =
    otStartMs > 0 ? Math.max(0, Math.floor((otStartMs - nowTick) / 1000)) : 0;
  const overtimeSeconds =
    otStartMs > 0 ? Math.max(0, Math.floor((nowTick - otStartMs) / 1000)) : 0;
  const progressPct = inOvertimeNow
    ? 100
    : Math.min(100, Math.max(0, Math.round((elapsedSeconds / Math.max(60, regularSpanSeconds)) * 100)));
  const liveOvertimeHours = Math.round((overtimeSeconds / 3600) * 10000) / 10000;
  const liveOvertimePay = Math.round(liveOvertimeHours * effectiveOvertimeHourRate * 100) / 100;

  const openManualEditor = (preferredTab?: 'live_counter' | 'close_shift') => {
    const inVal = todayEntry?.checkInTime || expectedStartForCalc || '22:00';
    const suggestedOut =
      todayEntry?.checkOutTime ||
      (isRunningTooLong
        ? overtimeStartHHMM || expectedEndForCalc || '06:00'
        : getCurrentHHMM());
    setManualInDraft(inVal);
    setManualOutDraft(suggestedOut);
    setLiveStartDraft(inVal);
    const currentElapsedMins = Math.max(0, Math.round(elapsedSeconds / 60));
    setLiveElapsedHoursDraft(Math.round((currentElapsedMins / 60) * 10000) / 10000);
    setManualEditTab(
      preferredTab ?? (isShiftRunning && onAdjustRunningShiftStart && !isRunningTooLong ? 'live_counter' : 'close_shift')
    );
    setShowManualEdit(true);
  };

  const handleChangeLiveElapsedHours = (nextHours: number) => {
    const clampedHours = Math.max(0, Math.min(24, nextHours));
    setLiveElapsedHoursDraft(clampedHours);
    const startMs = Date.now() - Math.round(clampedHours * 3600 * 1000);
    setLiveStartDraft(dateMsToHHMM(startMs));
  };

  const handleChangeLiveOvertimeHours = (nextOtHours: number) => {
    const clampedOt = Math.max(0, Math.min(16, nextOtHours));
    const totalHours = Math.min(24, dailyWorkHours + clampedOt);
    handleChangeLiveElapsedHours(totalHours);
  };

  const handleChangeLiveStartTime = (nextHHMM: string) => {
    setLiveStartDraft(nextHHMM);
    const now = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();
    const startMins = parseTimeToMinutes(nextHHMM);
    let diffMins = nowMins - startMins;
    if (diffMins < 0) diffMins += 24 * 60;
    const hrs = Math.round((diffMins / 60) * 10000) / 10000;
    setLiveElapsedHoursDraft(Math.min(24, Math.max(0, hrs)));
  };

  const handleSaveLiveCounter = () => {
    if (!onAdjustRunningShiftStart) return;
    const newStartMs = Date.now() - Math.round(liveElapsedHoursDraft * 3600 * 1000);
    const newCheckInHHMM = dateMsToHHMM(newStartMs);
    onAdjustRunningShiftStart(newCheckInHHMM, newStartMs);
    setNowTick(Date.now());
    setShowManualEdit(false);
  };

  const manualPreviewCalc = showManualEdit
    ? calculateShiftTimes(
        manualInDraft,
        manualOutDraft,
        expectedStartForCalc,
        dailyWorkHours,
        expectedEndForCalc,
        overtimeRule
      )
    : null;

  const handleSaveManual = () => {
    if (!onSaveManualShiftTimes || !manualInDraft || !manualOutDraft) return;
    onSaveManualShiftTimes(manualInDraft, manualOutDraft);
    setShowManualEdit(false);
  };

  const renderManualEditPanel = () => {
    if (!showManualEdit || (!onSaveManualShiftTimes && !onAdjustRunningShiftStart)) return null;
    const officialEnd = overtimeStartHHMM || activeShiftPreset.endTime || '16:00';
    const canEditLive = isShiftRunning && Boolean(onAdjustRunningShiftStart);
    const draftLiveOtHours = Math.max(0, liveElapsedHoursDraft - dailyWorkHours);

    return (
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700/80 p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            <Edit3 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>
              {canEditLive && manualEditTab === 'live_counter'
                ? 'تعديل العدّاد المباشر يدوياً بالدقيقة (والوردية تفضل شغالة)'
                : 'تعديل وقت الدخول والخروج يدوياً بالدقيقة'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowManualEdit(false)}
            aria-label="إغلاق التعديل اليدوي"
            className="w-7 h-7 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher while Shift is Running */}
        {canEditLive && onSaveManualShiftTimes && (
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-950">
            <button
              type="button"
              onClick={() => setManualEditTab('live_counter')}
              className={`min-h-[36px] px-2.5 rounded-lg text-xs font-bold transition-colors ${
                manualEditTab === 'live_counter'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              تعديل العدّاد (يفضل شغال)
            </button>
            <button
              type="button"
              onClick={() => setManualEditTab('close_shift')}
              className={`min-h-[36px] px-2.5 rounded-lg text-xs font-bold transition-colors ${
                manualEditTab === 'close_shift'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              تقفيل الوردية بوقت خروج
            </button>
          </div>
        )}

        {canEditLive && manualEditTab === 'live_counter' ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  عدّاد ساعات العمل حتى الآن (س : د)
                </label>
                <ManualDurationInput
                  hoursValue={liveElapsedHoursDraft}
                  stepMinutes={1}
                  minMinutes={0}
                  maxMinutes={24 * 60}
                  ariaLabel="عدّاد ساعات العمل"
                  onChangeHours={handleChangeLiveElapsedHours}
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                  عدّاد الإضافي المباشر (س : د)
                </label>
                <ManualDurationInput
                  hoursValue={draftLiveOtHours}
                  stepMinutes={1}
                  minMinutes={0}
                  maxMinutes={16 * 60}
                  ariaLabel="عدّاد الإضافي المباشر"
                  onChangeHours={handleChangeLiveOvertimeHours}
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  وقت بداية الوردية (تلقائي)
                </label>
                <ManualTimeInput
                  value={liveStartDraft}
                  stepMinutes={1}
                  ariaLabel="وقت بداية الوردية"
                  onChangeValue={handleChangeLiveStartTime}
                />
              </div>
            </div>

            <div className="rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2 tabular-nums">
              <span className="text-slate-700 dark:text-slate-200">
                العدّاد هيكمّل شغل حقيقي من:{' '}
                <strong className="font-mono text-emerald-800 dark:text-emerald-300">
                  {formatHoursToHrMinAr(liveElapsedHoursDraft)}
                </strong>
              </span>
              <span className="font-bold text-indigo-700 dark:text-indigo-300">
                {draftLiveOtHours > 0
                  ? `إضافي حالي: +${formatHoursToHrMinAr(draftLiveOtHours)}`
                  : 'داخل الساعات الأساسية'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSaveLiveCounter}
                className="flex-1 min-h-[42px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Check className="w-4 h-4" />
                <span>تطبيق التعديل واستمرار العدّاد</span>
              </button>
              <button
                type="button"
                onClick={() => setShowManualEdit(false)}
                className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                إلغاء
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  وقت الدخول الفعلي (بالدقيقة)
                </label>
                <ManualTimeInput
                  value={manualInDraft}
                  stepMinutes={1}
                  ariaLabel="وقت الدخول الفعلي"
                  onChangeValue={setManualInDraft}
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  وقت الخروج الفعلي (بالدقيقة)
                </label>
                <ManualTimeInput
                  value={manualOutDraft}
                  stepMinutes={1}
                  ariaLabel="وقت الخروج الفعلي"
                  onChangeValue={setManualOutDraft}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                اختيار سريع لوقت الخروج (بعد {formatTimeAr12h(regularEndHHMM)} يُحسب إضافي):
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {postEndQuickOptions
                  .filter((o) => [0, 60, 120, 150, 180, 240].includes(o.extraMinutes))
                  .map((opt) => {
                    const active = manualOutDraft === opt.hhmm;
                    return (
                      <button
                        key={opt.hhmm}
                        type="button"
                        onClick={() => setManualOutDraft(opt.hhmm)}
                        className={`min-h-[30px] px-2.5 rounded-lg border text-[11px] font-bold tabular-nums transition-colors ${
                          active
                            ? 'bg-indigo-700 border-indigo-700 text-white'
                            : opt.isHighlight
                            ? 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-700 text-indigo-800 dark:text-indigo-200 hover:border-indigo-500'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-500'
                        }`}
                      >
                        {formatTimeAr12h(opt.hhmm)}{' '}
                        <span className="opacity-80">
                          {opt.extraMinutes === 0
                            ? '(طبيعي)'
                            : `(+${formatHoursToHrMinAr(opt.extraMinutes / 60)})`}
                        </span>
                      </button>
                    );
                  })}
                <button
                  type="button"
                  onClick={() => setManualOutDraft(getCurrentHHMM())}
                  className="min-h-[30px] px-2.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-[11px] font-bold text-emerald-800 dark:text-emerald-200 hover:border-emerald-500"
                >
                  الوقت الحالي ({formatTimeAr12h(getCurrentHHMM())})
                </button>
              </div>
            </div>

            {manualPreviewCalc && (
              <div className="rounded-lg bg-slate-50 dark:bg-slate-950/70 px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2 tabular-nums">
                <span className="text-slate-600 dark:text-slate-300">
                  إجمالي الشغل:{' '}
                  <strong className="font-mono text-slate-900 dark:text-slate-100">
                    {formatHoursToHrMinAr(manualPreviewCalc.workedHours)}
                  </strong>
                </span>
                <span className="font-bold text-indigo-700 dark:text-indigo-400">
                  {manualPreviewCalc.overtimeHours > 0
                    ? `إضافي محسوب: +${formatHoursToHrMinAr(manualPreviewCalc.overtimeHours)}`
                    : 'بدون ساعات إضافي'}
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSaveManual}
                className="flex-1 min-h-[42px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Check className="w-4 h-4" />
                <span>حفظ الأوقات وإغلاق الوردية</span>
              </button>
              <button
                type="button"
                onClick={() => setShowManualEdit(false)}
                className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                إلغاء
              </button>
            </div>
          </>
        )}
      </div>
    );
  };

  // STATE 1: SHIFT CURRENTLY RUNNING LIVE
  if (isShiftRunning && todayEntry?.checkInTime) {
    const activeShiftLabel = todayEntry.shift === 'night' ? 'وردية ليلية' : 'وردية صباحية';
    return (
      <div
        className={`rounded-2xl border p-4 space-y-3.5 transition-colors ${
          isRunningTooLong
            ? 'bg-amber-50/85 dark:bg-amber-950/35 border-amber-300 dark:border-amber-700'
            : inOvertimeNow
            ? 'bg-indigo-50/80 dark:bg-indigo-950/35 border-indigo-300 dark:border-indigo-700'
            : 'bg-emerald-50/75 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800'
        }`}
      >
        {isRunningTooLong && (
          <div className="rounded-xl bg-amber-100/90 dark:bg-amber-900/45 border border-amber-300 dark:border-amber-700 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-start gap-2 text-xs text-amber-950 dark:text-amber-100">
              <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5" />
              <span>
                <strong>هل نسيت تقفل الوردية؟</strong> العدّاد شغال بقاله{' '}
                <strong className="font-mono">{formatHoursMinutesAr(elapsedSeconds)}</strong> — لو
                مشيت بدري عدّل وقت خروجك الفعلي يدوياً عشان الإضافي يتحسب صح.
              </span>
            </div>
            {onSaveManualShiftTimes && !showManualEdit && (
              <button
                type="button"
                onClick={() => openManualEditor('close_shift')}
                className="min-h-[34px] px-3 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold whitespace-nowrap transition-colors"
              >
                عدّل وقت الخروج يدوياً
              </button>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                  isRunningTooLong
                    ? 'text-amber-900 dark:text-amber-200'
                    : inOvertimeNow
                    ? 'text-indigo-800 dark:text-indigo-200'
                    : 'text-emerald-800 dark:text-emerald-200'
                }`}
              >
                <span
                  className={`w-2.5 h-2.5 rounded-full animate-pulse ${
                    isRunningTooLong
                      ? 'bg-amber-600'
                      : inOvertimeNow
                      ? 'bg-indigo-600'
                      : 'bg-emerald-600'
                  }`}
                />
                <span>
                  {isRunningTooLong
                    ? 'الوردية شغالة منذ مدة طويلة — تأكد من وقت خروجك'
                    : inOvertimeNow
                    ? 'ساعات العمل خلصت — أنت الآن في وقت الإضافي!'
                    : `الوردية شغالة الآن (${activeShiftLabel})`}
                </span>
              </span>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
              بدأت الساعة{' '}
              <strong className="font-mono text-slate-900 dark:text-slate-100">
                {formatTimeAr12h(todayEntry.checkInTime)}
              </strong>{' '}
              · آخر العمل الطبيعي (بداية الإضافي):{' '}
              <strong className="font-mono text-slate-900 dark:text-slate-100">
                {formatTimeAr12h(overtimeStartHHMM)}
              </strong>
              {onUpdateRegularWorkEndTime && overtimeRule === 'after_end_time' && (
                <button
                  type="button"
                  onClick={() => setShowRegularEndConfig((v) => !v)}
                  className="ms-2 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
                >
                  {showRegularEndConfig ? 'إغلاق' : 'تعديل الساعة'}
                </button>
              )}
            </p>
            {showRegularEndConfig && onUpdateRegularWorkEndTime && (
              <div className="pt-1.5 flex flex-wrap items-center gap-2">
                <ManualTimeInput
                  value={regularEndHHMM}
                  stepMinutes={1}
                  ariaLabel="آخر ساعات العمل الطبيعي"
                  onChangeValue={onUpdateRegularWorkEndTime}
                  containerClassName="w-52 bg-white dark:bg-slate-900"
                />
                {regularEndHHMM !== DEFAULT_REGULAR_WORK_END_TIME && (
                  <button
                    type="button"
                    onClick={() => onUpdateRegularWorkEndTime(DEFAULT_REGULAR_WORK_END_TIME)}
                    className="min-h-[34px] px-2.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 text-[11px] font-bold text-emerald-800 dark:text-emerald-300"
                  >
                    رجّعها 6:00 ص
                  </button>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => openManualEditor('live_counter')}
            title="اضغط لتعديل العدّاد يدوياً بالدقيقة"
            className="text-end tabular-nums shrink-0 rounded-xl px-2.5 py-1 -mx-2 -my-1 hover:bg-white/60 dark:hover:bg-slate-900/50 transition-colors group"
          >
            <div
              dir="ltr"
              className={`text-2xl sm:text-3xl font-mono font-bold tracking-tight flex items-center justify-end gap-1.5 ${
                isRunningTooLong
                  ? 'text-amber-800 dark:text-amber-300'
                  : inOvertimeNow
                  ? 'text-indigo-700 dark:text-indigo-300'
                  : 'text-emerald-700 dark:text-emerald-300'
              }`}
            >
              <Edit3 className="w-4 h-4 opacity-50 group-hover:opacity-100 transition-opacity" />
              <span>{formatDurationHMS(elapsedSeconds)}</span>
            </div>
            <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
              {inOvertimeNow ? (
                <span className="text-indigo-700 dark:text-indigo-300 font-bold">
                  <Zap className="w-3 h-3 inline -mt-0.5 me-0.5" />
                  إضافي حتى الآن: +{formatHoursMinutesAr(overtimeSeconds)} (
                  {m(liveOvertimePay, settings.currency)})
                </span>
              ) : (
                <span>متبقي {formatHoursMinutesAr(remainingSeconds)} على الإضافي</span>
              )}
            </div>
          </button>
        </div>

        {/* Live Progress Bar */}
        <div className="space-y-1">
          <div className="h-2 rounded-full bg-white/80 dark:bg-slate-900/80 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                isRunningTooLong
                  ? 'bg-amber-600'
                  : inOvertimeNow
                  ? 'bg-indigo-600'
                  : 'bg-emerald-600'
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
          {overtimeAlertEnabled && !inOvertimeNow && (
            <p className="text-[11px] text-emerald-800/90 dark:text-emerald-300/90 flex items-center gap-1">
              <BellRing className="w-3 h-3 shrink-0" />
              <span>
                سيصلك إشعار على الهاتف تلقائياً الساعة {formatTimeAr12h(overtimeStartHHMM)} فور
                بداية وقت الإضافي
              </span>
            </p>
          )}

          {onUpdateForgotCheckoutAlert && (
            <div className="pt-1 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="text-slate-700 dark:text-slate-300 flex items-center gap-1 tabular-nums">
                  <AlertTriangle className="w-3 h-3 text-orange-600 dark:text-orange-400 shrink-0" />
                  {forgotEnabled ? (
                    <span>
                      التنبيه الذكي لو نسيت تقفل الوردية:{' '}
                      <strong className="font-mono text-orange-800 dark:text-orange-300">
                        {forgotTriggerHHMM
                          ? `الساعة ${formatTimeAr12h(forgotTriggerHHMM)}`
                          : forgotMode === 'fixed_time'
                          ? `الساعة ${formatTimeAr12h(forgotFixedTimeVal)}`
                          : `بعد الشغل بـ ${formatHoursToHrMinAr(forgotExtraHoursVal)}`}
                      </strong>
                    </span>
                  ) : (
                    <span className="text-slate-500 dark:text-slate-400">
                      التنبيه الذكي لنسيان قفل الوردية: متوقف
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => setShowSmartAlertConfig((v) => !v)}
                  className="font-bold text-orange-700 dark:text-orange-300 hover:underline whitespace-nowrap"
                >
                  {showSmartAlertConfig ? 'إغلاق الإعداد' : 'حدّد ميعاد التنبيه الذكي'}
                </button>
              </div>

              {showSmartAlertConfig && (
                <div className="rounded-xl bg-white dark:bg-slate-900 border border-orange-300 dark:border-orange-800 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-slate-100 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={forgotEnabled}
                        onChange={(e) =>
                          onUpdateForgotCheckoutAlert({
                            remindForgotCheckoutEnabled: e.target.checked,
                          })
                        }
                        className="w-4 h-4 rounded border-orange-400 text-orange-600 focus:ring-orange-500"
                      />
                      <span>تفعيل التنبيه الذكي لو نسيت تقفل الوردية</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowSmartAlertConfig(false)}
                      aria-label="إغلاق إعداد التنبيه الذكي"
                      className="w-6 h-6 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {forgotEnabled && (
                    <>
                      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-950">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateForgotCheckoutAlert({ forgotCheckoutMode: 'after_shift' })
                          }
                          className={`min-h-[34px] px-2 rounded-lg text-[11px] font-bold transition-colors ${
                            forgotMode === 'after_shift'
                              ? 'bg-orange-600 text-white shadow-xs'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          بعد نهاية الشغل بمدة
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateForgotCheckoutAlert({
                              forgotCheckoutMode: 'fixed_time',
                              forgotCheckoutFixedTime: forgotFixedTimeVal,
                            })
                          }
                          className={`min-h-[34px] px-2 rounded-lg text-[11px] font-bold transition-colors ${
                            forgotMode === 'fixed_time'
                              ? 'bg-orange-600 text-white shadow-xs'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          في ساعة محددة أختارها
                        </button>
                      </div>

                      {forgotMode === 'after_shift' ? (
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                              نبّهني بعد نهاية ساعات العمل بـ (س : د):
                            </span>
                            <ManualDurationInput
                              hoursValue={forgotExtraHoursVal}
                              stepMinutes={1}
                              minMinutes={5}
                              maxMinutes={16 * 60}
                              ariaLabel="مدة التنبيه الذكي بعد الشغل"
                              onChangeHours={(nextHrs) => {
                                const nextMins = Math.max(
                                  5,
                                  Math.min(16 * 60, Math.round(nextHrs * 60))
                                );
                                onUpdateForgotCheckoutAlert({
                                  forgotCheckoutAfterMinutes: nextMins,
                                  forgotCheckoutAfterHours: Math.round((nextMins / 60) * 100) / 100,
                                });
                              }}
                              containerClassName="w-44"
                            />
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {[30, 60, 120, 180, 240].map((presetMins) => {
                              const active = forgotExtraMins === presetMins;
                              return (
                                <button
                                  key={presetMins}
                                  type="button"
                                  onClick={() =>
                                    onUpdateForgotCheckoutAlert({
                                      forgotCheckoutAfterMinutes: presetMins,
                                      forgotCheckoutAfterHours: presetMins / 60,
                                    })
                                  }
                                  className={`min-h-[28px] px-2.5 rounded-lg border text-[11px] font-bold tabular-nums transition-colors ${
                                    active
                                      ? 'bg-orange-600 border-orange-600 text-white'
                                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                                  }`}
                                >
                                  {presetMins < 60
                                    ? `${presetMins} د`
                                    : `${presetMins / 60} س`}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                            ساعة التنبيه لو الوردية لسه مفتوحة:
                          </span>
                          <ManualTimeInput
                            value={forgotFixedTimeVal}
                            stepMinutes={1}
                            ariaLabel="ساعة التنبيه الذكي"
                            onChangeValue={(nextHHMM) =>
                              onUpdateForgotCheckoutAlert({ forgotCheckoutFixedTime: nextHHMM })
                            }
                            containerClassName="w-52"
                          />
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Inline Manual Time Correction Panel */}
        {renderManualEditPanel()}

        {/* End Shift Primary CTA + Manual Counter/Time Edit + Reset Check-in */}
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <button
            type="button"
            onClick={onEndShift}
            className={`flex-1 min-w-[190px] min-h-[46px] px-4 rounded-xl text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors ${
              inOvertimeNow
                ? 'bg-indigo-700 hover:bg-indigo-800'
                : 'bg-rose-600 hover:bg-rose-700'
            }`}
          >
            <Square className="w-4 h-4 fill-current shrink-0" />
            <span>إنهاء الوردية الآن (يحسب الإضافي تلقائياً)</span>
          </button>

          {(onSaveManualShiftTimes || onAdjustRunningShiftStart) && (
            <button
              type="button"
              onClick={() => openManualEditor('live_counter')}
              className="min-h-[46px] px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-amber-800 dark:text-amber-200 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>تعديل العدّاد / الوقت يدوياً</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onStartShift(selectedShift)}
            className="min-h-[46px] px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Clock className="w-3.5 h-3.5" />
            <span>تحديث الدخول</span>
          </button>
        </div>
      </div>
    );
  }

  // STATE 2: SHIFT COMPLETED TODAY
  if (isShiftCompleted && todayEntry?.checkInTime && todayEntry?.checkOutTime) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50 p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-emerald-800 dark:text-emerald-300">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              تم تسجيل وردية اليوم ({todayEntry.shift === 'night' ? 'ليلية' : 'صباحية'}): دخول{' '}
              {formatTimeAr12h(todayEntry.checkInTime)} — خروج{' '}
              {formatTimeAr12h(todayEntry.checkOutTime)}
            </span>
          </div>
          {todayEntry.overtimeHours > 0 && (
            <span className="text-xs font-mono font-bold text-indigo-700 dark:text-indigo-400 tabular-nums">
              +{formatHoursToHrMinAr(todayEntry.overtimeHours)} إضافي
            </span>
          )}
        </div>

        {renderManualEditPanel()}

        <div className="flex flex-wrap items-center gap-2">
          {onSaveManualShiftTimes && (
            <button
              type="button"
              onClick={() => openManualEditor('close_shift')}
              className="flex-1 min-w-[160px] min-h-[42px] px-3.5 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 hover:bg-amber-100/70 text-amber-900 dark:text-amber-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
            >
              <Edit3 className="w-3.5 h-3.5 shrink-0" />
              <span>تعديل وقت الدخول أو الخروج يدوياً</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onStartShift(selectedShift)}
            className="min-h-[42px] px-3.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
          >
            <LogIn className="w-3.5 h-3.5 shrink-0" />
            <span>تحديث الدخول الآن</span>
          </button>
          <button
            type="button"
            onClick={onEndShift}
            className="min-h-[42px] px-3.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 text-indigo-800 dark:text-indigo-300 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span>تحديث الخروج الآن</span>
          </button>
        </div>
      </div>
    );
  }

  // STATE 3: SHIFT NOT STARTED YET — PROMINENT MANUAL START
  return (
    <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/55 dark:bg-emerald-950/20 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
            تسجيل الدخول إلى العمل — بدء الوردية يدوياً
          </div>
          <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-400">
            ابدأ ورديتك يدوياً بضغطة واحدة لحساب ساعاتك والإضافي تلقائياً
          </p>
        </div>

        {/* Shift Period Quick Toggle (Morning / Night) */}
        <div
          role="group"
          aria-label="اختيار نوع الوردية"
          className="inline-flex items-center p-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shrink-0"
        >
          <button
            type="button"
            onClick={() => setSelectedShift('morning')}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors ${
              selectedShift === 'morning'
                ? 'bg-emerald-700 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Sun className="w-3.5 h-3.5" />
            <span>صباحية</span>
          </button>
          <button
            type="button"
            onClick={() => setSelectedShift('night')}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors ${
              selectedShift === 'night'
                ? 'bg-indigo-700 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Moon className="w-3.5 h-3.5" />
            <span>ليلية</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => onStartShift(selectedShift)}
          className="min-h-[48px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-xs transition-colors"
        >
          <Play className="w-4 h-4 fill-current shrink-0" />
          <span>
            تسجيل الدخول — ابدأ الوردية ({selectedShift === 'night' ? 'ليلية' : 'صباحية'}) الآن
          </span>
        </button>

        <button
          type="button"
          onClick={onEndShift}
          className="min-h-[48px] px-4 rounded-xl border border-indigo-300 dark:border-indigo-800 bg-white dark:bg-slate-900 hover:bg-indigo-50/70 dark:hover:bg-indigo-950/50 text-indigo-800 dark:text-indigo-200 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>تسجيل خروج الآن (يحسب الإضافي تلقائياً)</span>
        </button>
      </div>

      {/* Editable End of Normal Work Hours (Default 6:00 ص) */}
      {onUpdateRegularWorkEndTime && (
        <div className="pt-2 border-t border-emerald-200/70 dark:border-emerald-900/60 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="text-slate-700 dark:text-slate-300 flex items-center gap-1.5 tabular-nums">
              <Clock className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <span>
                آخر ساعات العمل الطبيعي (بداية الإضافي):{' '}
                <strong className="font-mono text-emerald-900 dark:text-emerald-200">
                  {formatTimeAr12h(regularEndHHMM)}
                </strong>
              </span>
            </span>
            <button
              type="button"
              onClick={() => setShowRegularEndConfig((v) => !v)}
              className="font-bold text-emerald-700 dark:text-emerald-300 hover:underline whitespace-nowrap"
            >
              {showRegularEndConfig ? 'إغلاق' : 'تعديل الساعة'}
            </button>
          </div>
          {showRegularEndConfig && (
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-800 p-2.5 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                اختر نهاية العمل الطبيعي (أي وقت بعدها إضافي):
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <ManualTimeInput
                  value={regularEndHHMM}
                  stepMinutes={1}
                  ariaLabel="آخر ساعات العمل الطبيعي"
                  onChangeValue={onUpdateRegularWorkEndTime}
                  containerClassName="w-52"
                />
                {regularEndHHMM !== DEFAULT_REGULAR_WORK_END_TIME && (
                  <button
                    type="button"
                    onClick={() => onUpdateRegularWorkEndTime(DEFAULT_REGULAR_WORK_END_TIME)}
                    className="min-h-[34px] px-2.5 rounded-lg border border-emerald-300 dark:border-emerald-700 text-[11px] font-bold text-emerald-800 dark:text-emerald-300"
                  >
                    6:00 ص
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Quick Inline User Control for Smart Forgotten-Checkout Alert */}
      {onUpdateForgotCheckoutAlert && (
        <div className="pt-2 border-t border-emerald-200/70 dark:border-emerald-900/60 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="text-slate-700 dark:text-slate-300 flex items-center gap-1.5 tabular-nums">
              <AlertTriangle className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400 shrink-0" />
              {forgotEnabled ? (
                <span>
                  التنبيه الذكي لو نسيت تقفل الوردية:{' '}
                  <strong className="font-mono text-orange-800 dark:text-orange-300">
                    {forgotMode === 'fixed_time'
                      ? `الساعة ${formatTimeAr12h(forgotFixedTimeVal)}`
                      : `بعد نهاية الشغل بـ ${formatHoursToHrMinAr(forgotExtraHoursVal)}`}
                  </strong>
                </span>
              ) : (
                <span className="text-slate-500 dark:text-slate-400">
                  التنبيه الذكي لنسيان قفل الوردية: متوقف
                </span>
              )}
            </span>
            <button
              type="button"
              onClick={() => setShowSmartAlertConfig((v) => !v)}
              className="font-bold text-orange-700 dark:text-orange-300 hover:underline whitespace-nowrap"
            >
              {showSmartAlertConfig ? 'إغلاق' : 'حدّد ميعاده بنفسك'}
            </button>
          </div>

          {showSmartAlertConfig && (
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-orange-300 dark:border-orange-800 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-slate-100 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={forgotEnabled}
                    onChange={(e) =>
                      onUpdateForgotCheckoutAlert({
                        remindForgotCheckoutEnabled: e.target.checked,
                      })
                    }
                    className="w-4 h-4 rounded border-orange-400 text-orange-600 focus:ring-orange-500"
                  />
                  <span>تفعيل التنبيه الذكي لو نسيت تقفل الوردية</span>
                </label>
                <button
                  type="button"
                  onClick={() => setShowSmartAlertConfig(false)}
                  aria-label="إغلاق إعداد التنبيه الذكي"
                  className="w-6 h-6 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {forgotEnabled && (
                <>
                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-950">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateForgotCheckoutAlert({ forgotCheckoutMode: 'after_shift' })
                      }
                      className={`min-h-[34px] px-2 rounded-lg text-[11px] font-bold transition-colors ${
                        forgotMode === 'after_shift'
                          ? 'bg-orange-600 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      بعد نهاية الشغل بمدة
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateForgotCheckoutAlert({
                          forgotCheckoutMode: 'fixed_time',
                          forgotCheckoutFixedTime: forgotFixedTimeVal,
                        })
                      }
                      className={`min-h-[34px] px-2 rounded-lg text-[11px] font-bold transition-colors ${
                        forgotMode === 'fixed_time'
                          ? 'bg-orange-600 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      في ساعة محددة أختارها
                    </button>
                  </div>

                  {forgotMode === 'after_shift' ? (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                          نبّهني بعد نهاية ساعات العمل بـ (س : د):
                        </span>
                        <ManualDurationInput
                          hoursValue={forgotExtraHoursVal}
                          stepMinutes={1}
                          minMinutes={5}
                          maxMinutes={16 * 60}
                          ariaLabel="مدة التنبيه الذكي بعد الشغل"
                          onChangeHours={(nextHrs) => {
                            const nextMins = Math.max(
                              5,
                              Math.min(16 * 60, Math.round(nextHrs * 60))
                            );
                            onUpdateForgotCheckoutAlert({
                              forgotCheckoutAfterMinutes: nextMins,
                              forgotCheckoutAfterHours: Math.round((nextMins / 60) * 100) / 100,
                            });
                          }}
                          containerClassName="w-44"
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {[30, 60, 120, 180, 240].map((presetMins) => {
                          const active = forgotExtraMins === presetMins;
                          return (
                            <button
                              key={presetMins}
                              type="button"
                              onClick={() =>
                                onUpdateForgotCheckoutAlert({
                                  forgotCheckoutAfterMinutes: presetMins,
                                  forgotCheckoutAfterHours: presetMins / 60,
                                })
                              }
                              className={`min-h-[28px] px-2.5 rounded-lg border text-[11px] font-bold tabular-nums transition-colors ${
                                active
                                  ? 'bg-orange-600 border-orange-600 text-white'
                                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                              }`}
                            >
                              {presetMins < 60 ? `${presetMins} د` : `${presetMins / 60} س`}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                        ساعة التنبيه لو الوردية لسه مفتوحة:
                      </span>
                      <ManualTimeInput
                        value={forgotFixedTimeVal}
                        stepMinutes={1}
                        ariaLabel="ساعة التنبيه الذكي"
                        onChangeValue={(nextHHMM) =>
                          onUpdateForgotCheckoutAlert({ forgotCheckoutFixedTime: nextHHMM })
                        }
                        containerClassName="w-52"
                      />
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
