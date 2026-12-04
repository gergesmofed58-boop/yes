import React, { useRef, useState } from 'react';
import { Check, Clock, Download, Lock, Palette, ShieldCheck, Unlock, Upload } from 'lucide-react';
import {
  ARABIC_MONTHS,
  ARABIC_WEEKDAYS,
  CURRENCY_OPTIONS,
  CustomHolidayItem,
  ExtraDayCalcMode,
  InsuranceMode,
  LATE_DEDUCTION_RULE_LABELS,
  LateDeductionRule,
  OvertimeCalcRule,
  SHIFT_PERIOD_LABELS,
  SalaryRaiseRecord,
  SalarySettings,
  ShiftPeriod,
  TatbeeqCalcMode,
  TaxMode,
  WorkSalaryState,
  getEffectiveTatbeeqCalcMode,
  getNormalizedQuarterlyBonus,
  getNormalizedShiftPresets,
  getQuarterlyBonusPayoutMonths,
  getRegularWorkEndTime,
  getWeeklyOffDays,
} from './types';
import {
  computeAutoEgyptianMonthlyTax,
  computeCompanyExtraAndSaharRates,
  formatCleanNum,
  formatMoney,
  getOfficialShiftSpanHours,
} from './calculations';
import { RemindersSection } from './RemindersSection';
import {
  formatTimeAr12h,
  getNormalizedReminders,
  minutesToHHMM,
  parseTimeToMinutes,
} from './reminderUtils';
import { ManualNumberInput } from './ManualNumberInput';
import { ManualTimeInput } from './ManualTimeInput';
import { SalaryHistorySection } from './SalaryHistorySection';
import { HolidaysSettingsSection } from './HolidaysSettingsSection';
import { RecoverySettingsPanel } from './RecoverySettingsPanel';
import { ensureRecoveryCodeExists } from './biometricAuth';
import { triggerMobileSafeDownload } from './mobileUtils';
import {
  ACCENT_OPTIONS,
  AppearancePrefs,
  FONT_SCALE_OPTIONS,
} from './themePrefs';

interface SettingsViewProps {
  settings: SalarySettings;
  fullState: WorkSalaryState;
  salaryHistory: SalaryRaiseRecord[];
  customHolidays: CustomHolidayItem[];
  appearance: AppearancePrefs;
  pinCode: string | null;
  onUpdateSettings: (patch: Partial<SalarySettings>) => void;
  onChangeAppearance: (next: AppearancePrefs) => void;
  onRecordSalaryRaise: (
    record: Omit<SalaryRaiseRecord, 'id'>,
    applyToCurrentSalary: boolean
  ) => void;
  onDeleteSalaryRaise: (id: string) => void;
  onAddCustomHoliday: (dateIso: string, name: string) => void;
  onDeleteCustomHoliday: (id: string) => void;
  onSetPin: (pin: string | null) => void;
  onLockNow: () => void;
  onTestReminder: () => void;
  onImportState: (imported: WorkSalaryState) => void;
  onResetAllData: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  fullState,
  salaryHistory,
  customHolidays,
  appearance,
  pinCode,
  onUpdateSettings,
  onChangeAppearance,
  onRecordSalaryRaise,
  onDeleteSalaryRaise,
  onAddCustomHoliday,
  onDeleteCustomHoliday,
  onSetPin,
  onLockNow,
  onTestReminder,
  onImportState,
  onResetAllData,
}) => {
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [pinDraft, setPinDraft] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [freshPinRecoveryCode, setFreshPinRecoveryCode] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const notify = (msg: string) => {
    setSavedNotice(msg);
    window.setTimeout(() => setSavedNotice(null), 2600);
  };

  const workingDays = Math.max(1, settings.workingDaysPerMonth || 26);
  const dailyHours = Math.max(1, settings.dailyWorkHours || 8);
  const previewDaily = settings.baseAmount / workingDays;
  const previewHourly = previewDaily / dailyHours;
  const previewOtHour =
    settings.customOvertimeHourRate > 0
      ? settings.customOvertimeHourRate
      : previewHourly * (settings.overtimeMultiplier || 1.5);
  const previewMonthlyBase = settings.baseAmount;
  const previewMonthlyIncentive = Math.max(0, settings.monthlyIncentive || 0);
  const previewMonthlyAllowances = Math.max(0, settings.otherAllowance || 0);
  const previewMonthlyGrossEst =
    previewMonthlyBase + previewMonthlyIncentive + previewMonthlyAllowances;
  const previewMonthlyInsuranceEst =
    (settings.insuranceMode ?? 'fixed') === 'percent'
      ? previewMonthlyBase * ((settings.insurancePercent ?? 11) / 100)
      : Math.max(0, settings.socialInsurance || 0);
  const previewAutoTax = computeAutoEgyptianMonthlyTax(
    previewMonthlyGrossEst,
    previewMonthlyInsuranceEst
  );
  const rem = getNormalizedReminders(settings.reminders);
  const shiftPresets = getNormalizedShiftPresets(settings);
  const lateRule: LateDeductionRule = settings.lateDeductionRule ?? 'none';
  const lateGrace = settings.lateGraceMinutes ?? 15;
  const overtimeRule: OvertimeCalcRule = settings.overtimeCalcRule ?? 'after_end_time';
  const regularEndHHMM = getRegularWorkEndTime(settings);
  const officialShiftSpan = getOfficialShiftSpanHours(rem.workStartTime, regularEndHHMM);
  const samplePlusTwoHalfEnd = minutesToHHMM(parseTimeToMinutes(regularEndHHMM) + 150);

  const updateShiftPreset = (
    period: ShiftPeriod,
    patch: Partial<{ startTime: string; endTime: string; allowance: number }>
  ) => {
    onUpdateSettings({
      shiftPresets: {
        ...shiftPresets,
        [period]: {
          ...shiftPresets[period],
          ...patch,
        },
      },
    });
  };

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(fullState, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    triggerMobileSafeDownload(
      blob,
      `نسخة-احتياطية-حضوري-${new Date().toISOString().slice(0, 10)}.json`
    );
    notify('تم تحميل النسخة الاحتياطية على جهازك بنجاح.');
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as WorkSalaryState;
        if (parsed && parsed.settings && parsed.months && Array.isArray(parsed.transactions)) {
          onImportState(parsed);
          notify('تم استعادة بيانات شغلك ومرتبك بنجاح.');
        } else {
          notify('الملف غير مطابق لتنسيق النسخة الاحتياطية.');
        }
      } catch {
        notify('تعذّر قراءة الملف. تأكد إنه ملف JSON صحيح.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      {/* Manual Work Schedule Reminders */}
      <RemindersSection
        reminders={getNormalizedReminders(settings.reminders)}
        onUpdateReminders={(next) => onUpdateSettings({ reminders: next })}
        onTestReminder={onTestReminder}
      />

      {/* Main Salary Mode & Profile */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
              إعدادات الشغل والمرتب
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              كل التعديلات بتتحفظ أوتوماتيك على جهازك وتتحدث فوراً في الحسابات
            </p>
          </div>
          {savedNotice && (
            <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
              <Check className="w-3.5 h-3.5" />
              <span>{savedNotice}</span>
            </span>
          )}
        </div>

        {/* Name / Job / Currency */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label
              htmlFor="emp-name"
              className="block text-xs font-bold text-slate-700 dark:text-slate-300"
            >
              اسمك (يظهر في كشف الواتساب)
            </label>
            <input
              id="emp-name"
              type="text"
              value={settings.employeeName}
              onChange={(e) => onUpdateSettings({ employeeName: e.target.value })}
              placeholder="مثلاً: محمد أحمد"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="emp-job"
              className="block text-xs font-bold text-slate-700 dark:text-slate-300"
            >
              المسمى الوظيفي (اختياري)
            </label>
            <input
              id="emp-job"
              type="text"
              value={settings.jobTitle}
              onChange={(e) => onUpdateSettings({ jobTitle: e.target.value })}
              placeholder="مثلاً: فني إنتاج / محاسب"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="emp-currency"
              className="block text-xs font-bold text-slate-700 dark:text-slate-300"
            >
              العملة (كتابة يدوية)
            </label>
            <input
              id="emp-currency"
              type="text"
              value={settings.currency}
              onChange={(e) => onUpdateSettings({ currency: e.target.value })}
              placeholder="مثلاً: ج.م / ر.س / $"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-slate-100"
            />
            <div className="flex flex-wrap items-center gap-1 pt-0.5">
              {CURRENCY_OPTIONS.map((c) => {
                const active = settings.currency === c.code;
                return (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => onUpdateSettings({ currency: c.code })}
                    className={`px-2 py-0.5 rounded-md border text-[11px] font-bold transition-colors ${
                      active
                        ? 'bg-emerald-700 border-emerald-700 text-white'
                        : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {c.code}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Core Monthly Salary Inputs — 100% Free Manual Entry + Side +/- Buttons */}
        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="space-y-1">
            <label
              htmlFor="base-amount"
              className="block text-xs font-bold text-slate-700 dark:text-slate-300"
            >
              المرتب الأساسي الشهري ({settings.currency})
            </label>
            <ManualNumberInput
              id="base-amount"
              showStepper
              min={0}
              step={100}
              value={settings.baseAmount}
              onChangeValue={(v) => onUpdateSettings({ baseAmount: v })}
              placeholder="اكتب المرتب الشهري يدوياً"
              ariaLabel="المرتب الأساسي الشهري"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="monthly-incentive"
              className="block text-xs font-bold text-emerald-700 dark:text-emerald-400"
            >
              الحافز الشهري (يُضاف مع المجموع)
            </label>
            <ManualNumberInput
              id="monthly-incentive"
              showStepper
              min={0}
              step={100}
              emptyWhenZero
              value={settings.monthlyIncentive ?? 0}
              onChangeValue={(v) => onUpdateSettings({ monthlyIncentive: v })}
              placeholder="مثلاً: 1000"
              ariaLabel="الحافز الشهري"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="work-days-month"
              className="block text-xs font-bold text-slate-700 dark:text-slate-300"
            >
              أيام العمل بالشهر (26 أو 30)
            </label>
            <ManualNumberInput
              id="work-days-month"
              showStepper
              integer
              min={1}
              max={31}
              step={1}
              value={settings.workingDaysPerMonth}
              onChangeValue={(v) => onUpdateSettings({ workingDaysPerMonth: v })}
              placeholder="26"
              ariaLabel="أيام العمل بالشهر"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="daily-hours"
              className="block text-xs font-bold text-slate-700 dark:text-slate-300"
            >
              ساعات العمل اليومية
            </label>
            <ManualNumberInput
              id="daily-hours"
              showStepper
              min={1}
              max={24}
              step={1}
              value={settings.dailyWorkHours}
              onChangeValue={(v) => onUpdateSettings({ dailyWorkHours: v })}
              placeholder="8"
              ariaLabel="ساعات العمل اليومية"
            />
          </div>
        </div>

        {/* Multi-Select Weekly Rest Days Picker (e.g. Friday + Saturday) */}
        {(() => {
          const selectedOffDays = getWeeklyOffDays(settings);
          const setOffDays = (nextDays: number[]) => {
            const clean = Array.from(new Set(nextDays)).sort((a, b) => a - b);
            onUpdateSettings({
              weeklyOffDays: clean,
              weeklyOffDay: clean[0] ?? 5,
            });
          };
          const toggleOffDay = (idx: number) => {
            if (selectedOffDays.includes(idx)) {
              setOffDays(selectedOffDays.filter((d) => d !== idx));
            } else {
              setOffDays([...selectedOffDays, idx]);
            }
          };
          const selectedNames =
            selectedOffDays.length > 0
              ? selectedOffDays.map((d) => ARABIC_WEEKDAYS[d]).join(' و')
              : 'بدون أيام راحة محددة';
          return (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  أيام الراحة الأسبوعية (تقدر تختار يوم واحد أو أكتر)
                </span>
                <div className="flex flex-wrap items-center gap-1">
                  {[
                    { label: 'الجمعة فقط', days: [5] },
                    { label: 'الجمعة والسبت', days: [5, 6] },
                    { label: 'الخميس والجمعة', days: [4, 5] },
                    { label: 'الأحد فقط', days: [0] },
                  ].map((preset) => {
                    const isSame =
                      preset.days.length === selectedOffDays.length &&
                      preset.days.every((d) => selectedOffDays.includes(d));
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setOffDays(preset.days)}
                        className={`px-2 py-1 rounded-lg border text-[11px] font-bold transition-colors ${
                          isSame
                            ? 'bg-emerald-700 border-emerald-700 text-white'
                            : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-400'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                {ARABIC_WEEKDAYS.map((dayName, idx) => {
                  const active = selectedOffDays.includes(idx);
                  return (
                    <button
                      key={dayName}
                      type="button"
                      onClick={() => toggleOffDay(idx)}
                      className={`min-h-[38px] px-2 rounded-xl border text-xs font-bold transition-colors ${
                        active
                          ? 'bg-emerald-700 border-emerald-700 text-white'
                          : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {dayName}
                    </button>
                  );
                })}
              </div>

              {(() => {
                const rates = computeCompanyExtraAndSaharRates(settings);
                return (
                  <p className="text-[11px] text-emerald-800 dark:text-emerald-300 font-semibold tabular-nums">
                    المختار: {selectedNames} — لو سجّلت حضور في أي يوم منهم بيتحسب تلقائياً إضافي (
                    {rates.extraDayCalcMode === 'base_divisor'
                      ? `الأساسي ÷ ${formatCleanNum(rates.extraDayBaseDivisor)} = ${formatMoney(
                          rates.extraDayRate,
                          settings.currency
                        )}`
                      : `${formatCleanNum(settings.extraDayMultiplier)}x = ${formatMoney(
                          rates.extraDayRate,
                          settings.currency
                        )}`}
                    ).
                  </p>
                );
              })()}
            </div>
          );
        })()}

        {/* Quarterly Bonus (منحة كل 3 شهور — نصف شهر على الأساسي) */}
        {(() => {
          const qCfg = getNormalizedQuarterlyBonus(settings);
          const qPayoutMonths = getQuarterlyBonusPayoutMonths(settings);
          const qAmount = Math.round(Math.max(0, settings.baseAmount || 0) * qCfg.monthsRatio * 100) / 100;
          const qAnnualCount = qPayoutMonths.length;
          const qAnnualTotal = Math.round(qAmount * qAnnualCount * 100) / 100;
          const schedulePresets = [
            { startMonth: 3, label: 'مارس · يونيو · سبتمبر · ديسمبر (3، 6، 9، 12)' },
            { startMonth: 1, label: 'يناير · أبريل · يوليو · أكتوبر (1، 4، 7، 10)' },
            { startMonth: 2, label: 'فبراير · مايو · أغسطس · نوفمبر (2، 5، 8، 11)' },
          ];

          return (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
                    منحة كل {qCfg.intervalMonths} شهور (نصف شهر على الأساسي)
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    تُضاف تلقائياً في كشف المرتب كل {qCfg.intervalMonths} شهور بقيمة{' '}
                    {qCfg.monthsRatio === 0.5
                      ? 'نصف شهر'
                      : `${formatCleanNum(qCfg.monthsRatio)} شهر`}{' '}
                    من المرتب الأساسي
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onUpdateSettings({ quarterlyBonusEnabled: !qCfg.enabled })}
                  className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
                    qCfg.enabled
                      ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                      : 'border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {qCfg.enabled ? 'مفعّلة ✓' : 'غير مفعّلة (اضغط للتفعيل)'}
                </button>
              </div>

              {qCfg.enabled && (
                <div className="rounded-xl bg-emerald-50/55 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-900/60 p-3.5 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                        قيمة المنحة (عدد الشهور على الأساسي)
                      </label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {[
                          { ratio: 0.25, label: 'ربع شهر (0.25)' },
                          { ratio: 0.5, label: 'نصف شهر (0.5)' },
                          { ratio: 1, label: 'شهر كامل (1)' },
                        ].map((opt) => (
                          <button
                            key={opt.ratio}
                            type="button"
                            onClick={() => onUpdateSettings({ quarterlyBonusMonthsRatio: opt.ratio })}
                            className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-bold transition-colors ${
                              Math.abs(qCfg.monthsRatio - opt.ratio) < 0.001
                                ? 'bg-emerald-700 border-emerald-700 text-white'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-400'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                        <ManualNumberInput
                          showStepper
                          min={0.1}
                          max={6}
                          step={0.25}
                          value={qCfg.monthsRatio}
                          onChangeValue={(v) =>
                            onUpdateSettings({ quarterlyBonusMonthsRatio: Math.max(0.1, v) })
                          }
                          ariaLabel="نسبة المنحة من الأساسي"
                          containerClassName="w-32 bg-white dark:bg-slate-900"
                          className="text-center text-xs"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                        تتكرر كل كام شهر؟
                      </label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {[3, 4, 6].map((iv) => (
                          <button
                            key={iv}
                            type="button"
                            onClick={() => onUpdateSettings({ quarterlyBonusIntervalMonths: iv })}
                            className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-bold transition-colors ${
                              qCfg.intervalMonths === iv
                                ? 'bg-emerald-700 border-emerald-700 text-white'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-400'
                            }`}
                          >
                            كل {iv} شهور
                          </button>
                        ))}
                        <ManualNumberInput
                          showStepper
                          integer
                          min={1}
                          max={12}
                          step={1}
                          value={qCfg.intervalMonths}
                          onChangeValue={(v) =>
                            onUpdateSettings({
                              quarterlyBonusIntervalMonths: Math.max(1, Math.min(12, Math.round(v))),
                            })
                          }
                          ariaLabel="عدد شهور تكرار المنحة"
                          containerClassName="w-28 bg-white dark:bg-slate-900"
                          className="text-center text-xs"
                        />
                      </div>
                    </div>
                  </div>

                  {qCfg.intervalMonths === 3 && (
                    <div className="space-y-1.5">
                      <span className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                        مواعيد صرف المنحة خلال السنة:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {schedulePresets.map((p) => {
                          const active = (qCfg.startMonth % 3) === (p.startMonth % 3);
                          return (
                            <button
                              key={p.startMonth}
                              type="button"
                              onClick={() =>
                                onUpdateSettings({ quarterlyBonusStartMonth: p.startMonth })
                              }
                              className={`min-h-[36px] px-3 rounded-xl border text-xs font-bold transition-colors ${
                                active
                                  ? 'bg-emerald-700 border-emerald-700 text-white'
                                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-400'
                              }`}
                            >
                              {p.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <p className="text-xs font-semibold text-emerald-900 dark:text-emerald-200 tabular-nums">
                    قيمة الصرف الواحدة: {formatMoney(settings.baseAmount, settings.currency)} ×{' '}
                    {formatCleanNum(qCfg.monthsRatio)} ={' '}
                    <strong className="font-mono">{formatMoney(qAmount, settings.currency)}</strong>{' '}
                    · تُصرف في ({qPayoutMonths.map((m) => ARABIC_MONTHS[m - 1]).join('، ')}) ·
                    الإجمالي السنوي:{' '}
                    <strong className="font-mono">
                      {formatMoney(qAnnualTotal, settings.currency)}
                    </strong>
                  </p>
                </div>
              )}
            </div>
          );
        })()}

        {/* Payroll Cycle, Payday, Free Permission Hours & Annual Leave Quotas */}
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="space-y-1">
              <label
                htmlFor="cycle-start-day"
                className="block text-xs font-bold text-slate-700 dark:text-slate-300"
              >
                بداية دورة المرتب (1–28)
              </label>
              <ManualNumberInput
                id="cycle-start-day"
                showStepper
                integer
                min={1}
                max={28}
                step={1}
                value={settings.cycleStartDay ?? 1}
                onChangeValue={(v) => onUpdateSettings({ cycleStartDay: v })}
                placeholder="1"
                ariaLabel="بداية دورة المرتب"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="payday-day"
                className="block text-xs font-bold text-slate-700 dark:text-slate-300"
              >
                يوم القبض بالشهر (1–31)
              </label>
              <ManualNumberInput
                id="payday-day"
                showStepper
                integer
                min={1}
                max={31}
                step={1}
                value={settings.paydayDayOfMonth ?? 1}
                onChangeValue={(v) => onUpdateSettings({ paydayDayOfMonth: v })}
                placeholder="1"
                ariaLabel="يوم القبض بالشهر"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="free-permission-hours"
                className="block text-xs font-bold text-slate-700 dark:text-slate-300"
              >
                أذونات مجانية/شهر (ساعة)
              </label>
              <ManualNumberInput
                id="free-permission-hours"
                showStepper
                min={0}
                max={48}
                step={1}
                value={settings.freePermissionHoursPerMonth ?? 4}
                onChangeValue={(v) => onUpdateSettings({ freePermissionHoursPerMonth: v })}
                placeholder="4"
                ariaLabel="ساعات الأذونات المجانية"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="annual-leave-quota"
                className="block text-xs font-bold text-slate-700 dark:text-slate-300"
              >
                رصيد الإجازات السنوية
              </label>
              <ManualNumberInput
                id="annual-leave-quota"
                showStepper
                integer
                min={0}
                max={90}
                step={1}
                value={settings.annualLeaveQuota ?? 21}
                onChangeValue={(v) => onUpdateSettings({ annualLeaveQuota: v })}
                placeholder="21"
                ariaLabel="رصيد الإجازات السنوية"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="casual-leave-quota"
                className="block text-xs font-bold text-slate-700 dark:text-slate-300"
              >
                رصيد الإجازات العارضة
              </label>
              <ManualNumberInput
                id="casual-leave-quota"
                showStepper
                integer
                min={0}
                max={30}
                step={1}
                value={settings.casualLeaveQuota ?? 6}
                onChangeValue={(v) => onUpdateSettings({ casualLeaveQuota: v })}
                placeholder="6"
                ariaLabel="رصيد الإجازات العارضة"
              />
            </div>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {(settings.cycleStartDay ?? 1) === 1
              ? `دورة المرتب: شهر ميلادي عادي · الأذونات المجانية: أول ${formatCleanNum(
                  settings.freePermissionHoursPerMonth ?? 4
                )} ساعات شهرياً مجاناً، وأي زيادة بعدها تتخصم تلقائياً من الإضافي.`
              : `دورة المرتب المخصّصة: من يوم ${settings.cycleStartDay} الشهر السابق حتى يوم ${
                  (settings.cycleStartDay ?? 1) - 1
                } الحالي · أول ${formatCleanNum(
                  settings.freePermissionHoursPerMonth ?? 4
                )} ساعات أذونات مجاناً ثم الخصم من الإضافي.`}
          </p>
        </div>

        {/* Official Work Start / End Schedule & Auto Overtime Rule */}
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
              <Clock className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <span>مواعيد العمل الرسمية وحساب الإضافي التلقائي</span>
            </div>
            <span className="text-xs font-mono font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
              مدة الدوام: {formatCleanNum(officialShiftSpan)} ساعة ({formatTimeAr12h(rem.workStartTime)}{' '}
              – {formatTimeAr12h(regularEndHHMM)})
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
            <div className="space-y-1">
              <label
                htmlFor="official-start-time"
                className="block text-xs font-bold text-slate-700 dark:text-slate-300"
              >
                بداية الشغل الرسمية (مثلاً 10 م)
              </label>
              <ManualTimeInput
                id="official-start-time"
                value={rem.workStartTime}
                stepMinutes={1}
                ariaLabel="بداية الشغل الرسمية"
                onChangeValue={(nextHHMM) =>
                  onUpdateSettings({
                    reminders: { ...rem, workStartTime: nextHHMM },
                  })
                }
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="official-end-time"
                className="block text-xs font-bold text-slate-700 dark:text-slate-300"
              >
                آخر العمل الطبيعي / بداية الإضافي (افتراضي 6 ص)
              </label>
              <ManualTimeInput
                id="official-end-time"
                value={regularEndHHMM}
                stepMinutes={1}
                ariaLabel="آخر ساعات العمل الطبيعي"
                onChangeValue={(nextHHMM) =>
                  onUpdateSettings({
                    regularWorkEndTime: nextHHMM,
                    reminders: { ...rem, workEndTime: nextHHMM },
                  })
                }
              />
            </div>

            <div className="sm:col-span-2 space-y-1">
              <span className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                قاعدة حساب الإضافي تلقائياً
              </span>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-950">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ overtimeCalcRule: 'after_end_time' })}
                  className={`min-h-[38px] px-2.5 rounded-lg text-xs font-bold transition-colors ${
                    overtimeRule === 'after_end_time'
                      ? 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  بعد نهاية العمل الطبيعي ({formatTimeAr12h(regularEndHHMM)})
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ overtimeCalcRule: 'after_daily_hours' })}
                  className={`min-h-[38px] px-2.5 rounded-lg text-xs font-bold transition-colors ${
                    overtimeRule === 'after_daily_hours'
                      ? 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  الزيادة عن {formatCleanNum(dailyHours)} ساعات عمل
                </button>
              </div>
            </div>
          </div>

          <p className="text-[11px] text-emerald-800 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/60 rounded-xl px-3 py-2 tabular-nums">
            {overtimeRule === 'after_end_time' ? (
              <>
                آخر ساعات العمل الطبيعي الساعة <strong>{formatTimeAr12h(regularEndHHMM)}</strong>{' '}
                وأي وقت بعدها يتحسب إضافي لوحده — مثلاً من{' '}
                <strong>{formatTimeAr12h(regularEndHHMM)}</strong> إلى{' '}
                <strong>{formatTimeAr12h(samplePlusTwoHalfEnd)}</strong> يتحسبلك تلقائياً{' '}
                <strong>+2 س 30 د إضافي</strong> (+
                {formatMoney(previewOtHour * 2.5, settings.currency)}).
              </>
            ) : (
              <>
                أي ساعات زيادة عن <strong>{formatCleanNum(dailyHours)} ساعات</strong> في اليوم تتحسب
                إضافي لوحدها — مثلاً شغل من <strong>{formatTimeAr12h(rem.workStartTime)}</strong>{' '}
                إلى <strong>{formatTimeAr12h(regularEndHHMM)}</strong> ({formatCleanNum(officialShiftSpan)}{' '}
                س) ={' '}
                <strong>
                  +{formatCleanNum(Math.max(0, officialShiftSpan - dailyHours))} ساعة إضافي
                </strong>{' '}
                (+{formatMoney(previewOtHour * Math.max(0, officialShiftSpan - dailyHours), settings.currency)}).
              </>
            )}
          </p>
        </div>

        {/* Variable Shifts Presets (Morning / Evening / Night) */}
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
              نظام الورديات المتغيرة (مواعيد الورديات وبدل الليلي)
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              اظبط مواعيد الوردية الصباحية والليلية هنا، وحدد بدل الوردية الليلية لو شغلك بيصرف
              بدل ليل
            </p>
          </div>

          <div className="space-y-2.5">
            {(['morning', 'night'] as ShiftPeriod[]).map((period) => {
              const preset = shiftPresets[period];
              const isMorning = period === 'morning';
              return (
                <div
                  key={period}
                  className="rounded-xl bg-slate-50/70 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 p-3 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
                >
                  <div className="sm:col-span-2 flex items-center min-h-[42px]">
                    <span className="text-xs sm:text-sm font-bold text-emerald-800 dark:text-emerald-300">
                      وردية {SHIFT_PERIOD_LABELS[period]}
                    </span>
                  </div>
                  <div className={isMorning ? 'sm:col-span-5 space-y-1' : 'sm:col-span-3 space-y-1'}>
                    <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      بداية الوردية
                    </span>
                    <ManualTimeInput
                      value={preset.startTime}
                      stepMinutes={1}
                      ariaLabel={`بداية وردية ${SHIFT_PERIOD_LABELS[period]}`}
                      onChangeValue={(v) => updateShiftPreset(period, { startTime: v })}
                      containerClassName="bg-white dark:bg-slate-900"
                    />
                  </div>
                  <div className={isMorning ? 'sm:col-span-5 space-y-1' : 'sm:col-span-3 space-y-1'}>
                    <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      نهاية الوردية
                    </span>
                    <ManualTimeInput
                      value={preset.endTime}
                      stepMinutes={1}
                      ariaLabel={`نهاية وردية ${SHIFT_PERIOD_LABELS[period]}`}
                      onChangeValue={(v) => updateShiftPreset(period, { endTime: v })}
                      containerClassName="bg-white dark:bg-slate-900"
                    />
                  </div>
                  {!isMorning && (
                    <div className="sm:col-span-4 space-y-1">
                      <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        بدل الوردية الليلية/يوم ({settings.currency})
                      </span>
                      <ManualNumberInput
                        showStepper
                        min={0}
                        step={10}
                        emptyWhenZero
                        value={preset.allowance}
                        onChangeValue={(v) => updateShiftPreset(period, { allowance: v })}
                        placeholder="0"
                        ariaLabel="بدل الوردية الليلية"
                        containerClassName="bg-white dark:bg-slate-900"
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Tatbeeq Work Rule Settings */}
          {(() => {
            const activeTatbeeqMode = getEffectiveTatbeeqCalcMode(settings);
            return (
              <div className="rounded-xl bg-violet-50/50 dark:bg-violet-950/20 border border-violet-200/80 dark:border-violet-900/50 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
                      نظام «التطبيق» في العمل
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      الافتراضي: يوم عادي والانصراف الساعة 1:00 م بإذن 4 ساعات (قابل للتقليل لأقل من
                      4 ساعات)
                    </p>
                  </div>
                  <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    {(
                      [
                        { id: 'normal_day', label: 'يوم عادي + إذن' },
                        { id: 'multiplier', label: 'مضاعف يوم' },
                        { id: 'fixed', label: 'مبلغ ثابت' },
                      ] as Array<{ id: TatbeeqCalcMode; label: string }>
                    ).map((mode) => {
                      const active = activeTatbeeqMode === mode.id;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => onUpdateSettings({ tatbeeqCalcMode: mode.id })}
                          className={`min-h-[34px] px-3 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                            active
                              ? 'bg-violet-700 text-white'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {mode.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {activeTatbeeqMode === 'normal_day' ? (
                  <p className="text-xs text-violet-900 dark:text-violet-200 bg-white/75 dark:bg-slate-900/70 border border-violet-200/70 dark:border-violet-800/60 rounded-xl px-3 py-2">
                    في يوم التطبيق بيتحسب <strong>يوم عمل عادي</strong> (بدون أجر يوم زيادة)،
                    والانصراف التلقائي <strong>الساعة 1:00 م</strong> مع <strong>إذن 4 ساعات</strong>{' '}
                    — وتقدر تتحكم في مدة الإذن وتقلله لأقل من 4 ساعات يدوياً بالدقيقة عند التسجيل.
                  </p>
                ) : activeTatbeeqMode === 'multiplier' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                    <div className="space-y-1">
                      <label
                        htmlFor="tatbeeq-mult"
                        className="block text-xs font-bold text-slate-700 dark:text-slate-300"
                      >
                        عدد الأيام الإضافية لكل تطبيق (مثلاً 1 = يوم زيادة / 1.5 = يوم ونص)
                      </label>
                      <ManualNumberInput
                        id="tatbeeq-mult"
                        showStepper
                        min={0}
                        max={4}
                        step={0.25}
                        value={settings.tatbeeqDayMultiplier ?? 1}
                        onChangeValue={(v) => onUpdateSettings({ tatbeeqDayMultiplier: v })}
                        placeholder="1"
                        ariaLabel="مضاعف يوم التطبيق"
                        containerClassName="bg-white dark:bg-slate-900"
                      />
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 pb-2 tabular-nums">
                      قيمة التطبيق الواحد:{' '}
                      <strong className="font-mono text-violet-700 dark:text-violet-300">
                        +{formatMoney(previewDaily * (settings.tatbeeqDayMultiplier ?? 1), settings.currency)}
                      </strong>
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                    <div className="space-y-1">
                      <label
                        htmlFor="tatbeeq-fixed"
                        className="block text-xs font-bold text-slate-700 dark:text-slate-300"
                      >
                        مبلغ التطبيق الثابت ({settings.currency})
                      </label>
                      <ManualNumberInput
                        id="tatbeeq-fixed"
                        showStepper
                        min={0}
                        step={25}
                        emptyWhenZero
                        value={settings.tatbeeqFixedAmount ?? 0}
                        onChangeValue={(v) => onUpdateSettings({ tatbeeqFixedAmount: v })}
                        placeholder="مثلاً: 250"
                        ariaLabel="مبلغ التطبيق الثابت"
                        containerClassName="bg-white dark:bg-slate-900"
                      />
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 pb-2 tabular-nums">
                      يُضاف لكل يوم تطبيق:{' '}
                      <strong className="font-mono text-violet-700 dark:text-violet-300">
                        +{formatMoney(settings.tatbeeqFixedAmount ?? 0, settings.currency)}
                      </strong>
                    </p>
                  </div>
                )}
              </div>
            );
          })()}
        </div>

        {/* Live Calculated Preview */}
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
          {previewMonthlyIncentive > 0 && (
            <>
              <span>
                الأساسي + الحافز:{' '}
                <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                  {formatMoney(previewMonthlyBase + previewMonthlyIncentive, settings.currency)}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
            </>
          )}
          <span>
            قيمة اليوم:{' '}
            <strong className="font-mono text-slate-900 dark:text-slate-100">
              {formatMoney(previewDaily, settings.currency)}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            قيمة الساعة العادية:{' '}
            <strong className="font-mono text-slate-900 dark:text-slate-100">
              {formatMoney(previewHourly, settings.currency)}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            قيمة ساعة الإضافي:{' '}
            <strong className="font-mono text-emerald-700 dark:text-emerald-400">
              {formatMoney(previewOtHour, settings.currency)}
            </strong>
          </span>
        </div>
      </section>

      {/* Overtime, Extra Day & Absence Multipliers */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6 space-y-4">
        <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
          قواعد الإضافي والغياب والبدلات الثابتة
        </h2>

        {/* Company Saturday/Friday (Base/15) & Sahar (Base/210 × 3.5 & × 7) Formula Card */}
        {(() => {
          const rates = computeCompanyExtraAndSaharRates(settings);
          return (
            <div className="rounded-xl bg-indigo-50/60 dark:bg-indigo-950/25 border border-indigo-200 dark:border-indigo-800/70 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs sm:text-sm font-bold text-indigo-950 dark:text-indigo-100">
                    نظام حساب يوم السبت / الجمعة والسهر (لـ 7 ولـ 10)
                  </h3>
                  <p className="text-[11px] text-indigo-800/80 dark:text-indigo-300/80 mt-0.5">
                    مضبوط تلقائياً على نظامك: السبت والجمعة = الأساسي ÷ 15 · سهر لـ 7 = الأساسي ÷
                    210 × 3.5 · سهر لـ 10 = الأساسي ÷ 210 × 7
                  </p>
                </div>

                <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800">
                  {(
                    [
                      { id: 'base_divisor', label: 'الأساسي ÷ 15' },
                      { id: 'multiplier', label: 'مضاعف اليوم' },
                    ] as Array<{ id: ExtraDayCalcMode; label: string }>
                  ).map((mOpt) => {
                    const active = rates.extraDayCalcMode === mOpt.id;
                    return (
                      <button
                        key={mOpt.id}
                        type="button"
                        onClick={() => onUpdateSettings({ extraDayCalcMode: mOpt.id })}
                        className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-bold whitespace-nowrap transition-colors ${
                          active
                            ? 'bg-indigo-700 text-white'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {mOpt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {rates.extraDayCalcMode === 'base_divisor' ? (
                  <div className="space-y-1">
                    <label
                      htmlFor="extra-day-divisor"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300"
                    >
                      السبت / الجمعة: الأساسي ÷
                    </label>
                    <ManualNumberInput
                      id="extra-day-divisor"
                      showStepper
                      min={1}
                      max={60}
                      step={1}
                      value={settings.extraDayBaseDivisor ?? 15}
                      onChangeValue={(v) => onUpdateSettings({ extraDayBaseDivisor: v })}
                      placeholder="15"
                      ariaLabel="مقسوم الأساسي ليوم السبت والجمعة"
                      containerClassName="bg-white dark:bg-slate-900"
                    />
                  </div>
                ) : (
                  <div className="space-y-1">
                    <label
                      htmlFor="extra-day-mult"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300"
                    >
                      أجر يوم السبت / الجمعة (مضاعف)
                    </label>
                    <ManualNumberInput
                      id="extra-day-mult"
                      showStepper
                      min={1}
                      max={4}
                      step={0.5}
                      value={settings.extraDayMultiplier}
                      onChangeValue={(v) => onUpdateSettings({ extraDayMultiplier: v })}
                      placeholder="2"
                      ariaLabel="أجر يوم العطلة"
                      containerClassName="bg-white dark:bg-slate-900"
                    />
                  </div>
                )}

                <div className="space-y-1">
                  <label
                    htmlFor="sahar-divisor"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300"
                  >
                    السهر: الأساسي ÷
                  </label>
                  <ManualNumberInput
                    id="sahar-divisor"
                    showStepper
                    min={1}
                    max={500}
                    step={10}
                    value={settings.saharBaseDivisor ?? 210}
                    onChangeValue={(v) => onUpdateSettings({ saharBaseDivisor: v })}
                    placeholder="210"
                    ariaLabel="مقسوم الأساسي للسهر"
                    containerClassName="bg-white dark:bg-slate-900"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="sahar-7-mult"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300"
                  >
                    معامل سهر للساعة 7 (×)
                  </label>
                  <ManualNumberInput
                    id="sahar-7-mult"
                    showStepper
                    min={0.5}
                    max={24}
                    step={0.5}
                    value={settings.saharUntil7Multiplier ?? 3.5}
                    onChangeValue={(v) => onUpdateSettings({ saharUntil7Multiplier: v })}
                    placeholder="3.5"
                    ariaLabel="معامل سهر للساعة 7"
                    containerClassName="bg-white dark:bg-slate-900"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="sahar-10-mult"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300"
                  >
                    معامل سهر للساعة 10 (×)
                  </label>
                  <ManualNumberInput
                    id="sahar-10-mult"
                    showStepper
                    min={0.5}
                    max={24}
                    step={0.5}
                    value={settings.saharUntil10Multiplier ?? 7}
                    onChangeValue={(v) => onUpdateSettings({ saharUntil10Multiplier: v })}
                    placeholder="7"
                    ariaLabel="معامل سهر للساعة 10"
                    containerClassName="bg-white dark:bg-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs tabular-nums">
                <div className="rounded-lg bg-white/90 dark:bg-slate-900/90 border border-indigo-200/70 dark:border-indigo-800/70 px-3 py-2 flex items-center justify-between gap-2">
                  <span className="text-slate-600 dark:text-slate-300 font-semibold">
                    يوم سبت / جمعة:
                  </span>
                  <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                    {formatMoney(rates.extraDayRate, settings.currency)}
                  </strong>
                </div>
                <div className="rounded-lg bg-white/90 dark:bg-slate-900/90 border border-indigo-200/70 dark:border-indigo-800/70 px-3 py-2 flex items-center justify-between gap-2">
                  <span className="text-slate-600 dark:text-slate-300 font-semibold">
                    سهر للساعة 7:
                  </span>
                  <strong className="font-mono text-indigo-700 dark:text-indigo-400">
                    {formatMoney(rates.sahar7Rate, settings.currency)}
                  </strong>
                </div>
                <div className="rounded-lg bg-white/90 dark:bg-slate-900/90 border border-indigo-200/70 dark:border-indigo-800/70 px-3 py-2 flex items-center justify-between gap-2">
                  <span className="text-slate-600 dark:text-slate-300 font-semibold">
                    سهر للساعة 10:
                  </span>
                  <strong className="font-mono text-indigo-700 dark:text-indigo-400">
                    {formatMoney(rates.sahar10Rate, settings.currency)}
                  </strong>
                </div>
              </div>
            </div>
          );
        })()}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label
              htmlFor="ot-mult"
              className="block text-xs font-bold text-slate-700 dark:text-slate-300"
            >
              معامل ساعة الإضافي العادية (مثلاً 1.5)
            </label>
            <ManualNumberInput
              id="ot-mult"
              showStepper
              min={0.5}
              max={5}
              step={0.25}
              value={settings.overtimeMultiplier}
              onChangeValue={(v) => onUpdateSettings({ overtimeMultiplier: v })}
              placeholder="1.5"
              ariaLabel="معامل ساعة الإضافي"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="ot-custom"
              className="block text-xs font-bold text-slate-700 dark:text-slate-300"
            >
              أو سعر ساعة إضافي ثابت (0 = تلقائي)
            </label>
            <ManualNumberInput
              id="ot-custom"
              showStepper
              min={0}
              step={5}
              emptyWhenZero
              value={settings.customOvertimeHourRate}
              onChangeValue={(v) => onUpdateSettings({ customOvertimeHourRate: v })}
              placeholder="0 (تلقائي)"
              ariaLabel="سعر ساعة إضافي ثابت"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="absence-mult"
              className="block text-xs font-bold text-slate-700 dark:text-slate-300"
            >
              خصم يوم الغياب (1 = يوم / 2 = يومين)
            </label>
            <ManualNumberInput
              id="absence-mult"
              showStepper
              min={0}
              max={3}
              step={0.5}
              value={settings.absencePenaltyMultiplier}
              onChangeValue={(v) => onUpdateSettings({ absencePenaltyMultiplier: v })}
              placeholder="1"
              ariaLabel="خصم يوم الغياب"
            />
          </div>
        </div>

        {/* Allowances & Other Fixed Deduction */}
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label
              htmlFor="alw-other"
              className="block text-xs font-semibold text-slate-600 dark:text-slate-400"
            >
              بدلات أخرى ({settings.currency})
            </label>
            <ManualNumberInput
              id="alw-other"
              showStepper
              min={0}
              step={50}
              emptyWhenZero
              value={settings.otherAllowance}
              onChangeValue={(v) => onUpdateSettings({ otherAllowance: v })}
              placeholder="0"
              ariaLabel="بدلات أخرى"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="ded-other"
              className="block text-xs font-semibold text-rose-600 dark:text-rose-400"
            >
              استقطاع ثابت آخر ({settings.currency})
            </label>
            <ManualNumberInput
              id="ded-other"
              showStepper
              min={0}
              step={50}
              emptyWhenZero
              value={settings.otherFixedDeduction}
              onChangeValue={(v) => onUpdateSettings({ otherFixedDeduction: v })}
              placeholder="0"
              ariaLabel="استقطاع ثابت آخر"
            />
          </div>
        </div>

        {/* Automatic Late Deduction Policy */}
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
              لائحة خصم التأخير التلقائي
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              حدد فترة السماح اليومية، وأي تأخير يزيد عنها يتخصم تلقائياً حسب لائحة شركتك
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
            <div className="lg:col-span-4 space-y-1">
              <label
                htmlFor="late-grace-mins"
                className="block text-xs font-bold text-slate-700 dark:text-slate-300"
              >
                فترة السماح اليومية (دقيقة)
              </label>
              <ManualNumberInput
                id="late-grace-mins"
                showStepper
                integer
                min={0}
                max={180}
                step={1}
                value={lateGrace}
                onChangeValue={(v) => onUpdateSettings({ lateGraceMinutes: v })}
                placeholder="15"
                ariaLabel="فترة السماح اليومية"
              />
            </div>

            <div className="lg:col-span-8 space-y-1">
              <span className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                طريقة الخصم بعد انتهاء فترة السماح
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-950">
                {(['none', 'per_minute', 'quarter_day', 'half_day'] as LateDeductionRule[]).map(
                  (rule) => (
                    <button
                      key={rule}
                      type="button"
                      onClick={() => onUpdateSettings({ lateDeductionRule: rule })}
                      className={`min-h-[38px] px-2 rounded-lg text-[11px] font-bold transition-colors ${
                        lateRule === rule
                          ? 'bg-white dark:bg-slate-800 text-rose-700 dark:text-rose-300 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {LATE_DEDUCTION_RULE_LABELS[rule]}
                    </button>
                  )
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Dedicated Manual Social Insurance Section */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
              التأمينات الاجتماعية (إدخال يدوي)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              اكتب مبلغ التأمينات الشهري بنفسك أو احسبه كنسبة مئوية — وتقدر تغيّره يدوياً لكل شهر
              من كشف المرتب مباشرة
            </p>
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-950">
            {(
              [
                { id: 'fixed', label: 'مبلغ يدوي ثابت' },
                { id: 'percent', label: 'نسبة مئوية (%)' },
              ] as Array<{ id: InsuranceMode; label: string }>
            ).map((mode) => {
              const active = (settings.insuranceMode ?? 'fixed') === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => onUpdateSettings({ insuranceMode: mode.id })}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {mode.label}
                </button>
              );
            })}
          </div>
        </div>

        {(settings.insuranceMode ?? 'fixed') === 'fixed' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div className="space-y-1">
              <label
                htmlFor="ded-insurance-fixed"
                className="block text-xs font-bold text-slate-700 dark:text-slate-300"
              >
                قيمة التأمينات الشهرية ({settings.currency})
              </label>
              <ManualNumberInput
                id="ded-insurance-fixed"
                showStepper
                min={0}
                step={25}
                emptyWhenZero
                value={settings.socialInsurance}
                onChangeValue={(v) => onUpdateSettings({ socialInsurance: v })}
                placeholder="اكتب قيمة التأمينات يدوياً (مثلاً 450)"
                ariaLabel="قيمة التأمينات الشهرية"
              />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 pb-2 tabular-nums">
              يُخصم شهرياً:{' '}
              <strong className="font-mono text-rose-600 dark:text-rose-400">
                -{formatMoney(settings.socialInsurance || 0, settings.currency)}
              </strong>{' '}
              (اكتب 0 لو مفيش تأمينات)
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div className="space-y-1">
              <label
                htmlFor="ded-insurance-percent"
                className="block text-xs font-bold text-slate-700 dark:text-slate-300"
              >
                نسبة التأمينات من المرتب الأساسي (%)
              </label>
              <ManualNumberInput
                id="ded-insurance-percent"
                showStepper
                min={0}
                max={100}
                step={0.5}
                value={settings.insurancePercent ?? 11}
                onChangeValue={(v) => onUpdateSettings({ insurancePercent: v })}
                placeholder="مثلاً: 11"
                ariaLabel="نسبة التأمينات"
              />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 pb-2 tabular-nums">
              قيمة الخصم التقريبية شهرياً:{' '}
              <strong className="font-mono text-rose-600 dark:text-rose-400">
                -
                {formatMoney(
                  settings.baseAmount * ((settings.insurancePercent ?? 11) / 100),
                  settings.currency
                )}
              </strong>
            </p>
          </div>
        )}
      </section>

      {/* Optional & Automatic Income Tax Calculation (ضريبة كسب العمل) */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
              ضريبة كسب العمل (حساب تلقائي أو يدوي)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              احسب الضريبة تلقائياً حسب شرائح قانون الضرائب المصري (بعد خصم التأمينات والإعفاء الشخصي)، أو حدد مبلغ ثابت أو نسبة مئوية
            </p>
          </div>

          <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-950">
            {(
              [
                { id: 'none', label: 'بدون ضريبة' },
                { id: 'auto_eg', label: 'تلقائي (شرائح مصر)' },
                { id: 'percent', label: 'نسبة مئوية (%)' },
                { id: 'fixed', label: 'مبلغ ثابت' },
              ] as Array<{ id: TaxMode; label: string }>
            ).map((mode) => {
              const active = (settings.taxMode ?? 'none') === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => onUpdateSettings({ taxMode: mode.id })}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                    active
                      ? mode.id === 'auto_eg'
                        ? 'bg-emerald-700 text-white shadow-xs'
                        : 'bg-white dark:bg-slate-800 text-rose-700 dark:text-rose-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {mode.label}
                </button>
              );
            })}
          </div>
        </div>

        {(settings.taxMode ?? 'none') === 'auto_eg' && (
          <div className="rounded-xl bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-900/60 p-3.5 space-y-2 text-xs tabular-nums">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-slate-800 dark:text-slate-100">
                الضريبة الشهرية التقديرية (حسب الشرائح التدريجية):
              </span>
              <span
                className={`font-mono text-sm font-extrabold ${
                  previewAutoTax.monthlyTax > 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {previewAutoTax.monthlyTax > 0
                  ? `-${formatMoney(previewAutoTax.monthlyTax, settings.currency)}`
                  : `0 ${settings.currency} (معفى)`}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
              <span>
                الشريحة الحالية:{' '}
                <strong className="text-slate-800 dark:text-slate-200">
                  {previewAutoTax.bracketLabel}
                </strong>
              </span>
              <span>
                بناءً على إجمالي {formatMoney(previewMonthlyGrossEst, settings.currency)} − تأمينات{' '}
                {formatMoney(previewMonthlyInsuranceEst, settings.currency)} (إعفاء 60,000 سنوياً)
              </span>
            </div>
          </div>
        )}

        {(settings.taxMode ?? 'none') === 'fixed' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div className="space-y-1">
              <label
                htmlFor="ded-tax-fixed"
                className="block text-xs font-bold text-slate-700 dark:text-slate-300"
              >
                قيمة ضريبة كسب العمل الشهرية ({settings.currency})
              </label>
              <ManualNumberInput
                id="ded-tax-fixed"
                showStepper
                min={0}
                step={25}
                emptyWhenZero
                value={settings.incomeTaxFixed ?? 0}
                onChangeValue={(v) => onUpdateSettings({ incomeTaxFixed: v })}
                placeholder="مثلاً: 200"
                ariaLabel="قيمة ضريبة كسب العمل الشهرية"
              />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 pb-2 tabular-nums">
              يُخصم ضريبة شهرياً:{' '}
              <strong className="font-mono text-rose-600 dark:text-rose-400">
                -{formatMoney(settings.incomeTaxFixed ?? 0, settings.currency)}
              </strong>
            </p>
          </div>
        )}

        {(settings.taxMode ?? 'none') === 'percent' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div className="space-y-1">
              <label
                htmlFor="ded-tax-percent"
                className="block text-xs font-bold text-slate-700 dark:text-slate-300"
              >
                نسبة الضريبة من إجمالي المستحقات (%)
              </label>
              <ManualNumberInput
                id="ded-tax-percent"
                showStepper
                min={0}
                max={60}
                step={0.5}
                value={settings.incomeTaxPercent ?? 0}
                onChangeValue={(v) => onUpdateSettings({ incomeTaxPercent: v })}
                placeholder="مثلاً: 2.5"
                ariaLabel="نسبة ضريبة كسب العمل"
              />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 pb-2 tabular-nums">
              خصم تقريبي على إجمالي المرتب والحافز:{' '}
              <strong className="font-mono text-rose-600 dark:text-rose-400">
                -{formatMoney(previewMonthlyGrossEst * ((settings.incomeTaxPercent ?? 0) / 100), settings.currency)}
              </strong>
            </p>
          </div>
        )}
      </section>

      {/* Official Public Holidays Calendar Settings */}
      <HolidaysSettingsSection
        settings={settings}
        customHolidays={customHolidays}
        onChangeRegion={(holidayRegion) => onUpdateSettings({ holidayRegion })}
        onAddCustomHoliday={onAddCustomHoliday}
        onDeleteCustomHoliday={onDeleteCustomHoliday}
      />

      {/* Salary Raise & Promotion History Archive */}
      <SalaryHistorySection
        settings={settings}
        history={salaryHistory}
        onRecordRaise={onRecordSalaryRaise}
        onDeleteRecord={onDeleteSalaryRaise}
      />

      {/* Appearance: Custom Accent Theme & Font Size */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6 space-y-4">
        <div className="flex items-start gap-2.5">
          <Palette className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
              ألوان التطبيق وحجم الخط
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              اختار اللون المفضل لحضوري وكبّر حجم الخط لراحة عينك على الموبايل
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          <div className="lg:col-span-7 space-y-2">
            <span className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              اللون الرئيسي للتطبيق
            </span>
            <div className="flex flex-wrap gap-2">
              {ACCENT_OPTIONS.map((opt) => {
                const active = appearance.accent === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeAppearance({ ...appearance, accent: opt.id })}
                    className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold flex items-center gap-2 transition-colors ${
                      active
                        ? 'border-slate-900 dark:border-white bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-full shrink-0 border border-black/10"
                      style={{ backgroundColor: opt.swatch }}
                    />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-2">
            <span className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              حجم الخط
            </span>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-950">
              {FONT_SCALE_OPTIONS.map((opt) => {
                const active = appearance.fontScale === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeAppearance({ ...appearance, fontScale: opt.id })}
                    className={`min-h-[38px] rounded-lg text-xs font-bold transition-colors ${
                      active
                        ? 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Privacy PIN Lock Section */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                قفل التطبيق برقم سري (PIN)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                احمِ بيانات مرتبك وسُلفك برقم سري من 4 أرقام يُطلب عند فتح التطبيق
              </p>
            </div>
          </div>
          <span
            className={`text-xs font-bold ${
              pinCode
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {pinCode ? 'القفل مفعّل (4 أرقام)' : 'غير مفعّل'}
          </span>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!/^\d{4}$/.test(pinDraft)) {
              setPinError('اكتب 4 أرقام بالضبط (مثلاً 1234).');
              return;
            }
            setPinError(null);
            onSetPin(pinDraft);
            setPinDraft('');
            const autoCode = await ensureRecoveryCodeExists();
            if (autoCode) setFreshPinRecoveryCode(autoCode);
            notify(
              pinCode
                ? 'تم تحديث الرقم السري بنجاح.'
                : 'تم تفعيل قفل التطبيق — احفظ كود الاسترجاع واضبط سؤال الأمان بالأسفل.'
            );
          }}
          className="flex flex-wrap items-center gap-2.5"
        >
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            value={pinDraft}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
              setPinDraft(digits);
              setPinError(null);
            }}
            placeholder={pinCode ? 'رقم سري جديد (4 أرقام)' : 'اكتب رقم سري من 4 أرقام'}
            className="flex-1 min-w-[190px] min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm font-mono font-bold tracking-widest text-slate-900 dark:text-slate-100"
          />
          <button
            type="submit"
            className="min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>{pinCode ? 'تغيير الرقم السري' : 'تفعيل القفل'}</span>
          </button>

          {pinCode && (
            <>
              <button
                type="button"
                onClick={onLockNow}
                className="min-h-[44px] px-3.5 rounded-xl border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 whitespace-nowrap"
              >
                قفل التطبيق الآن
              </button>
              <button
                type="button"
                onClick={() => {
                  onSetPin(null);
                  setPinDraft('');
                  notify('تم إلغاء القفل بالرقم السري.');
                }}
                className="min-h-[44px] px-3.5 rounded-xl border border-rose-200 dark:border-rose-900/60 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center gap-1.5 whitespace-nowrap"
              >
                <Unlock className="w-3.5 h-3.5" />
                <span>إلغاء القفل</span>
              </button>
            </>
          )}
        </form>

        {pinError && (
          <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">{pinError}</p>
        )}

        {/* Shared Password & PIN Recovery Setup (Security Question + Emergency Recovery Code) */}
        <RecoverySettingsPanel
          freshRecoveryCode={freshPinRecoveryCode}
          onClearFreshCode={() => setFreshPinRecoveryCode(null)}
          onNotify={notify}
        />
      </section>

      {/* Backup, Restore & Reset */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
            النسخ الاحتياطي وإدارة البيانات
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            بياناتك محفوظة على جهازك بدون إنترنت — تقدر تحفظ نسخة احتياطية وتنقلها لأي موبايل تاني
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportBackup}
            className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
            <span>حفظ نسخة احتياطية</span>
          </button>

          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
            <span>استعادة نسخة</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            onChange={handleImportBackup}
            className="hidden"
          />

          {confirmReset ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onResetAllData();
                  setConfirmReset(false);
                  notify('تم مسح كل البيانات والبدء من الصفر.');
                }}
                className="min-h-[40px] px-3.5 rounded-xl bg-rose-600 text-white text-xs font-bold whitespace-nowrap"
              >
                تأكيد المسح الكامل
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300"
              >
                إلغاء
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="min-h-[40px] px-3.5 rounded-xl border border-rose-200 dark:border-rose-900/60 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 whitespace-nowrap"
            >
              تصفير كل البيانات
            </button>
          )}
        </div>
      </section>
    </div>
  );
};
