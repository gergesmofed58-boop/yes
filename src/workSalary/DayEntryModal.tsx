import React, { useEffect, useRef, useState } from 'react';
import {
  Bus,
  Calculator,
  CalendarHeart,
  Camera,
  Check,
  Clock,
  Download,
  Paperclip,
  Trash2,
  X,
} from 'lucide-react';
import {
  CustomHolidayItem,
  DAY_STATUS_META,
  DEFAULT_TATBEEQ_CHECKOUT_TIME,
  DEFAULT_TATBEEQ_PERMISSION_HOURS,
  DayLogEntry,
  DayStatus,
  LEAVE_KIND_LABELS,
  LeaveKind,
  PERMISSION_TYPE_LABELS,
  PermissionType,
  SAHAR_TYPE_LABELS,
  SHIFT_PERIOD_LABELS,
  SaharType,
  SalarySettings,
  ShiftPeriod,
  formatDayDateAr,
  getCurrentHHMM,
  getEffectiveTatbeeqCalcMode,
  getImpliedRegularStartTime,
  getNormalizedShiftPresets,
  getPostEndTimeQuickOptions,
  getRegularWorkEndTime,
  isWeeklyOffDate,
} from './types';
import {
  calculateShiftTimes,
  computeCompanyExtraAndSaharRates,
  formatCleanNum,
  formatHoursToHrMinAr,
  formatMoney,
} from './calculations';
import { getHolidayForDate } from './holidaysUtils';
import { formatTimeAr12h, parseTimeToMinutes } from './reminderUtils';
import { ManualNumberInput } from './ManualNumberInput';
import { ManualTimeInput } from './ManualTimeInput';
import { ManualDurationInput } from './ManualDurationInput';
import {
  deleteDayAttachment,
  loadDayAttachment,
  saveDayAttachment,
} from './attachmentUtils';

interface DayEntryModalProps {
  dateIso: string | null;
  existingEntry?: DayLogEntry;
  settings: SalarySettings;
  customHolidays?: CustomHolidayItem[];
  onSave: (entry: DayLogEntry) => void;
  onDelete: (dateIso: string) => void;
  onClose: () => void;
}

const STATUS_ORDER: DayStatus[] = [
  'present',
  'half_day',
  'extra_day',
  'paid_leave',
  'absent',
  'weekly_off',
];

const SHIFT_ORDER: ShiftPeriod[] = ['morning', 'night'];
const LEAVE_KINDS: LeaveKind[] = ['annual', 'casual', 'sick'];
const QUICK_OT_HOURS = [0, 1, 2, 3, 4];
const QUICK_PERM_HOURS = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4];

export const DayEntryModal: React.FC<DayEntryModalProps> = ({
  dateIso,
  existingEntry,
  settings,
  customHolidays = [],
  onSave,
  onDelete,
  onClose,
}) => {
  const [status, setStatus] = useState<DayStatus>('present');
  const [shift, setShift] = useState<ShiftPeriod>('morning');
  const [isTatbeeq, setIsTatbeeq] = useState<boolean>(false);
  const [saharType, setSaharType] = useState<SaharType>('none');
  const [leaveKind, setLeaveKind] = useState<LeaveKind>('annual');
  const [checkInTime, setCheckInTime] = useState<string>('');
  const [checkOutTime, setCheckOutTime] = useState<string>('');
  const [lateMinutes, setLateMinutes] = useState<number>(0);
  const [isCarDelay, setIsCarDelay] = useState<boolean>(false);
  const [carDelayMinutes, setCarDelayMinutes] = useState<number>(0);
  const [permissionType, setPermissionType] = useState<PermissionType | 'none'>('none');
  const [permissionHours, setPermissionHours] = useState<number>(2);
  const [workHours, setWorkHours] = useState<number>(settings.dailyWorkHours);
  const [overtimeHours, setOvertimeHours] = useState<number>(0);
  const [dailyDeduction, setDailyDeduction] = useState<number>(0);
  const [note, setNote] = useState<string>('');
  const [calcHint, setCalcHint] = useState<string | null>(null);
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [photoName, setPhotoName] = useState<string>('');
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [photoExpanded, setPhotoExpanded] = useState(false);
  const [savingPhoto, setSavingPhoto] = useState(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!dateIso) return;
    setCalcHint(null);
    setPhotoError(null);
    setPhotoExpanded(false);
    if (existingEntry) {
      setStatus(existingEntry.status);
      setShift(existingEntry.shift === 'night' ? 'night' : 'morning');
      setIsTatbeeq(Boolean(existingEntry.isTatbeeq));
      setSaharType(existingEntry.saharType ?? 'none');
      setLeaveKind(existingEntry.leaveKind ?? 'annual');
      setCheckInTime(existingEntry.checkInTime ?? '');
      setCheckOutTime(existingEntry.checkOutTime ?? '');
      setLateMinutes(existingEntry.lateMinutes || 0);
      setIsCarDelay(Boolean(existingEntry.isCarDelay));
      setCarDelayMinutes(existingEntry.carDelayMinutes || 0);
      setPermissionType(existingEntry.permissionType ?? 'none');
      setPermissionHours(existingEntry.permissionHours || 2);
      setWorkHours(existingEntry.workHours ?? settings.dailyWorkHours);
      setOvertimeHours(existingEntry.overtimeHours || 0);
      setDailyDeduction(existingEntry.dailyDeduction || 0);
      setNote(existingEntry.note ?? '');
      setPhotoName(existingEntry.attachmentName ?? '');
    } else {
      setStatus(isWeeklyOffDate(dateIso, settings) ? 'extra_day' : 'present');
      setShift('morning');
      setIsTatbeeq(false);
      setSaharType('none');
      setLeaveKind('annual');
      setCheckInTime('');
      setCheckOutTime('');
      setLateMinutes(0);
      setIsCarDelay(false);
      setCarDelayMinutes(0);
      setPermissionType('none');
      setPermissionHours(2);
      setWorkHours(settings.dailyWorkHours);
      setOvertimeHours(0);
      setDailyDeduction(0);
      setNote('');
      setPhotoName('');
    }

    let cancelled = false;
    loadDayAttachment(dateIso).then((rec) => {
      if (cancelled) return;
      if (rec) {
        setPhotoDataUrl(rec.dataUrl);
        setPhotoName(rec.name);
      } else {
        setPhotoDataUrl(null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [dateIso, existingEntry, settings.dailyWorkHours]);

  if (!dateIso) return null;

  const officialHoliday = getHolidayForDate(
    dateIso,
    settings.holidayRegion ?? 'eg',
    customHolidays
  );

  const isWorkingStatus =
    status === 'present' || status === 'half_day' || status === 'extra_day';

  const shiftPresets = getNormalizedShiftPresets(settings);
  const activeShiftPreset = shiftPresets[shift];
  const overtimeRule = settings.overtimeCalcRule ?? 'after_end_time';
  const regularEndHHMM = getRegularWorkEndTime(settings);
  const impliedRegularStartHHMM = getImpliedRegularStartTime(
    regularEndHHMM,
    settings.dailyWorkHours
  );
  const postEndQuickOptions = getPostEndTimeQuickOptions(regularEndHHMM);
  const effectiveDefaultStart =
    overtimeRule === 'after_end_time' ? impliedRegularStartHHMM : activeShiftPreset.startTime;
  const effectiveDefaultEnd =
    overtimeRule === 'after_end_time' ? regularEndHHMM : activeShiftPreset.endTime;

  const applyAutoTimeCalc = (
    inVal: string,
    outVal: string,
    shiftOverride?: ShiftPeriod,
    tatbeeqOverride?: boolean
  ) => {
    if (!inVal || !outVal) return;
    const isTatbeeqActive = tatbeeqOverride ?? isTatbeeq;
    if (isTatbeeqActive) {
      const inMins = parseTimeToMinutes(inVal);
      let outMins = parseTimeToMinutes(outVal);
      if (outMins <= inMins) outMins += 1440;
      const workedHours = Math.round(((outMins - inMins) / 60) * 10000) / 10000;
      setOvertimeHours(0);
      setLateMinutes(0);
      setCalcHint(
        `يوم عادي (تطبيق) · مدة التواجد: ${formatHoursToHrMinAr(
          workedHours
        )} · انصراف ${formatTimeAr12h(outVal)} (بدون إضافي)`
      );
      return;
    }
    const preset = shiftPresets[shiftOverride ?? shift];
    const startRef =
      overtimeRule === 'after_end_time' ? impliedRegularStartHHMM : preset.startTime;
    const endRef =
      overtimeRule === 'after_end_time' ? regularEndHHMM : preset.endTime;
    const res = calculateShiftTimes(
      inVal,
      outVal,
      startRef,
      settings.dailyWorkHours,
      endRef,
      overtimeRule
    );
    setOvertimeHours(res.overtimeHours);
    setLateMinutes(res.lateMinutes);
    setCalcHint(
      `إجمالي الشغل: ${formatHoursToHrMinAr(res.workedHours)} · إضافي تلقائي: ${
        res.overtimeHours > 0 ? formatHoursToHrMinAr(res.overtimeHours) : 'بدون إضافي'
      }${res.lateMinutes > 0 ? ` · تأخير: ${res.lateMinutes} دقيقة` : ''}`
    );
  };

  const handleSelectPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setSavingPhoto(true);
    setPhotoError(null);
    try {
      const saved = await saveDayAttachment(dateIso, file);
      setPhotoDataUrl(saved.dataUrl);
      setPhotoName(saved.name);
    } catch {
      setPhotoError('تعذّر حفظ الصورة. جرّب صورة تانية بصيغة JPG أو PNG.');
    } finally {
      setSavingPhoto(false);
    }
  };

  const handleRemovePhoto = async () => {
    await deleteDayAttachment(dateIso);
    setPhotoDataUrl(null);
    setPhotoName('');
    setPhotoExpanded(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveStatus: DayStatus = isTatbeeq
      ? 'present'
      : status === 'present' && isWeeklyOffDate(dateIso, settings)
      ? 'extra_day'
      : status;
    const validPerm =
      isWorkingStatus && permissionType !== 'none' && permissionHours > 0;
    onSave({
      dateIso,
      status: effectiveStatus,
      shift,
      isTatbeeq: isWorkingStatus && isTatbeeq ? true : undefined,
      saharType: isWorkingStatus && saharType !== 'none' ? saharType : undefined,
      leaveKind: effectiveStatus === 'paid_leave' ? leaveKind : undefined,
      checkInTime: isWorkingStatus && checkInTime ? checkInTime : undefined,
      checkInTimestampMs:
        isWorkingStatus &&
        checkInTime &&
        !checkOutTime &&
        existingEntry?.checkInTime === checkInTime
          ? existingEntry.checkInTimestampMs
          : undefined,
      checkOutTime: isWorkingStatus && checkOutTime ? checkOutTime : undefined,
      lateMinutes: isWorkingStatus && lateMinutes > 0 ? Math.round(lateMinutes) : undefined,
      isCarDelay: isWorkingStatus && isCarDelay ? true : undefined,
      carDelayMinutes:
        isWorkingStatus && isCarDelay && carDelayMinutes > 0
          ? Math.round(carDelayMinutes)
          : undefined,
      permissionType: validPerm ? permissionType : undefined,
      permissionHours: validPerm ? permissionHours : undefined,
      overtimeHours: isWorkingStatus ? Math.max(0, overtimeHours) : 0,
      dailyBonus: 0,
      dailyDeduction: Math.max(0, dailyDeduction),
      hasAttachment: Boolean(photoDataUrl),
      attachmentName: photoDataUrl ? photoName || `مرفق-${dateIso}` : undefined,
      note: note.trim() || undefined,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-800 max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1">
          <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              تسجيل يوم {formatDayDateAr(dateIso)}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
              {dateIso}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-5">
          {/* Weekly Rest Day Auto-Overtime Notice */}
          {!officialHoliday && isWeeklyOffDate(dateIso, settings) && (
            <div className="rounded-xl bg-indigo-50/80 dark:bg-indigo-950/35 border border-indigo-200 dark:border-indigo-800/80 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="text-indigo-900 dark:text-indigo-200">
                <span className="font-bold">يوم راحة أسبوعية:</span>{' '}
                <span>
                  لو سجّلت حضور في اليوم ده بيتحسب تلقائياً يوم إضافي مضاعف (
                  {formatCleanNum(settings.extraDayMultiplier)}x).
                </span>
              </div>
              <button
                type="button"
                onClick={() => setStatus('weekly_off')}
                className="min-h-[32px] px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-700 text-[11px] font-bold text-indigo-800 dark:text-indigo-200 whitespace-nowrap"
              >
                تحديد كراحة أسبوعية
              </button>
            </div>
          )}

          {/* Official Holiday Double-Pay Suggestion Banner */}
          {officialHoliday && (
            <div className="rounded-xl bg-indigo-50/80 dark:bg-indigo-950/35 border border-indigo-200 dark:border-indigo-800/80 p-3.5 space-y-2.5">
              <div className="flex items-start gap-2 text-xs font-bold text-indigo-900 dark:text-indigo-200">
                <CalendarHeart className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                <div>
                  <span>عطلة رسمية: {officialHoliday.name}</span>
                  <p className="text-[11px] font-normal text-indigo-700 dark:text-indigo-300 mt-0.5">
                    لو نزلت شغل في اليوم ده تقدر تسجله بأجر اليوم المضاعف (
                    {formatCleanNum(settings.extraDayMultiplier)}x) بضغطة واحدة
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setStatus('extra_day');
                    if (!note.trim()) setNote(`عمل في عطلة رسمية (${officialHoliday.name})`);
                  }}
                  className={`min-h-[38px] px-3 rounded-xl text-xs font-bold transition-colors ${
                    status === 'extra_day'
                      ? 'bg-indigo-700 text-white'
                      : 'bg-white dark:bg-slate-900 border border-indigo-300 dark:border-indigo-700 text-indigo-800 dark:text-indigo-200 hover:bg-indigo-100/60'
                  }`}
                >
                  نزلت شغل (أجر مضاعف {formatCleanNum(settings.extraDayMultiplier)}x)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStatus('paid_leave');
                    if (!note.trim()) setNote(`عطلة رسمية (${officialHoliday.name})`);
                  }}
                  className={`min-h-[38px] px-3 rounded-xl text-xs font-bold transition-colors ${
                    status === 'paid_leave'
                      ? 'bg-sky-700 text-white'
                      : 'bg-white dark:bg-slate-900 border border-sky-300 dark:border-sky-800 text-sky-800 dark:text-sky-200 hover:bg-sky-50'
                  }`}
                >
                  أخدت الإجازة (عطلة مدفوعة)
                </button>
              </div>
            </div>
          )}

          {/* Status Grid */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              حالة اليوم
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {STATUS_ORDER.map((st) => {
                const meta = DAY_STATUS_META[st];
                const active = status === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatus(st)}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-bold transition-colors text-center ${
                      active
                        ? `${meta.bg} ${meta.text} ${meta.border} ring-2 ring-emerald-600/30`
                        : 'bg-slate-50 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-300'
                    }`}
                  >
                    {meta.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Paid Leave Kind (Annual / Casual / Sick) */}
          {status === 'paid_leave' && (
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                نوع الإجازة (تُخصم تلقائياً من رصيدك السنوي)
              </label>
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-950">
                {LEAVE_KINDS.map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => setLeaveKind(kind)}
                    className={`min-h-[40px] rounded-lg text-xs font-bold transition-colors ${
                      leaveKind === kind
                        ? 'bg-white dark:bg-slate-800 text-sky-700 dark:text-sky-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    إجازة {LEAVE_KIND_LABELS[kind]}
                  </button>
                ))}
              </div>
            </div>
          )}

          {isWorkingStatus && (
            <>
              {/* Shift Period */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    الوردية
                  </label>
                  {activeShiftPreset.allowance > 0 && (
                    <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      بدل الوردية: +{formatMoney(activeShiftPreset.allowance, settings.currency)}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-950">
                  {SHIFT_ORDER.map((sh) => {
                    const p = shiftPresets[sh];
                    return (
                      <button
                        key={sh}
                        type="button"
                        onClick={() => {
                          setShift(sh);
                          if (checkInTime && checkOutTime) {
                            applyAutoTimeCalc(checkInTime, checkOutTime, sh);
                          }
                        }}
                        className={`min-h-[44px] py-1.5 px-2 rounded-lg text-xs font-bold transition-colors flex flex-col items-center justify-center ${
                          shift === sh
                            ? 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-300 shadow-xs'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        <span>{SHIFT_PERIOD_LABELS[sh]}</span>
                        <span className="text-[10px] font-mono opacity-75 tabular-nums">
                          {p.allowance > 0
                            ? `+${formatCleanNum(p.allowance)}`
                            : `${formatTimeAr12h(p.startTime)}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Tatbeeq in Work Toggle (يوم عادي + انصراف 1:00 م + إذن حتى 4 ساعات قابل للتقليل) */}
              {(() => {
                const workingDaysDiv = Math.max(1, settings.workingDaysPerMonth || 26);
                const dailyRate = settings.baseAmount / workingDaysDiv;
                const tatbeeqMode = getEffectiveTatbeeqCalcMode(settings);
                const tatbeeqMult = settings.tatbeeqDayMultiplier ?? 1;
                const tatbeeqVal =
                  tatbeeqMode === 'fixed'
                    ? Math.max(0, settings.tatbeeqFixedAmount ?? 0)
                    : dailyRate * tatbeeqMult;

                const handleToggleTatbeeq = () => {
                  const next = !isTatbeeq;
                  setIsTatbeeq(next);
                  if (next) {
                    setStatus('present');
                    setOvertimeHours(0);
                    setLateMinutes(0);
                    const nextOut = DEFAULT_TATBEEQ_CHECKOUT_TIME;
                    setCheckOutTime(nextOut);
                    const inToUse = checkInTime || activeShiftPreset.startTime;
                    if (!checkInTime) setCheckInTime(inToUse);
                    if (permissionType === 'none') {
                      setPermissionType('evening');
                      setPermissionHours(DEFAULT_TATBEEQ_PERMISSION_HOURS);
                    }
                    applyAutoTimeCalc(inToUse, nextOut, undefined, true);
                  }
                };

                return (
                  <div
                    className={`rounded-xl border p-3.5 space-y-3 transition-colors ${
                      isTatbeeq
                        ? 'bg-violet-50 dark:bg-violet-950/35 border-violet-400 dark:border-violet-700'
                        : 'bg-slate-50/70 dark:bg-slate-950/40 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={handleToggleTatbeeq}
                      className="w-full text-start flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                          <span>تطبيق في العمل (يوم عادي · انصراف 1:00 م · إذن 4 س)</span>
                          {isTatbeeq && (
                            <span className="text-[10px] font-bold text-violet-700 dark:text-violet-300">
                              · مفعّل
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 tabular-nums">
                          {tatbeeqMode === 'normal_day'
                            ? 'يُحسب يوم عادي، والانصراف الساعة 1:00 م بإذن 4 ساعات (وتقدر تقلل الإذن لأقل من 4 ساعات)'
                            : tatbeeqMode === 'fixed'
                            ? `يُضاف مبلغ تطبيق ثابت: +${formatMoney(tatbeeqVal, settings.currency)}`
                            : `يُضاف أجر ${formatCleanNum(tatbeeqMult)} يوم إضافي (+${formatMoney(
                                tatbeeqVal,
                                settings.currency
                              )})`}
                        </p>
                      </div>
                      <span
                        className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                          isTatbeeq
                            ? 'bg-violet-700 border-violet-700 text-white'
                            : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900'
                        }`}
                      >
                        {isTatbeeq && <Check className="w-3.5 h-3.5" />}
                      </span>
                    </button>

                    {isTatbeeq && (
                      <div className="pt-2.5 border-t border-violet-200/80 dark:border-violet-800/70 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span className="font-bold text-violet-900 dark:text-violet-200">
                            التحكم في مدة إذن التطبيق (4 ساعات أو أقل):
                          </span>
                          <span className="font-mono font-bold text-violet-700 dark:text-violet-300 tabular-nums">
                            {permissionType !== 'none' && permissionHours > 0
                              ? formatHoursToHrMinAr(permissionHours)
                              : 'بدون إذن (0)'}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setPermissionType('none');
                              setPermissionHours(0);
                            }}
                            className={`min-h-[34px] px-2.5 rounded-lg border text-[11px] font-bold transition-colors ${
                              permissionType === 'none' || permissionHours === 0
                                ? 'bg-violet-700 border-violet-700 text-white'
                                : 'bg-white dark:bg-slate-900 border-violet-200 dark:border-violet-800 text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            بدون إذن
                          </button>
                          {QUICK_PERM_HOURS.map((h) => {
                            const active =
                              permissionType !== 'none' && Math.abs(permissionHours - h) < 0.001;
                            return (
                              <button
                                key={h}
                                type="button"
                                onClick={() => {
                                  if (permissionType === 'none') setPermissionType('evening');
                                  setPermissionHours(h);
                                }}
                                className={`min-h-[34px] px-2.5 rounded-lg border text-[11px] font-mono font-bold tabular-nums transition-colors ${
                                  active
                                    ? 'bg-violet-700 border-violet-700 text-white'
                                    : 'bg-white dark:bg-slate-900 border-violet-200 dark:border-violet-800 text-slate-700 dark:text-slate-200'
                                }`}
                              >
                                {formatHoursToHrMinAr(h)}
                              </button>
                            );
                          })}
                          <ManualDurationInput
                            hoursValue={permissionType === 'none' ? 0 : permissionHours}
                            stepMinutes={1}
                            minMinutes={0}
                            maxMinutes={8 * 60}
                            ariaLabel="مدة إذن التطبيق بالدقيقة"
                            onChangeHours={(nextHrs) => {
                              if (nextHrs <= 0) {
                                setPermissionType('none');
                                setPermissionHours(0);
                              } else {
                                if (permissionType === 'none') setPermissionType('evening');
                                setPermissionHours(nextHrs);
                              }
                            }}
                            containerClassName="w-44 bg-white dark:bg-slate-900"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Sahar Selector (سهر للساعة 7 / سهر للساعة 10) */}
              {(() => {
                const rates = computeCompanyExtraAndSaharRates(settings);
                return (
                  <div className="rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/80 p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="text-xs font-bold text-indigo-950 dark:text-indigo-100">
                        نظام السهر (الأساسي ÷ {formatCleanNum(rates.saharBaseDivisor)})
                      </span>
                      <span className="text-[11px] font-mono text-indigo-700 dark:text-indigo-300 tabular-nums">
                        لـ 7: ×{formatCleanNum(rates.saharUntil7Multiplier)} · لـ 10: ×
                        {formatCleanNum(rates.saharUntil10Multiplier)}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'none', label: SAHAR_TYPE_LABELS.none, sub: '0' },
                          {
                            id: 'until_7',
                            label: SAHAR_TYPE_LABELS.until_7,
                            sub: `+${formatMoney(rates.sahar7Rate, settings.currency)}`,
                          },
                          {
                            id: 'until_10',
                            label: SAHAR_TYPE_LABELS.until_10,
                            sub: `+${formatMoney(rates.sahar10Rate, settings.currency)}`,
                          },
                        ] as Array<{ id: SaharType; label: string; sub: string }>
                      ).map((opt) => {
                        const active = saharType === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setSaharType(opt.id)}
                            className={`min-h-[48px] px-2 py-1.5 rounded-xl border text-center flex flex-col items-center justify-center gap-0.5 transition-colors ${
                              active
                                ? 'bg-indigo-700 border-indigo-700 text-white'
                                : 'bg-white dark:bg-slate-900 border-indigo-200/80 dark:border-indigo-800 text-slate-700 dark:text-slate-200 hover:border-indigo-400'
                            }`}
                          >
                            <span className="text-xs font-bold leading-tight">{opt.label}</span>
                            {opt.id !== 'none' && (
                              <span
                                className={`text-[10px] font-mono tabular-nums ${
                                  active
                                    ? 'text-indigo-100'
                                    : 'text-indigo-700 dark:text-indigo-400 font-bold'
                                }`}
                              >
                                {opt.sub}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {/* Check-in / Check-out Times + Automatic Overtime & Late Calculation */}
              <div className="rounded-xl bg-slate-50/80 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                      ساعة الحضور والانصراف (حساب تلقائي للإضافي والتأخير)
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {overtimeRule === 'after_end_time'
                        ? `آخر العمل الطبيعي: ${formatTimeAr12h(regularEndHHMM)} (أي وقت بعدها إضافي)`
                        : `وردية ${SHIFT_PERIOD_LABELS[shift]} — الإضافي بعد ${settings.dailyWorkHours} ساعات`}
                    </span>
                  </div>
                  {checkInTime && checkOutTime && (
                    <button
                      type="button"
                      onClick={() => applyAutoTimeCalc(checkInTime, checkOutTime)}
                      className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1 whitespace-nowrap shrink-0"
                    >
                      <Calculator className="w-3.5 h-3.5" />
                      <span>احسب الآن</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="day-checkin"
                        className="text-[11px] font-semibold text-slate-600 dark:text-slate-400"
                      >
                        الدخول (يعد بالدقيقة)
                      </label>
                      <div className="flex items-center gap-2">
                        {checkInTime && (
                          <button
                            type="button"
                            onClick={() => {
                              setCheckInTime('');
                              setCalcHint(null);
                            }}
                            className="text-[11px] font-semibold text-slate-400 hover:text-rose-600"
                          >
                            مسح
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const now = getCurrentHHMM();
                            setCheckInTime(now);
                            if (checkOutTime) applyAutoTimeCalc(now, checkOutTime);
                          }}
                          className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400"
                        >
                          الآن
                        </button>
                      </div>
                    </div>
                    <ManualTimeInput
                      id="day-checkin"
                      value={checkInTime || effectiveDefaultStart}
                      stepMinutes={1}
                      ariaLabel="وقت الدخول"
                      onChangeValue={(inVal) => {
                        setCheckInTime(inVal);
                        if (inVal && checkOutTime) {
                          applyAutoTimeCalc(inVal, checkOutTime);
                        }
                      }}
                      containerClassName={`bg-white dark:bg-slate-900 ${
                        !checkInTime ? 'opacity-80' : ''
                      }`}
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="day-checkout"
                        className="text-[11px] font-semibold text-slate-600 dark:text-slate-400"
                      >
                        الخروج (يعد بالدقيقة)
                      </label>
                      <div className="flex items-center gap-2">
                        {checkOutTime && (
                          <button
                            type="button"
                            onClick={() => {
                              setCheckOutTime('');
                              setCalcHint(null);
                            }}
                            className="text-[11px] font-semibold text-slate-400 hover:text-rose-600"
                          >
                            مسح
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const now = getCurrentHHMM();
                            const inToUse = checkInTime || effectiveDefaultStart;
                            if (!checkInTime) setCheckInTime(inToUse);
                            setCheckOutTime(now);
                            applyAutoTimeCalc(inToUse, now);
                          }}
                          className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400"
                        >
                          الآن
                        </button>
                      </div>
                    </div>
                    <ManualTimeInput
                      id="day-checkout"
                      value={checkOutTime || effectiveDefaultEnd}
                      stepMinutes={1}
                      ariaLabel="وقت الخروج"
                      onChangeValue={(outVal) => {
                        setCheckOutTime(outVal);
                        if (outVal) {
                          const inToUse = checkInTime || effectiveDefaultStart;
                          if (!checkInTime) setCheckInTime(inToUse);
                          applyAutoTimeCalc(inToUse, outVal);
                        }
                      }}
                      containerClassName={`bg-white dark:bg-slate-900 ${
                        !checkOutTime ? 'opacity-80' : ''
                      }`}
                    />
                  </div>
                </div>

                {/* Quick Exit Options After Regular Work End (6:00 ص -> 8:30 ص etc.) */}
                <div className="space-y-1.5 pt-1">
                  <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    اختيارات سريعة للخروج بعد {formatTimeAr12h(regularEndHHMM)} (إضافي تلقائي):
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {postEndQuickOptions.map((opt) => {
                      const active = checkOutTime === opt.hhmm;
                      return (
                        <button
                          key={opt.hhmm}
                          type="button"
                          onClick={() => {
                            const inToUse = checkInTime || effectiveDefaultStart;
                            if (!checkInTime) setCheckInTime(inToUse);
                            setCheckOutTime(opt.hhmm);
                            applyAutoTimeCalc(inToUse, opt.hhmm);
                          }}
                          className={`min-h-[38px] px-2 py-1 rounded-xl border text-center flex flex-col items-center justify-center leading-tight tabular-nums transition-colors ${
                            active
                              ? 'bg-indigo-700 border-indigo-700 text-white'
                              : opt.isHighlight
                              ? 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-700 text-indigo-900 dark:text-indigo-200 hover:bg-indigo-100/70'
                              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-400'
                          }`}
                        >
                          <span className="text-[11px] font-mono font-bold">
                            {formatTimeAr12h(opt.hhmm)}
                          </span>
                          <span
                            className={`text-[10px] font-semibold ${
                              active
                                ? 'text-indigo-100'
                                : opt.extraMinutes === 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-indigo-700 dark:text-indigo-400'
                            }`}
                          >
                            {opt.extraMinutes === 0
                              ? 'طبيعي (0)'
                              : `+${formatHoursToHrMinAr(opt.extraMinutes / 60)}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {calcHint && (
                  <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {calcHint}
                  </p>
                )}

                <div className="flex items-center justify-between gap-2 pt-1">
                  <label
                    htmlFor="day-late-mins"
                    className="text-[11px] font-semibold text-slate-600 dark:text-slate-400"
                  >
                    دقائق التأخير الشخصي (اختياري · يعد بالدقيقة)
                  </label>
                  <ManualNumberInput
                    id="day-late-mins"
                    showStepper
                    integer
                    min={0}
                    max={480}
                    step={1}
                    emptyWhenZero
                    value={lateMinutes}
                    onChangeValue={setLateMinutes}
                    placeholder="0"
                    ariaLabel="دقائق التأخير"
                    containerClassName="w-36 bg-white dark:bg-slate-900"
                    className="text-center text-xs"
                  />
                </div>

                {/* Company Bus / Car Delay (تأخير سيارة) */}
                <div
                  className={`rounded-xl border p-3 space-y-2.5 transition-colors ${
                    isCarDelay
                      ? 'bg-sky-50/85 dark:bg-sky-950/35 border-sky-300 dark:border-sky-800'
                      : 'bg-white/80 dark:bg-slate-900/70 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Bus
                        className={`w-4 h-4 shrink-0 ${
                          isCarDelay
                            ? 'text-sky-700 dark:text-sky-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      />
                      <div>
                        <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                          تأخير سيارة
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          تأخير بعذر بسبب سيارة الشغل (معفي من خصم التأخير)
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const next = !isCarDelay;
                        setIsCarDelay(next);
                        if (!next) setCarDelayMinutes(0);
                      }}
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                        isCarDelay
                          ? 'bg-sky-700 hover:bg-sky-800 text-white'
                          : 'border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-sky-400'
                      }`}
                    >
                      {isCarDelay ? 'مفعّل ✓' : 'تسجيل تأخير سيارة'}
                    </button>
                  </div>

                  {isCarDelay && (
                    <div className="pt-2 border-t border-sky-200/80 dark:border-sky-800/60 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {[15, 30, 45, 60].map((mins) => (
                          <button
                            key={mins}
                            type="button"
                            onClick={() => setCarDelayMinutes(mins)}
                            className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-mono font-bold tabular-nums transition-colors ${
                              carDelayMinutes === mins
                                ? 'bg-sky-700 border-sky-700 text-white'
                                : 'bg-white dark:bg-slate-900 border-sky-200 dark:border-sky-800 text-sky-900 dark:text-sky-200 hover:border-sky-400'
                            }`}
                          >
                            {mins} د
                          </button>
                        ))}
                      </div>
                      <ManualNumberInput
                        id="day-car-delay-mins"
                        showStepper
                        integer
                        min={0}
                        max={240}
                        step={1}
                        emptyWhenZero
                        value={carDelayMinutes}
                        onChangeValue={setCarDelayMinutes}
                        placeholder="دقائق (اختياري)"
                        ariaLabel="دقائق تأخير السيارة"
                        containerClassName="w-36 bg-white dark:bg-slate-900"
                        className="text-center text-xs"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Work Permission (إذن صباحي / إذن مسائي) */}
              <div className="rounded-xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-900/50 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    إذن عمل (صباحي / مسائي)
                  </span>
                  <span className="text-[11px] text-amber-800 dark:text-amber-300 tabular-nums">
                    أول {formatCleanNum(settings.freePermissionHoursPerMonth ?? 4)} س/شهر مجاناً ثم
                    خصم من الإضافي
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                  {(
                    [
                      { id: 'none', label: 'بدون إذن' },
                      { id: 'morning', label: PERMISSION_TYPE_LABELS.morning },
                      { id: 'evening', label: PERMISSION_TYPE_LABELS.evening },
                    ] as Array<{ id: PermissionType | 'none'; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPermissionType(opt.id)}
                      className={`min-h-[38px] rounded-lg text-xs font-bold transition-colors ${
                        permissionType === opt.id
                          ? 'bg-amber-600 text-white'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {permissionType !== 'none' && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {QUICK_PERM_HOURS.map((h) => {
                      const active = Math.abs(permissionHours - h) < 0.001;
                      return (
                        <button
                          key={h}
                          type="button"
                          onClick={() => setPermissionHours(h)}
                          className={`min-h-[38px] min-w-[46px] px-2.5 rounded-xl border text-xs font-mono font-bold tabular-nums transition-colors ${
                            active
                              ? 'bg-amber-600 border-amber-600 text-white'
                              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {formatHoursToHrMinAr(h)}
                        </button>
                      );
                    })}
                    <ManualDurationInput
                      id="day-perm-hours"
                      hoursValue={permissionHours}
                      stepMinutes={1}
                      minMinutes={0}
                      maxMinutes={12 * 60}
                      onChangeHours={setPermissionHours}
                      ariaLabel="مدة الإذن"
                      containerClassName="w-44 bg-white dark:bg-slate-900"
                    />
                  </div>
                )}
              </div>

              {/* Overtime Quick Picker + 1-Minute Manual Counter */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="day-ot-hours"
                    className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5"
                  >
                    <Clock className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                    <span>ساعات الإضافي (أوفر تايم)</span>
                  </label>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    يعد بالدقيقة (س : د)
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {QUICK_OT_HOURS.map((h) => {
                    const active = Math.abs(overtimeHours - h) < 0.001;
                    return (
                      <button
                        key={h}
                        type="button"
                        onClick={() => setOvertimeHours(h)}
                        className={`min-h-[40px] min-w-[48px] px-3 rounded-xl border text-xs font-mono font-bold tabular-nums transition-colors ${
                          active
                            ? 'bg-emerald-700 border-emerald-700 text-white'
                            : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {h === 0 ? 'بدون' : `+${h} س`}
                      </button>
                    );
                  })}
                  <ManualDurationInput
                    id="day-ot-hours"
                    hoursValue={overtimeHours}
                    stepMinutes={1}
                    minMinutes={0}
                    maxMinutes={16 * 60}
                    onChangeHours={setOvertimeHours}
                    ariaLabel="ساعات الإضافي"
                    containerClassName="w-48"
                  />
                </div>
              </div>
            </>
          )}

          {/* Optional Daily Deduction */}
          <div className="space-y-1.5">
            <label
              htmlFor="day-deduction"
              className="block text-xs font-bold text-slate-700 dark:text-slate-300"
            >
              خصم / تأخير ({settings.currency})
            </label>
            <ManualNumberInput
              id="day-deduction"
              showStepper
              min={0}
              step={25}
              emptyWhenZero
              value={dailyDeduction}
              onChangeValue={setDailyDeduction}
              placeholder="0"
              ariaLabel="خصم اليوم"
            />
          </div>

          {/* Note */}
          <div className="space-y-1.5">
            <label
              htmlFor="day-note"
              className="block text-xs font-bold text-slate-700 dark:text-slate-300"
            >
              ملاحظة (اختياري)
            </label>
            <input
              id="day-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="مثلاً: سهرة تسليم / استئذان ساعة..."
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          {/* Offline Photo Attachment (ورقة إذن / روشتة / إيصال) */}
          <div className="rounded-xl bg-slate-50/80 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                <Paperclip className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                <span>إرفاق صورة لليوم (ورقة إذن / روشتة / إيصال)</span>
              </div>
              <button
                type="button"
                disabled={savingPhoto}
                onClick={() => photoInputRef.current?.click()}
                className="min-h-[34px] px-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5 whitespace-nowrap"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>
                  {savingPhoto
                    ? 'جاري الحفظ...'
                    : photoDataUrl
                    ? 'تغيير الصورة'
                    : 'اختيار / تصوير صورة'}
                </span>
              </button>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                onChange={handleSelectPhoto}
                className="hidden"
              />
            </div>

            {photoError && (
              <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                {photoError}
              </p>
            )}

            {photoDataUrl && (
              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setPhotoExpanded((v) => !v)}
                  className="shrink-0 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <img
                    src={photoDataUrl}
                    alt={photoName || 'مرفق اليوم'}
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 object-cover"
                  />
                </button>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                    {photoName || `مرفق-${dateIso}.jpg`}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPhotoExpanded((v) => !v)}
                      className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
                    >
                      {photoExpanded ? 'تصغير المعاينة' : 'تكبير الصورة'}
                    </button>
                    <a
                      href={photoDataUrl}
                      download={photoName || `مرفق-${dateIso}.jpg`}
                      className="text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:underline flex items-center gap-0.5"
                    >
                      <Download className="w-3 h-3" />
                      <span>تنزيل</span>
                    </a>
                    <button
                      type="button"
                      onClick={handleRemovePhoto}
                      className="text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:underline"
                    >
                      حذف الصورة
                    </button>
                  </div>
                </div>
              </div>
            )}

            {photoDataUrl && photoExpanded && (
              <div className="pt-2">
                <img
                  src={photoDataUrl}
                  alt={photoName || 'معاينة المرفق'}
                  referrerPolicy="no-referrer"
                  className="w-full max-h-80 object-contain rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
            )}
          </div>

          {/* Action Footer */}
          <div className="pt-2 flex items-center gap-2.5">
            <button
              type="submit"
              className="flex-1 min-h-[48px] px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors"
            >
              <Check className="w-4 h-4" />
              <span>حفظ اليوم</span>
            </button>

            {existingEntry && (
              <button
                type="button"
                onClick={() => {
                  onDelete(dateIso);
                  onClose();
                }}
                aria-label="مسح تسجيل اليوم"
                className="min-h-[48px] px-4 rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-rose-100 dark:hover:bg-rose-950/60 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                <span>مسح</span>
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
