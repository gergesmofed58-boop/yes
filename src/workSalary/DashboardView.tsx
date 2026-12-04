import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Bus,
  CalendarCheck,
  CalendarHeart,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Edit3,
  FileImage,
  PlusCircle,
  Printer,
  Scale,
  Share2,
  SlidersHorizontal,
  TrendingUp,
} from 'lucide-react';
import {
  ARABIC_WEEKDAYS,
  CustomHolidayItem,
  DAY_STATUS_META,
  DailyExpenseItem,
  DEFAULT_REGULAR_WORK_END_TIME,
  DEFAULT_TATBEEQ_CHECKOUT_TIME,
  DEFAULT_TATBEEQ_PERMISSION_HOURS,
  DayLogEntry,
  DayStatus,
  InstallmentItem,
  LATE_DEDUCTION_RULE_LABELS,
  LEAVE_KIND_LABELS,
  ManualAttendancePayload,
  MonthRecord,
  MonthlyCommitment,
  PERMISSION_TYPE_LABELS,
  PermissionType,
  SaharType,
  SalarySettings,
  SalaryTransaction,
  SavingsGoalItem,
  TRANSACTION_META,
  WorkReminderSettings,
  formatDayDateAr,
  formatMonthLabelAr,
  formatPayrollPeriodLabelAr,
  getCurrentHHMM,
  getCurrentMonthKey,
  getDayEntryFromAllMonths,
  getImpliedRegularStartTime,
  getJsDayFromIso,
  getNormalizedShiftPresets,
  getPostEndTimeQuickOptions,
  getRegularWorkEndTime,
  getTodayIso,
  isWeeklyOffDate,
  shiftMonthKey,
} from './types';
import {
  MonthlyPayrollSummary,
  calculateShiftTimes,
  computeAnnualLeaveBalance,
  computeAnnualPayrollSummary,
  computeCommitmentsSummary,
  computeDailyExpensesSummary,
  computeDaysUntilPayday,
  computeInstallmentsSummary,
  computeMonthForecast,
  computeMonthlyDisciplineStats,
  computeMonthlyPayroll,
  computeSavingsGoalsSummary,
  exportAnnualPayrollCsv,
  exportMonthPayrollCsv,
  formatCleanNum,
  formatHoursToHrMinAr,
} from './calculations';
import { ManualNumberInput } from './ManualNumberInput';
import { ManualTimeInput } from './ManualTimeInput';
import { ManualDurationInput } from './ManualDurationInput';
import { MonthlyDisciplineCard } from './MonthlyDisciplineCard';
import { LiveShiftControlCard } from './LiveShiftControlCard';
import { downloadOrSharePayslipPng } from './payslipImage';
import { getHolidayForDate, getUpcomingHolidays } from './holidaysUtils';
import { useMaskedMoney } from './PrivacyContext';
import {
  formatTimeAr12h,
  getNextReminderSummary,
  getNormalizedReminders,
  parseTimeToMinutes,
} from './reminderUtils';

interface DashboardViewProps {
  settings: SalarySettings;
  activeMonth: MonthRecord;
  allMonths: Record<string, MonthRecord>;
  transactions: SalaryTransaction[];
  dailyExpenses: DailyExpenseItem[];
  customHolidays: CustomHolidayItem[];
  commitments: MonthlyCommitment[];
  installments: InstallmentItem[];
  savingsGoals: SavingsGoalItem[];
  summary: MonthlyPayrollSummary;
  isDemoData: boolean;
  onChangeMonth: (monthKey: string) => void;
  onQuickLogToday: (
    status: DayStatus,
    overtimeHours?: number,
    isTatbeeq?: boolean,
    saharType?: SaharType
  ) => void;
  onPunchTodayIn: (shift?: 'morning' | 'night') => void;
  onPunchTodayOut: () => void;
  onSaveTodayShiftTimes: (checkInTime: string, checkOutTime: string) => void;
  onSaveManualAttendance: (payload: ManualAttendancePayload) => void;
  onAdjustRunningShiftStart: (checkInTime: string, checkInTimestampMs: number) => void;
  onUpdateForgotCheckoutAlert: (partial: Partial<WorkReminderSettings>) => void;
  onUpdateRegularWorkEndTime: (nextHHMM: string) => void;
  onLogTodayPermission: (type: PermissionType | 'none', hours: number) => void;
  onOpenDayEditor: (dateIso: string) => void;
  onSetMonthInsurance: (amount: number | undefined) => void;
  onSetActualReceived: (amount: number | undefined, note?: string) => void;
  onNavigateTab: (tab: 'dashboard' | 'calendar' | 'transactions' | 'settings') => void;
  onCopyWhatsappPayslip: () => void;
  onClearDemoData: () => void;
}

const QUICK_PERM_PRESET_HOURS = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4];

function shiftIsoDateLocal(iso: string, deltaDays: number): string {
  const [y, mo, d] = iso.split('-').map(Number);
  const dt = new Date(y || 2026, (mo || 1) - 1, (d || 1) + deltaDays);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  settings,
  activeMonth,
  allMonths,
  transactions,
  dailyExpenses,
  customHolidays,
  commitments,
  installments,
  savingsGoals,
  summary,
  isDemoData,
  onChangeMonth,
  onQuickLogToday,
  onPunchTodayIn,
  onPunchTodayOut,
  onSaveTodayShiftTimes,
  onSaveManualAttendance,
  onAdjustRunningShiftStart,
  onUpdateForgotCheckoutAlert,
  onUpdateRegularWorkEndTime,
  onLogTodayPermission,
  onOpenDayEditor,
  onSetMonthInsurance,
  onSetActualReceived,
  onNavigateTab,
  onCopyWhatsappPayslip,
  onClearDemoData,
}) => {
  const m = useMaskedMoney();
  const [editingInsurance, setEditingInsurance] = useState(false);
  const [insuranceDraft, setInsuranceDraft] = useState<number>(0);
  const [editingActual, setEditingActual] = useState(false);
  const [actualDraft, setActualDraft] = useState<number>(0);
  const [actualNoteDraft, setActualNoteDraft] = useState<string>('');
  const [savedShiftNotice, setSavedShiftNotice] = useState(false);
  const [showRegularEndEdit, setShowRegularEndEdit] = useState(false);
  const [pngStatus, setPngStatus] = useState<'idle' | 'busy' | 'done'>('idle');
  const [showPermQuick, setShowPermQuick] = useState(false);
  const [permTypeDraft, setPermTypeDraft] = useState<PermissionType>('morning');
  const [permHoursDraft, setPermHoursDraft] = useState<number>(2);
  const todayIso = getTodayIso();
  const currentMonthKey = getCurrentMonthKey();
  const isCurrentMonth = activeMonth.monthKey === currentMonthKey;
  const [manualDateIso, setManualDateIso] = useState<string>(() => todayIso);

  useEffect(() => {
    if (activeMonth.monthKey === currentMonthKey) {
      setManualDateIso(todayIso);
    } else if (!manualDateIso.startsWith(activeMonth.monthKey)) {
      setManualDateIso(`${activeMonth.monthKey}-01`);
    }
  }, [activeMonth.monthKey, currentMonthKey, todayIso]);

  const todayEntry: DayLogEntry | undefined = getDayEntryFromAllMonths(allMonths, todayIso);
  const manualEntry: DayLogEntry | undefined = getDayEntryFromAllMonths(allMonths, manualDateIso);
  const currency = settings.currency;
  const remSettings = getNormalizedReminders(settings.reminders);
  const shiftPresets = useMemo(() => getNormalizedShiftPresets(settings), [settings]);
  const manualShiftKey = manualEntry?.shift ?? 'morning';
  const manualShiftPreset = shiftPresets[manualShiftKey];
  const overtimeRule = settings.overtimeCalcRule ?? 'after_end_time';
  const regularEndHHMM = getRegularWorkEndTime(settings);
  const impliedRegularStartHHMM = useMemo(
    () => getImpliedRegularStartTime(regularEndHHMM, settings.dailyWorkHours),
    [regularEndHHMM, settings.dailyWorkHours]
  );
  const postEndQuickOptions = useMemo(
    () => getPostEndTimeQuickOptions(regularEndHHMM),
    [regularEndHHMM]
  );
  const effectiveShiftStart =
    overtimeRule === 'after_end_time' ? impliedRegularStartHHMM : manualShiftPreset.startTime;
  const effectiveShiftEnd =
    overtimeRule === 'after_end_time' ? regularEndHHMM : manualShiftPreset.endTime;

  const [manualIsTatbeeq, setManualIsTatbeeq] = useState<boolean>(() =>
    Boolean(manualEntry?.isTatbeeq)
  );
  const [manualIsCarDelay, setManualIsCarDelay] = useState<boolean>(() =>
    Boolean(manualEntry?.isCarDelay)
  );
  const [manualCarDelayMins, setManualCarDelayMins] = useState<number>(
    () => manualEntry?.carDelayMinutes || 0
  );
  const [manualPermType, setManualPermType] = useState<PermissionType>(
    () => manualEntry?.permissionType ?? 'evening'
  );
  const [manualPermHours, setManualPermHours] = useState<number>(() =>
    manualEntry?.permissionHours !== undefined
      ? manualEntry.permissionHours
      : manualEntry?.isTatbeeq
      ? DEFAULT_TATBEEQ_PERMISSION_HOURS
      : 0
  );
  const [shiftInDraft, setShiftInDraft] = useState<string>(
    () => manualEntry?.checkInTime || effectiveShiftStart
  );
  const [shiftOutDraft, setShiftOutDraft] = useState<string>(
    () =>
      manualEntry?.checkOutTime ||
      (manualEntry?.isTatbeeq ? DEFAULT_TATBEEQ_CHECKOUT_TIME : effectiveShiftEnd)
  );

  useEffect(() => {
    const isT = Boolean(manualEntry?.isTatbeeq);
    setManualIsTatbeeq(isT);
    setManualIsCarDelay(Boolean(manualEntry?.isCarDelay));
    setManualCarDelayMins(manualEntry?.carDelayMinutes || 0);
    setManualPermType(manualEntry?.permissionType ?? 'evening');
    setManualPermHours(
      manualEntry?.permissionHours !== undefined
        ? manualEntry.permissionHours
        : isT
        ? DEFAULT_TATBEEQ_PERMISSION_HOURS
        : 0
    );
    setShiftInDraft(manualEntry?.checkInTime || effectiveShiftStart);
    setShiftOutDraft(
      manualEntry?.checkOutTime || (isT ? DEFAULT_TATBEEQ_CHECKOUT_TIME : effectiveShiftEnd)
    );
  }, [
    manualDateIso,
    manualEntry?.checkInTime,
    manualEntry?.checkOutTime,
    manualEntry?.isTatbeeq,
    manualEntry?.isCarDelay,
    manualEntry?.carDelayMinutes,
    manualEntry?.permissionType,
    manualEntry?.permissionHours,
    effectiveShiftStart,
    effectiveShiftEnd,
  ]);

  const liveShiftPreview = useMemo(() => {
    if (!shiftInDraft || !shiftOutDraft) return null;
    if (manualIsTatbeeq) {
      const inMins = parseTimeToMinutes(shiftInDraft);
      let outMins = parseTimeToMinutes(shiftOutDraft);
      if (outMins <= inMins) outMins += 1440;
      const workedHours = Math.round(((outMins - inMins) / 60) * 10000) / 10000;
      return { workedHours, overtimeHours: 0, lateMinutes: 0 };
    }
    return calculateShiftTimes(
      shiftInDraft,
      shiftOutDraft,
      effectiveShiftStart,
      settings.dailyWorkHours,
      effectiveShiftEnd,
      overtimeRule
    );
  }, [
    shiftInDraft,
    shiftOutDraft,
    manualIsTatbeeq,
    effectiveShiftStart,
    effectiveShiftEnd,
    settings.dailyWorkHours,
    overtimeRule,
  ]);
  const cycleStartDay = settings.cycleStartDay ?? 1;
  const periodLabel = formatPayrollPeriodLabelAr(activeMonth.monthKey, cycleStartDay);
  const paydayInfo = computeDaysUntilPayday(settings.paydayDayOfMonth ?? 1);
  const activeYear = activeMonth.monthKey.slice(0, 4);
  const leaveBalance = useMemo(
    () => computeAnnualLeaveBalance(settings, allMonths, activeYear),
    [settings, allMonths, activeYear]
  );
  const annualSummary = useMemo(
    () => computeAnnualPayrollSummary(settings, allMonths, transactions, activeYear),
    [settings, allMonths, transactions, activeYear]
  );
  const commitmentsSummary = useMemo(
    () => computeCommitmentsSummary(commitments, activeMonth.monthKey),
    [commitments, activeMonth.monthKey]
  );
  const installmentsSummary = useMemo(
    () => computeInstallmentsSummary(installments, activeMonth.monthKey),
    [installments, activeMonth.monthKey]
  );
  const savingsSummary = useMemo(
    () => computeSavingsGoalsSummary(savingsGoals),
    [savingsGoals]
  );
  const forecast = useMemo(
    () => computeMonthForecast(settings, allMonths, activeMonth.monthKey, summary),
    [settings, allMonths, activeMonth.monthKey, summary]
  );
  const dailyExpensesSummary = useMemo(
    () => computeDailyExpensesSummary(dailyExpenses, activeMonth.monthKey, todayIso),
    [dailyExpenses, activeMonth.monthKey, todayIso]
  );
  const holidayRegion = settings.holidayRegion ?? 'eg';
  const todayHoliday = useMemo(
    () => getHolidayForDate(todayIso, holidayRegion, customHolidays),
    [todayIso, holidayRegion, customHolidays]
  );
  const nextUpcomingHoliday = useMemo(
    () => getUpcomingHolidays(todayIso, holidayRegion, customHolidays, 1)[0] ?? null,
    [todayIso, holidayRegion, customHolidays]
  );
  const disciplineStats = useMemo(
    () =>
      computeMonthlyDisciplineStats(
        settings,
        allMonths,
        activeMonth.monthKey,
        transactions,
        summary
      ),
    [settings, allMonths, activeMonth.monthKey, transactions, summary]
  );
  const totalMonthlyBurden = commitmentsSummary.total + installmentsSummary.monthlyTotal;
  const netAfterCommitments = summary.netSalary - totalMonthlyBurden;
  const freeCashAfterSavings = netAfterCommitments - savingsSummary.monthlyContributionTotal;
  const daysForDailyBudget = paydayInfo.daysLeft > 0 ? paydayInfo.daysLeft : 30;
  const dailySafeSpend = Math.round((freeCashAfterSavings / daysForDailyBudget) * 100) / 100;
  const remainingTodayBudget =
    Math.round((dailySafeSpend - dailyExpensesSummary.todayTotal) * 100) / 100;
  const actualDiff =
    activeMonth.actualReceivedSalary !== undefined
      ? Math.round((activeMonth.actualReceivedSalary - summary.netSalary) * 100) / 100
      : null;

  const handleExportPayslipPng = async () => {
    if (pngStatus === 'busy') return;
    setPngStatus('busy');
    const result = await downloadOrSharePayslipPng(settings, summary);
    if (result !== 'failed') {
      setPngStatus('done');
      window.setTimeout(() => setPngStatus('idle'), 2400);
    } else {
      setPngStatus('idle');
    }
  };

  const monthTransactions = useMemo(
    () =>
      transactions
        .filter((t) =>
          cycleStartDay === 1
            ? t.monthKey === activeMonth.monthKey
            : t.dateIso >= summary.periodStartIso && t.dateIso <= summary.periodEndIso
        )
        .sort((a, b) => b.dateIso.localeCompare(a.dateIso))
        .slice(0, 5),
    [
      transactions,
      activeMonth.monthKey,
      cycleStartDay,
      summary.periodStartIso,
      summary.periodEndIso,
    ]
  );

  // Recent months summary comparison
  const recentMonthsHistory = useMemo(() => {
    const keys = Object.keys(allMonths).sort((a, b) => b.localeCompare(a)).slice(0, 6);
    return keys.map((mk) => {
      const s = computeMonthlyPayroll(settings, allMonths, mk, transactions);
      return { monthKey: mk, summary: s };
    });
  }, [allMonths, settings, transactions]);

  const progressPct = Math.min(
    100,
    Math.round(
      (summary.totalWorkedDaysEquivalent / Math.max(1, settings.workingDaysPerMonth)) * 100
    )
  );

  const salaryModeLabel = `مرتب شهري (${m(settings.baseAmount, currency)})`;

  return (
    <div className="space-y-6">
      {/* Demo data banner */}
      {isDemoData && (
        <div className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/70 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm text-emerald-950 dark:text-emerald-100">
            <span className="font-bold">بيانات تجريبية للتوضيح:</span>{' '}
            <span className="text-emerald-800 dark:text-emerald-200">
              عدّل مرتبك من «إعدادات المرتب» أو امسح البيانات التجريبية وابدأ تسجّل شغلك الحقيقي.
            </span>
          </div>
          <button
            type="button"
            onClick={onClearDemoData}
            className="min-h-[40px] px-4 rounded-xl bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-800 text-xs font-bold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100/60 dark:hover:bg-emerald-900/40 whitespace-nowrap shrink-0 transition-colors"
          >
            مسح البيانات التجريبية والبدء من الصفر
          </button>
        </div>
      )}

      {/* Month Switcher + Hero Net Salary Anchor */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onChangeMonth(shiftMonthKey(activeMonth.monthKey, -1))}
              aria-label="الشهر السابق"
              className="w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 transition-colors shrink-0"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <div className="px-1">
              <h1 className="text-base sm:text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {periodLabel}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {settings.employeeName.trim() ? `${settings.employeeName.trim()} · ` : ''}
                {salaryModeLabel} ·{' '}
                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                  {paydayInfo.label}
                </span>
              </p>
            </div>

            <button
              type="button"
              onClick={() => onChangeMonth(shiftMonthKey(activeMonth.monthKey, 1))}
              aria-label="الشهر التالي"
              className="w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 transition-colors shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            {!isCurrentMonth && (
              <button
                type="button"
                onClick={() => onChangeMonth(currentMonthKey)}
                className="min-h-[38px] px-3 rounded-xl border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 whitespace-nowrap"
              >
                الشهر الحالي
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                exportMonthPayrollCsv(settings, allMonths, activeMonth.monthKey, summary)
              }
              className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
              <span>تصدير Excel</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="hidden sm:inline-flex min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 items-center gap-1.5 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5 text-slate-500" />
              <span>طباعة</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('settings')}
              className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
              <span>تعديل المرتب</span>
            </button>
          </div>
        </div>

        {/* Dominant Focal Anchor: Net Salary */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              صافي المرتب المستحق ({periodLabel})
            </p>
            <p
              className={`text-3xl sm:text-5xl font-bold font-mono tabular-nums tracking-tight mt-1 ${
                summary.netSalary >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {m(summary.netSalary, currency)}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 tabular-nums">
              أجر اليوم: {m(summary.effectiveDailyRate, currency)} · ساعة الإضافي:{' '}
              {m(summary.effectiveOvertimeHourRate, currency)}
            </p>
            {totalMonthlyBurden > 0 && (
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 tabular-nums">
                المتبقي بعد الالتزامات والأقساط ({m(totalMonthlyBurden, currency)}):{' '}
                <strong
                  className={`font-mono ${
                    netAfterCommitments >= 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {m(netAfterCommitments, currency)}
                </strong>{' '}
                ·{' '}
                <button
                  type="button"
                  onClick={() => onNavigateTab('transactions')}
                  className="font-bold text-emerald-700 dark:text-emerald-400 hover:underline print:hidden"
                >
                  تفاصيل الميزانية والجمعيات
                </button>
              </p>
            )}
          </div>

          {/* Progress toward monthly working days target + End-of-Month Forecast */}
          <div className="w-full lg:w-80 space-y-2.5">
            <div className="flex items-center justify-between text-xs tabular-nums">
              <span className="font-semibold text-slate-600 dark:text-slate-400">
                أيام الشغل المسجّلة
              </span>
              <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                {formatCleanNum(summary.totalWorkedDaysEquivalent)} / {settings.workingDaysPerMonth} يوم ({progressPct}%)
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all duration-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            {forecast.isApplicable && (
              <div className="rounded-xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-900/60 px-3 py-2 text-xs tabular-nums space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-indigo-800 dark:text-indigo-300 flex items-center gap-1">
                    <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                    <span>توقع مرتب آخر الشهر</span>
                  </span>
                  <strong className="font-mono text-indigo-900 dark:text-indigo-200">
                    {m(forecast.projectedNetSalary, currency)}
                  </strong>
                </div>
                <p className="text-[11px] text-indigo-700/90 dark:text-indigo-300/80">
                  متبقي {forecast.remainingWorkDays} يوم عمل
                  {forecast.projectedExtraOvertimeHours > 0
                    ? ` · بمعدل إضافي ${formatCleanNum(forecast.avgDailyOvertimeHours)} س/يوم`
                    : ' · وفق معدّلك الحالي'}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* 4-Column Full-Width KPI Strip */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">إجمالي المستحقات</p>
            <p className="text-lg sm:text-xl font-bold font-mono text-slate-900 dark:text-slate-100 mt-0.5">
              {m(summary.grossEarnings, currency)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              قيمة الإضافي (
              {summary.permissionDeductedFromOvertime > 0
                ? `صافي ${formatCleanNum(summary.netBillableOvertimeHours)} س`
                : `${formatCleanNum(summary.totalOvertimeHours)} س`}
              )
            </p>
            <p className="text-lg sm:text-xl font-bold font-mono text-indigo-700 dark:text-indigo-400 mt-0.5">
              +{m(summary.overtimePay + summary.extraDaysPay, currency)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">السُلف المسحوبة</p>
            <p className="text-lg sm:text-xl font-bold font-mono text-amber-700 dark:text-amber-400 mt-0.5">
              -{m(summary.advancesTotal, currency)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              إجمالي الخصومات والغياب
            </p>
            <p className="text-lg sm:text-xl font-bold font-mono text-rose-600 dark:text-rose-400 mt-0.5">
              -{m(summary.totalDeductions - summary.advancesTotal, currency)}
            </p>
          </div>
        </div>

        {/* Daily Safe Spend Calculator Until Payday + Today's Pocket Expenses */}
        {isCurrentMonth && summary.netSalary > 0 && (
          <div className="pt-3.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-600 dark:text-slate-300">
              <span className="font-bold text-slate-900 dark:text-slate-100">
                المصروف اليومي المتاح حتى القبض:
              </span>
              {dailySafeSpend >= 0 ? (
                <strong className="font-mono text-sm text-emerald-700 dark:text-emerald-400">
                  {m(dailySafeSpend, currency)} / يوم
                </strong>
              ) : (
                <strong className="font-mono text-sm text-rose-600 dark:text-rose-400">
                  عجز {m(Math.abs(freeCashAfterSavings), currency)}
                </strong>
              )}
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                (على {daysForDailyBudget} يوم
                {totalMonthlyBurden > 0 || savingsSummary.monthlyContributionTotal > 0
                  ? ' · بعد الالتزامات والأقساط والتوفير'
                  : ''}
                )
              </span>
              {dailyExpensesSummary.todayTotal > 0 && (
                <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                  · صرفت النهاردة {m(dailyExpensesSummary.todayTotal, currency)} (
                  {remainingTodayBudget >= 0
                    ? `متبقي ${m(remainingTodayBudget, currency)}`
                    : `تجاوز ${m(Math.abs(remainingTodayBudget), currency)}`}
                  )
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => onNavigateTab('transactions')}
              className="print:hidden text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
            >
              المصروف اليومي والميزانية
            </button>
          </div>
        )}
      </section>

      {/* Manual Attendance Check-In & Check-Out Directly in Summary (الملخص) */}
      <section className="print:hidden rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
              تسجيل الحضور والانصراف (يدوي) — {formatDayDateAr(manualDateIso)}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {manualEntry
                ? `المسجّل: ${DAY_STATUS_META[manualEntry.status].label}${
                    manualEntry.status === 'paid_leave' && manualEntry.leaveKind
                      ? ` (${LEAVE_KIND_LABELS[manualEntry.leaveKind]})`
                      : ''
                  }${
                    manualEntry.isTatbeeq ? ' · تطبيق (يوم عادي)' : ''
                  }${
                    manualEntry.checkInTime
                      ? ` · حضور ${formatTimeAr12h(manualEntry.checkInTime)}`
                      : ''
                  }${
                    manualEntry.checkOutTime
                      ? ` · انصراف ${formatTimeAr12h(manualEntry.checkOutTime)}`
                      : ''
                  }${
                    manualEntry.permissionType &&
                    manualEntry.permissionHours &&
                    manualEntry.permissionHours > 0
                      ? ` · ${PERMISSION_TYPE_LABELS[manualEntry.permissionType]} (${formatHoursToHrMinAr(
                          manualEntry.permissionHours
                        )})`
                      : ''
                  }${
                    manualEntry.overtimeHours > 0
                      ? ` · +${formatHoursToHrMinAr(manualEntry.overtimeHours)} إضافي`
                      : ''
                  }${
                    manualEntry.isCarDelay
                      ? ` · تأخير سيارة${
                          manualEntry.carDelayMinutes && manualEntry.carDelayMinutes > 0
                            ? ` (${manualEntry.carDelayMinutes} د)`
                            : ''
                        }`
                      : ''
                  }${
                    manualEntry.lateMinutes && manualEntry.lateMinutes > 0
                      ? ` · تأخير ${manualEntry.lateMinutes} د`
                      : ''
                  }`
                : 'سجّل وقت حضورك وانصرافك يدوياً بالدقيقة أو اختار «تطبيق في العمل»'}
            </p>
          </div>

          {/* Date Picker Controls inside Summary */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setManualDateIso((d) => shiftIsoDateLocal(d, -1))}
              aria-label="اليوم السابق"
              className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            {manualDateIso !== todayIso && (
              <button
                type="button"
                onClick={() => setManualDateIso(todayIso)}
                className="min-h-[36px] px-2.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-xs font-bold text-emerald-800 dark:text-emerald-300 whitespace-nowrap"
              >
                اليوم
              </button>
            )}
            <button
              type="button"
              onClick={() => setManualDateIso((d) => shiftIsoDateLocal(d, 1))}
              aria-label="اليوم التالي"
              className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onOpenDayEditor(manualDateIso)}
              className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              تفاصيل أكتر
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('settings')}
              className="min-h-[36px] px-2.5 rounded-xl border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/60 dark:bg-emerald-950/30 text-xs font-bold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/70 flex items-center gap-1 whitespace-nowrap"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>المنبّه</span>
            </button>
          </div>
        </div>

        {/* Manual Check-In & Check-Out Form + Tatbeeq Mode Toggle (Front & Center in Summary) */}
        <div
          className={`rounded-xl border p-3.5 sm:p-4 space-y-3 transition-colors ${
            manualIsTatbeeq
              ? 'bg-violet-50/65 dark:bg-violet-950/25 border-violet-300 dark:border-violet-800'
              : 'bg-slate-50/85 dark:bg-slate-950/50 border-slate-200 dark:border-slate-800'
          }`}
        >
          {/* Normal Day vs Tatbeeq Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex flex-wrap p-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 gap-1">
              <button
                type="button"
                onClick={() => {
                  setManualIsTatbeeq(false);
                  if (shiftOutDraft === DEFAULT_TATBEEQ_CHECKOUT_TIME && !manualEntry?.checkOutTime) {
                    setShiftOutDraft(effectiveShiftEnd);
                  }
                }}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-bold transition-colors ${
                  !manualIsTatbeeq
                    ? 'bg-emerald-700 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                يوم عمل عادي
              </button>
              <button
                type="button"
                onClick={() => {
                  setManualIsTatbeeq(true);
                  setShiftOutDraft(DEFAULT_TATBEEQ_CHECKOUT_TIME);
                  setManualPermType('evening');
                  setManualPermHours((prev) =>
                    prev > 0 ? prev : DEFAULT_TATBEEQ_PERMISSION_HOURS
                  );
                }}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-bold transition-colors ${
                  manualIsTatbeeq
                    ? 'bg-violet-700 text-white shadow-xs'
                    : 'text-violet-800 dark:text-violet-300 hover:bg-violet-50 dark:hover:bg-violet-950/40'
                }`}
              >
                تطبيق في العمل (يوم عادي · انصراف 1:00 م · إذن)
              </button>
            </div>

            {!manualIsTatbeeq && (
              <div className="flex flex-wrap items-center gap-2 text-[11px] tabular-nums">
                <span className="text-slate-600 dark:text-slate-300">
                  {overtimeRule === 'after_end_time' ? (
                    <>
                      آخر العمل الطبيعي (بداية الإضافي):{' '}
                      <strong className="font-mono text-emerald-800 dark:text-emerald-300">
                        {formatTimeAr12h(regularEndHHMM)}
                      </strong>
                    </>
                  ) : (
                    `الإضافي بعد ${formatCleanNum(settings.dailyWorkHours)} ساعات`
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => setShowRegularEndEdit((v) => !v)}
                  className="font-bold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
                >
                  {showRegularEndEdit ? 'إغلاق' : 'تعديل الساعة'}
                </button>
              </div>
            )}
          </div>

          {!manualIsTatbeeq && showRegularEndEdit && (
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-800 p-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] text-slate-700 dark:text-slate-300">
                <strong className="text-slate-900 dark:text-slate-100">
                  حدّد آخر ساعات العمل الطبيعي:
                </strong>{' '}
                أي دقيقة بعدها تتحسب إضافي تلقائياً (الافتراضي 6:00 ص)
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <ManualTimeInput
                  value={regularEndHHMM}
                  stepMinutes={1}
                  ariaLabel="تعديل آخر ساعات العمل الطبيعي"
                  onChangeValue={onUpdateRegularWorkEndTime}
                  containerClassName="w-52"
                />
                {regularEndHHMM !== DEFAULT_REGULAR_WORK_END_TIME && (
                  <button
                    type="button"
                    onClick={() => onUpdateRegularWorkEndTime(DEFAULT_REGULAR_WORK_END_TIME)}
                    className="min-h-[36px] px-2.5 rounded-lg border border-emerald-300 dark:border-emerald-700 text-[11px] font-bold text-emerald-800 dark:text-emerald-300"
                  >
                    رجّعها 6:00 ص
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Manual Check-In & Check-Out Time Pickers */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
            <div className="sm:col-span-4 space-y-1">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="dash-shift-in"
                  className="text-[11px] font-bold text-slate-700 dark:text-slate-300"
                >
                  وقت الحضور / الدخول (يدوي)
                </label>
                <button
                  type="button"
                  onClick={() => setShiftInDraft(getCurrentHHMM())}
                  className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
                >
                  الآن
                </button>
              </div>
              <ManualTimeInput
                id="dash-shift-in"
                value={shiftInDraft}
                stepMinutes={1}
                ariaLabel="وقت الحضور"
                onChangeValue={setShiftInDraft}
                containerClassName="bg-white dark:bg-slate-900"
              />
            </div>

            <div className="sm:col-span-4 space-y-1">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="dash-shift-out"
                  className="text-[11px] font-bold text-slate-700 dark:text-slate-300"
                >
                  وقت الانصراف / الخروج (يدوي)
                </label>
                <div className="flex items-center gap-2">
                  {manualIsTatbeeq && shiftOutDraft !== DEFAULT_TATBEEQ_CHECKOUT_TIME && (
                    <button
                      type="button"
                      onClick={() => setShiftOutDraft(DEFAULT_TATBEEQ_CHECKOUT_TIME)}
                      className="text-[11px] font-bold text-violet-700 dark:text-violet-300 hover:underline"
                    >
                      1:00 م
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShiftOutDraft(getCurrentHHMM())}
                    className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
                  >
                    الآن
                  </button>
                </div>
              </div>
              <ManualTimeInput
                id="dash-shift-out"
                value={shiftOutDraft}
                stepMinutes={1}
                ariaLabel="وقت الانصراف"
                onChangeValue={setShiftOutDraft}
                containerClassName="bg-white dark:bg-slate-900"
              />
            </div>

            <div className="sm:col-span-4 flex flex-col gap-2">
              {liveShiftPreview && (
                <div className="text-xs tabular-nums leading-snug">
                  {manualIsTatbeeq ? (
                    <span className="text-violet-900 dark:text-violet-200 font-semibold">
                      يوم عادي (تطبيق) · انصراف{' '}
                      <strong className="font-mono">{formatTimeAr12h(shiftOutDraft)}</strong> ·
                      إذن:{' '}
                      <strong className="font-mono text-violet-700 dark:text-violet-300">
                        {manualPermHours > 0 ? formatHoursToHrMinAr(manualPermHours) : 'بدون إذن'}
                      </strong>
                    </span>
                  ) : (
                    <>
                      <span className="text-slate-600 dark:text-slate-400">
                        المدة:{' '}
                        <strong className="font-mono">
                          {formatHoursToHrMinAr(liveShiftPreview.workedHours)}
                        </strong>{' '}
                        · الإضافي:{' '}
                      </span>
                      <strong
                        className={`font-mono ${
                          liveShiftPreview.overtimeHours > 0
                            ? 'text-indigo-700 dark:text-indigo-400'
                            : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {liveShiftPreview.overtimeHours > 0
                          ? `+${formatHoursToHrMinAr(liveShiftPreview.overtimeHours)} (+${m(
                              liveShiftPreview.overtimeHours * summary.effectiveOvertimeHourRate,
                              currency
                            )})`
                          : '0 د'}
                      </strong>
                      {liveShiftPreview.lateMinutes > 0 && (
                        <span className="text-amber-700 dark:text-amber-400 font-semibold">
                          {' '}
                          · تأخير {liveShiftPreview.lateMinutes} د
                        </span>
                      )}
                    </>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  if (!shiftInDraft || !shiftOutDraft) return;
                  onSaveManualAttendance({
                    dateIso: manualDateIso,
                    checkInTime: shiftInDraft,
                    checkOutTime: shiftOutDraft,
                    isTatbeeq: manualIsTatbeeq,
                    isCarDelay: manualIsCarDelay,
                    carDelayMinutes: manualIsCarDelay ? manualCarDelayMins : 0,
                    permissionType: manualIsTatbeeq
                      ? manualPermHours > 0
                        ? manualPermType
                        : 'none'
                      : undefined,
                    permissionHours: manualIsTatbeeq ? manualPermHours : undefined,
                  });
                  setSavedShiftNotice(true);
                  window.setTimeout(() => setSavedShiftNotice(false), 2000);
                }}
                className={`w-full min-h-[44px] px-4 rounded-xl text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                  manualIsTatbeeq
                    ? 'bg-violet-700 hover:bg-violet-800'
                    : 'bg-emerald-700 hover:bg-emerald-800'
                }`}
              >
                <Check className="w-4 h-4 shrink-0" />
                <span>
                  {savedShiftNotice
                    ? 'تم حفظ الحضور والانصراف!'
                    : manualIsTatbeeq
                    ? 'حفظ يوم التطبيق والإذن'
                    : 'حفظ الحضور والانصراف'}
                </span>
              </button>
            </div>
          </div>

          {/* Tatbeeq Permission Duration Controller (4 hours default, freely reducible below 4h) */}
          {manualIsTatbeeq ? (
            <div className="pt-2.5 border-t border-violet-200 dark:border-violet-800/70 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-violet-950 dark:text-violet-100">
                  التحكم في مدة الإذن ليوم التطبيق (الافتراضي 4 ساعات وتقدر تقلله لأقل من 4 ساعات):
                </span>
                <div className="inline-flex p-0.5 rounded-lg bg-white dark:bg-slate-900 border border-violet-200 dark:border-violet-800">
                  {(['evening', 'morning'] as PermissionType[]).map((pt) => (
                    <button
                      key={pt}
                      type="button"
                      onClick={() => setManualPermType(pt)}
                      className={`min-h-[30px] px-2.5 rounded-md text-[11px] font-bold transition-colors ${
                        manualPermType === pt
                          ? 'bg-violet-700 text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {PERMISSION_TYPE_LABELS[pt]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setManualPermHours(0)}
                  className={`min-h-[36px] px-2.5 rounded-xl border text-xs font-bold transition-colors ${
                    manualPermHours === 0
                      ? 'bg-violet-700 border-violet-700 text-white'
                      : 'bg-white dark:bg-slate-900 border-violet-200 dark:border-violet-800 text-slate-700 dark:text-slate-200 hover:border-violet-400'
                  }`}
                >
                  بدون إذن (0)
                </button>
                {QUICK_PERM_PRESET_HOURS.map((h) => {
                  const active = Math.abs(manualPermHours - h) < 0.001;
                  return (
                    <button
                      key={h}
                      type="button"
                      onClick={() => setManualPermHours(h)}
                      className={`min-h-[36px] px-2.5 rounded-xl border text-xs font-mono font-bold tabular-nums transition-colors ${
                        active
                          ? 'bg-violet-700 border-violet-700 text-white shadow-xs'
                          : h === 4
                          ? 'bg-violet-100/80 dark:bg-violet-900/40 border-violet-300 dark:border-violet-700 text-violet-900 dark:text-violet-200'
                          : 'bg-white dark:bg-slate-900 border-violet-200 dark:border-violet-800 text-slate-700 dark:text-slate-200 hover:border-violet-400'
                      }`}
                    >
                      {formatHoursToHrMinAr(h)}
                    </button>
                  );
                })}
                <ManualDurationInput
                  hoursValue={manualPermHours}
                  stepMinutes={1}
                  minMinutes={0}
                  maxMinutes={8 * 60}
                  onChangeHours={setManualPermHours}
                  ariaLabel="مدة إذن التطبيق بالدقيقة"
                  containerClassName="w-44 bg-white dark:bg-slate-900"
                />
              </div>
            </div>
          ) : (
            /* Quick Post-6:00 (or Custom Regular End) Overtime Exit Selector */
            (() => {
              const opt830 = postEndQuickOptions.find((o) => o.extraMinutes === 150);
              return (
                <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                      اختيارات سريعة للانصراف بعد {formatTimeAr12h(regularEndHHMM)} (يتحسب إضافي
                      فوراً):
                    </span>
                    {opt830 && (
                      <button
                        type="button"
                        onClick={() => {
                          const inToUse = shiftInDraft || effectiveShiftStart;
                          setShiftInDraft(inToUse);
                          setShiftOutDraft(opt830.hhmm);
                          onSaveManualAttendance({
                            dateIso: manualDateIso,
                            checkInTime: inToUse,
                            checkOutTime: opt830.hhmm,
                            isTatbeeq: false,
                            isCarDelay: manualIsCarDelay,
                            carDelayMinutes: manualIsCarDelay ? manualCarDelayMins : 0,
                          });
                          setSavedShiftNotice(true);
                          window.setTimeout(() => setSavedShiftNotice(false), 2000);
                        }}
                        className="min-h-[30px] px-2.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white text-[11px] font-bold tabular-nums transition-colors"
                      >
                        تسجيل فوري: إضافي {formatTimeAr12h(regularEndHHMM)} ←{' '}
                        {formatTimeAr12h(opt830.hhmm)} (+2 س 30 د)
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-1.5">
                    {postEndQuickOptions.map((opt) => {
                      const active = shiftOutDraft === opt.hhmm;
                      return (
                        <button
                          key={opt.hhmm}
                          type="button"
                          onClick={() => {
                            if (!shiftInDraft) setShiftInDraft(effectiveShiftStart);
                            setShiftOutDraft(opt.hhmm);
                          }}
                          className={`min-h-[42px] px-2 py-1 rounded-xl border text-center flex flex-col items-center justify-center leading-tight tabular-nums transition-colors ${
                            active
                              ? 'bg-indigo-700 border-indigo-700 text-white shadow-xs'
                              : opt.isHighlight
                              ? 'bg-indigo-50 dark:bg-indigo-950/45 border-indigo-300 dark:border-indigo-700 text-indigo-900 dark:text-indigo-200 hover:bg-indigo-100/80'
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
              );
            })()
          )}

          {/* Inline Company Car / Bus Delay Toggle (تأخير سيارة) */}
          <div className="pt-2.5 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                const next = !manualIsCarDelay;
                setManualIsCarDelay(next);
                if (!next) setManualCarDelayMins(0);
              }}
              className={`min-h-[36px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors ${
                manualIsCarDelay
                  ? 'bg-sky-700 border-sky-700 text-white shadow-xs'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-sky-400'
              }`}
            >
              <Bus className="w-3.5 h-3.5 shrink-0" />
              <span>تأخير سيارة (بدون خصم)</span>
              {manualIsCarDelay && <span>✓</span>}
            </button>

            {manualIsCarDelay && (
              <div className="flex flex-wrap items-center gap-1.5">
                {[15, 30, 45, 60].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setManualCarDelayMins(mins)}
                    className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-mono font-bold tabular-nums transition-colors ${
                      manualCarDelayMins === mins
                        ? 'bg-sky-700 border-sky-700 text-white'
                        : 'bg-white dark:bg-slate-900 border-sky-200 dark:border-sky-800 text-sky-900 dark:text-sky-200 hover:border-sky-400'
                    }`}
                  >
                    {mins} د
                  </button>
                ))}
                <ManualNumberInput
                  showStepper
                  integer
                  min={0}
                  max={240}
                  step={1}
                  emptyWhenZero
                  value={manualCarDelayMins}
                  onChangeValue={setManualCarDelayMins}
                  placeholder="دقائق"
                  ariaLabel="دقائق تأخير السيارة"
                  containerClassName="w-32 bg-white dark:bg-slate-900"
                  className="text-center text-xs"
                />
              </div>
            )}
          </div>
        </div>

        {/* Today Quick Status Buttons + Holiday/Rest Day Notices (when in current month) */}
        {isCurrentMonth && (
          <>
            {/* Today is an Official Public Holiday -> 1-Tap Double-Pay Suggestion */}
            {todayHoliday && (
              <div className="rounded-xl bg-indigo-50/80 dark:bg-indigo-950/35 border border-indigo-200 dark:border-indigo-800/80 p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-2 min-w-0">
                  <CalendarHeart className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                  <div className="text-xs">
                    <div className="font-bold text-indigo-950 dark:text-indigo-100">
                      النهاردة عطلة رسمية: {todayHoliday.name}
                    </div>
                    <p className="text-[11px] text-indigo-700 dark:text-indigo-300 mt-0.5">
                      لو نزلت شغل النهاردة سجّله يوم مضاعف ({formatCleanNum(settings.extraDayMultiplier)}
                      x) بضغطة واحدة
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onQuickLogToday('extra_day', 0, false)}
                    className="min-h-[38px] px-3.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold whitespace-nowrap transition-colors"
                  >
                    نزلت شغل ({formatCleanNum(settings.extraDayMultiplier)}x)
                  </button>
                  <button
                    type="button"
                    onClick={() => onQuickLogToday('paid_leave', 0, false)}
                    className="min-h-[38px] px-3 rounded-xl bg-white dark:bg-slate-900 border border-indigo-300 dark:border-indigo-700 text-indigo-800 dark:text-indigo-200 text-xs font-bold whitespace-nowrap transition-colors"
                  >
                    إجازة رسمية مدفوعة
                  </button>
                </div>
              </div>
            )}

            {/* Today is a Weekly Rest Day -> Automatic Overtime Notice */}
            {!todayHoliday && isWeeklyOffDate(todayIso, settings) && (
              <div className="rounded-xl bg-indigo-50/75 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/80 p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs space-y-0.5">
                  <div className="font-bold text-indigo-950 dark:text-indigo-100">
                    النهاردة يوم راحة أسبوعية ({ARABIC_WEEKDAYS[getJsDayFromIso(todayIso)]})
                  </div>
                  <p className="text-[11px] text-indigo-700 dark:text-indigo-300 tabular-nums">
                    لو نزلت شغل النهاردة أو بدأت الوردية بيتحسبلك تلقائياً إضافي (
                    {settings.extraDayCalcMode === 'multiplier'
                      ? `${formatCleanNum(settings.extraDayMultiplier)}x`
                      : `الأساسي ÷ ${formatCleanNum(settings.extraDayBaseDivisor ?? 15)}`}{' '}
                    = {m(summary.effectiveExtraDayRate, currency)})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onQuickLogToday('weekly_off', 0, false)}
                  className="min-h-[36px] px-3 rounded-xl bg-white dark:bg-slate-900 border border-indigo-300 dark:border-indigo-700 text-indigo-800 dark:text-indigo-200 text-xs font-bold whitespace-nowrap transition-colors"
                >
                  تسجيل راحة أسبوعية
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
              <button
                type="button"
                onClick={() => {
                  setManualDateIso(todayIso);
                  setManualIsTatbeeq(false);
                  onQuickLogToday('present', 0, false, 'none');
                }}
                className={`min-h-[44px] px-2.5 rounded-xl border text-xs font-bold transition-colors ${
                  todayEntry?.status === 'present' &&
                  todayEntry.overtimeHours === 0 &&
                  !todayEntry.isTatbeeq &&
                  !todayEntry.saharType
                    ? 'bg-emerald-700 border-emerald-700 text-white'
                    : 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/70 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/70'
                }`}
              >
                حضور عادي
              </button>
              <button
                type="button"
                onClick={() => {
                  setManualDateIso(todayIso);
                  setManualIsTatbeeq(true);
                  setShiftOutDraft(DEFAULT_TATBEEQ_CHECKOUT_TIME);
                  setManualPermType('evening');
                  setManualPermHours(DEFAULT_TATBEEQ_PERMISSION_HOURS);
                  onQuickLogToday('present', 0, true, 'none');
                }}
                className={`min-h-[44px] px-2 py-1 rounded-xl border text-xs font-bold flex flex-col items-center justify-center leading-tight transition-colors ${
                  todayEntry?.status === 'present' && todayEntry.isTatbeeq
                    ? 'bg-violet-700 border-violet-700 text-white'
                    : 'bg-violet-50/70 dark:bg-violet-950/30 border-violet-200 dark:border-violet-800/70 text-violet-800 dark:text-violet-300 hover:bg-violet-100/70'
                }`}
              >
                <span>تطبيق (يوم عادي)</span>
                <span className="text-[10px] font-mono opacity-85 tabular-nums">
                  1:00 م · إذن 4 س
                </span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onQuickLogToday(
                    todayEntry?.status === 'extra_day' ? 'extra_day' : 'present',
                    0,
                    false,
                    'until_7'
                  )
                }
                className={`min-h-[44px] px-2 py-1 rounded-xl border text-xs font-bold flex flex-col items-center justify-center leading-tight transition-colors ${
                  todayEntry?.saharType === 'until_7'
                    ? 'bg-indigo-700 border-indigo-700 text-white'
                    : 'bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-800/70 text-indigo-800 dark:text-indigo-300 hover:bg-indigo-100/70'
                }`}
              >
                <span>سهر للساعة 7</span>
                <span className="text-[10px] font-mono opacity-85 tabular-nums">
                  +{m(summary.sahar7Rate, currency)}
                </span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onQuickLogToday(
                    todayEntry?.status === 'extra_day' ? 'extra_day' : 'present',
                    0,
                    false,
                    'until_10'
                  )
                }
                className={`min-h-[44px] px-2 py-1 rounded-xl border text-xs font-bold flex flex-col items-center justify-center leading-tight transition-colors ${
                  todayEntry?.saharType === 'until_10'
                    ? 'bg-violet-700 border-violet-700 text-white'
                    : 'bg-violet-50/70 dark:bg-violet-950/30 border-violet-200 dark:border-violet-800/70 text-violet-800 dark:text-violet-300 hover:bg-violet-100/70'
                }`}
              >
                <span>سهر للساعة 10</span>
                <span className="text-[10px] font-mono opacity-85 tabular-nums">
                  +{m(summary.sahar10Rate, currency)}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onQuickLogToday('extra_day', 0, false)}
                className={`min-h-[44px] px-2 py-1 rounded-xl border text-xs font-bold flex flex-col items-center justify-center leading-tight transition-colors ${
                  todayEntry?.status === 'extra_day'
                    ? 'bg-indigo-700 border-indigo-700 text-white'
                    : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-indigo-400'
                }`}
              >
                <span>سبت / جمعة</span>
                <span className="text-[10px] font-mono opacity-80 tabular-nums">
                  +{m(summary.effectiveExtraDayRate, currency)}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onQuickLogToday('half_day', 0, false, 'none')}
                className={`min-h-[44px] px-2.5 rounded-xl border text-xs font-bold transition-colors ${
                  todayEntry?.status === 'half_day'
                    ? 'bg-amber-600 border-amber-600 text-white'
                    : 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/70 text-amber-800 dark:text-amber-300 hover:bg-amber-100/70'
                }`}
              >
                نص يوم
              </button>
              <button
                type="button"
                onClick={() => onQuickLogToday('paid_leave', 0, false, 'none')}
                className={`min-h-[44px] px-2.5 rounded-xl border text-xs font-bold transition-colors ${
                  todayEntry?.status === 'paid_leave'
                    ? 'bg-sky-700 border-sky-700 text-white'
                    : 'bg-sky-50/70 dark:bg-sky-950/30 border-sky-200 dark:border-sky-800/70 text-sky-800 dark:text-sky-300'
                }`}
              >
                إجازة مدفوعة
              </button>
              <button
                type="button"
                onClick={() => onQuickLogToday('absent', 0, false, 'none')}
                className={`min-h-[44px] px-2.5 rounded-xl border text-xs font-bold transition-colors ${
                  todayEntry?.status === 'absent'
                    ? 'bg-rose-600 border-rose-600 text-white'
                    : 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-300'
                }`}
              >
                غياب
              </button>
            </div>

            {/* Quick Morning / Evening Permission Bar */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                <span className="text-slate-600 dark:text-slate-400">
                  أذونات الشهر المجانية:{' '}
                  <strong className="font-mono text-slate-900 dark:text-slate-100">
                    {formatHoursToHrMinAr(summary.freePermissionUsed)} /{' '}
                    {formatCleanNum(summary.freePermissionQuota)} س
                  </strong>
                  {summary.freePermissionRemaining > 0 ? (
                    <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                      {' '}
                      (متبقي {formatHoursToHrMinAr(summary.freePermissionRemaining)} مجاني)
                    </span>
                  ) : summary.excessPermissionHours > 0 ? (
                    <span className="text-amber-700 dark:text-amber-400 font-semibold">
                      {' '}
                      (زيادة {formatHoursToHrMinAr(summary.excessPermissionHours)} مخصومة من الإضافي)
                    </span>
                  ) : (
                    <span className="text-amber-700 dark:text-amber-400 font-semibold">
                      {' '}
                      (تم استهلاك المجاني بالكامل)
                    </span>
                  )}
                </span>

                <button
                  type="button"
                  onClick={() => {
                    if (todayEntry?.permissionType) {
                      setPermTypeDraft(todayEntry.permissionType);
                      setPermHoursDraft(todayEntry.permissionHours || 2);
                    }
                    setShowPermQuick((v) => !v);
                  }}
                  className="min-h-[34px] px-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-xs font-bold text-amber-800 dark:text-amber-300 whitespace-nowrap"
                >
                  {todayEntry?.permissionType
                    ? `${PERMISSION_TYPE_LABELS[todayEntry.permissionType]} (${formatHoursToHrMinAr(
                        todayEntry.permissionHours || 0
                      )}) · تعديل`
                    : '+ تسجيل إذن اليوم (4 س أو أقل)'}
                </button>
              </div>

              {showPermQuick && (
                <div className="rounded-xl bg-amber-50/60 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-900/60 p-3 flex flex-wrap items-center gap-2">
                  <div className="inline-flex p-0.5 rounded-lg bg-white dark:bg-slate-900 border border-amber-200 dark:border-slate-700">
                    {(['morning', 'evening'] as PermissionType[]).map((pt) => (
                      <button
                        key={pt}
                        type="button"
                        onClick={() => setPermTypeDraft(pt)}
                        className={`min-h-[34px] px-3 rounded-md text-xs font-bold transition-colors ${
                          permTypeDraft === pt
                            ? 'bg-amber-600 text-white'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {PERMISSION_TYPE_LABELS[pt]}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {QUICK_PERM_PRESET_HOURS.map((h) => (
                      <button
                        key={h}
                        type="button"
                        onClick={() => setPermHoursDraft(h)}
                        className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-mono font-bold tabular-nums ${
                          Math.abs(permHoursDraft - h) < 0.001
                            ? 'bg-amber-600 border-amber-600 text-white'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {formatHoursToHrMinAr(h)}
                      </button>
                    ))}
                    <ManualDurationInput
                      hoursValue={permHoursDraft}
                      stepMinutes={1}
                      minMinutes={1}
                      maxMinutes={12 * 60}
                      onChangeHours={setPermHoursDraft}
                      ariaLabel="مدة الإذن"
                      containerClassName="w-44 bg-white dark:bg-slate-900"
                    />
                  </div>

                  <div className="flex items-center gap-1.5 mr-auto">
                    <button
                      type="button"
                      onClick={() => {
                        onLogTodayPermission(permTypeDraft, Math.max(1 / 60, permHoursDraft));
                        setShowPermQuick(false);
                      }}
                      className="min-h-[36px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold whitespace-nowrap"
                    >
                      حفظ الإذن
                    </button>
                    {todayEntry?.permissionType && (
                      <button
                        type="button"
                        onClick={() => {
                          onLogTodayPermission('none', 0);
                          setShowPermQuick(false);
                        }}
                        className="min-h-[36px] px-3 rounded-xl border border-rose-200 dark:border-rose-900 text-xs font-bold text-rose-600 dark:text-rose-400 whitespace-nowrap"
                      >
                        مسح الإذن
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Optional Live Active Shift Timer (Start/End Shift Stopwatch + Smart Forgotten Alert) */}
            <LiveShiftControlCard
              settings={settings}
              todayEntry={todayEntry}
              effectiveOvertimeHourRate={summary.effectiveOvertimeHourRate}
              overtimeAlertEnabled={
                remSettings.enabled && remSettings.remindOvertimeStartEnabled !== false
              }
              onStartShift={(shift) => onPunchTodayIn(shift)}
              onEndShift={onPunchTodayOut}
              onSaveManualShiftTimes={onSaveTodayShiftTimes}
              onAdjustRunningShiftStart={onAdjustRunningShiftStart}
              onUpdateForgotCheckoutAlert={onUpdateForgotCheckoutAlert}
              onUpdateRegularWorkEndTime={onUpdateRegularWorkEndTime}
            />

            {/* Quiet inline work schedule & next reminder line */}
            {(() => {
              const rem = getNormalizedReminders(settings.reminders);
              return (
                <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80 space-y-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      مواعيد العمل: {formatTimeAr12h(rem.workStartTime)} –{' '}
                      {formatTimeAr12h(regularEndHHMM)}
                    </span>
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      {getNextReminderSummary(rem)}
                    </span>
                  </div>

                  {!todayHoliday && nextUpcomingHoliday && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-100 dark:border-slate-800/70">
                      <span className="flex items-center gap-1.5 text-indigo-700 dark:text-indigo-300 font-semibold">
                        <CalendarHeart className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          أقرب عطلة رسمية: {nextUpcomingHoliday.name} (
                          {formatDayDateAr(nextUpcomingHoliday.dateIso)} ·{' '}
                          {nextUpcomingHoliday.daysUntil === 1
                            ? 'بكرة'
                            : `بعد ${nextUpcomingHoliday.daysUntil} يوم`}
                          )
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => onNavigateTab('calendar')}
                        className="text-xs font-bold text-indigo-700 dark:text-indigo-400 hover:underline whitespace-nowrap"
                      >
                        عرض التقويم
                      </button>
                    </div>
                  )}
                </div>
              );
            })()}
          </>
        )}
      </section>

      {/* 2-Column Balanced Detail Split: Payslip Breakdown + Recent Ledger & Attendance */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Column 1: Detailed Transparent Payslip */}
        <section className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  تفصيل كشف المرتب الشهري
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  حساب تلقائي واضح لكل بند من المستحقات والاستقطاعات
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 print:hidden">
                <button
                  type="button"
                  onClick={handleExportPayslipPng}
                  disabled={pngStatus === 'busy'}
                  className="min-h-[36px] px-3 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/35 hover:bg-emerald-100/70 dark:hover:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors disabled:opacity-60"
                >
                  {pngStatus === 'done' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <FileImage className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {pngStatus === 'busy'
                      ? 'جاري تجهيز الصورة...'
                      : pngStatus === 'done'
                      ? 'تم حفظ الصورة!'
                      : 'صورة PNG'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>PDF / طباعة</span>
                </button>
                <button
                  type="button"
                  onClick={onCopyWhatsappPayslip}
                  className="min-h-[36px] px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>واتساب</span>
                </button>
              </div>
            </div>

            {/* Earnings Group */}
            <div className="space-y-2.5 text-sm">
              <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                أولاً: المستحقات والإضافات
              </p>
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                <div className="py-2 flex items-center justify-between gap-2">
                  <span className="text-slate-700 dark:text-slate-300">
                    المرتب الأساسي الشهري
                  </span>
                  <span className="font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                    {m(summary.basePay, currency)}
                  </span>
                </div>

                {summary.monthlyIncentive > 0 && (
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-slate-700 dark:text-slate-300">
                      الحافز الشهري الثابت (مضاف للمجموع)
                    </span>
                    <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      +{m(summary.monthlyIncentive, currency)}
                    </span>
                  </div>
                )}

                {summary.allowancesTotal > 0 && (
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-slate-700 dark:text-slate-300">
                      البدلات الثابتة
                    </span>
                    <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      +{m(summary.allowancesTotal, currency)}
                    </span>
                  </div>
                )}

                {summary.shiftAllowancesTotal > 0 && (
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-slate-700 dark:text-slate-300">
                      بدل الوردية الليلية
                    </span>
                    <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      +{m(summary.shiftAllowancesTotal, currency)}
                    </span>
                  </div>
                )}

                {summary.tatbeeqPay > 0 && (
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-slate-700 dark:text-slate-300">
                      تطبيق في الوردية ({summary.tatbeeqCount} تطبيق)
                    </span>
                    <span className="font-mono font-bold text-violet-700 dark:text-violet-400 tabular-nums">
                      +{m(summary.tatbeeqPay, currency)}
                    </span>
                  </div>
                )}

                {(summary.overtimePay > 0 || summary.permissionDeductedFromOvertime > 0) && (
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-slate-700 dark:text-slate-300">
                      {summary.permissionDeductedFromOvertime > 0
                        ? `صافي الإضافي (${formatCleanNum(
                            summary.totalOvertimeHours
                          )} س − ${formatCleanNum(
                            summary.permissionDeductedFromOvertime
                          )} س أذونات = ${formatCleanNum(summary.netBillableOvertimeHours)} س)`
                        : `ساعات الإضافي (${formatCleanNum(summary.totalOvertimeHours)} س × ${m(
                            summary.effectiveOvertimeHourRate,
                            currency
                          )})`}
                    </span>
                    <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      +{m(summary.overtimePay, currency)}
                    </span>
                  </div>
                )}

                {summary.saharPay > 0 && (
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-slate-700 dark:text-slate-300">
                      السهر (
                      {[
                        summary.sahar7Count > 0 ? `${summary.sahar7Count} سهر لـ 7` : '',
                        summary.sahar10Count > 0 ? `${summary.sahar10Count} سهر لـ 10` : '',
                      ]
                        .filter(Boolean)
                        .join(' + ')}
                      )
                    </span>
                    <span className="font-mono font-bold text-indigo-700 dark:text-indigo-400 tabular-nums">
                      +{m(summary.saharPay, currency)}
                    </span>
                  </div>
                )}

                {summary.extraDaysPay > 0 && (
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-slate-700 dark:text-slate-300">
                      أيام السبت / الجمعة والعطلات ({summary.extraDays} يوم ·{' '}
                      {settings.extraDayCalcMode === 'multiplier'
                        ? `${settings.extraDayMultiplier}x`
                        : `الأساسي ÷ ${formatCleanNum(settings.extraDayBaseDivisor ?? 15)}`}
                      )
                    </span>
                    <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      +{m(summary.extraDaysPay, currency)}
                    </span>
                  </div>
                )}

                {summary.quarterlyBonusPay > 0 && (
                  <div className="py-2 flex items-center justify-between gap-2 bg-emerald-50/60 dark:bg-emerald-950/25 -mx-2 px-2 rounded-lg">
                    <span className="text-emerald-900 dark:text-emerald-200 font-semibold">
                      منحة كل {summary.quarterlyBonusIntervalMonths} شهور (
                      {summary.quarterlyBonusMonthsRatio === 0.5
                        ? 'نصف شهر'
                        : `${formatCleanNum(summary.quarterlyBonusMonthsRatio)} شهر`}{' '}
                      على الأساسي)
                    </span>
                    <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      +{m(summary.quarterlyBonusPay, currency)}
                    </span>
                  </div>
                )}

                {!summary.isQuarterlyBonusMonth &&
                  summary.quarterlyBonusFullAmount > 0 &&
                  summary.quarterlyBonusNextMonthName && (
                    <div className="py-2 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>
                        منحة كل {summary.quarterlyBonusIntervalMonths} شهور (
                        {summary.quarterlyBonusMonthsRatio === 0.5
                          ? 'نصف شهر'
                          : `${formatCleanNum(summary.quarterlyBonusMonthsRatio)} شهر`}{' '}
                        أساسي) · القادمة في{' '}
                        <strong className="text-slate-700 dark:text-slate-300">
                          {summary.quarterlyBonusNextMonthName}
                        </strong>
                        {summary.quarterlyBonusMonthsUntilNext
                          ? ` (${
                              summary.quarterlyBonusMonthsUntilNext === 1
                                ? 'الشهر القادم'
                                : `بعد ${summary.quarterlyBonusMonthsUntilNext} شهور`
                            })`
                          : ''}
                      </span>
                      <span className="font-mono font-semibold tabular-nums">
                        {m(summary.quarterlyBonusFullAmount, currency)}
                      </span>
                    </div>
                  )}

                {summary.totalBonuses > 0 && (
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-slate-700 dark:text-slate-300">المكافآت والحوافز</span>
                    <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      +{m(summary.totalBonuses, currency)}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Deductions Group */}
            <div className="space-y-2.5 text-sm pt-2">
              <p className="text-xs font-bold text-rose-600 dark:text-rose-400">
                ثانياً: السُلف والتأمينات والخصومات
              </p>
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {/* Manual Social Insurance Row (Always accessible directly on payslip) */}
                <div className="py-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span className="text-slate-700 dark:text-slate-300 font-medium">
                        التأمينات الاجتماعية
                      </span>
                      <span className="text-[11px] text-slate-400 dark:text-slate-500">
                        {activeMonth.manualInsurance !== undefined
                          ? '(يدوي لهذا الشهر)'
                          : settings.insuranceMode === 'percent'
                          ? `(${settings.insurancePercent ?? 11}% من الأساسي)`
                          : '(ثابت شهرياً)'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`font-mono font-bold tabular-nums ${
                          summary.socialInsuranceDeduction > 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {summary.socialInsuranceDeduction > 0
                          ? `-${m(summary.socialInsuranceDeduction, currency)}`
                          : `0 ${currency}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setInsuranceDraft(summary.socialInsuranceDeduction || 0);
                          setEditingInsurance((v) => !v);
                        }}
                        className="min-h-[32px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1 whitespace-nowrap"
                      >
                        <Edit3 className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
                        <span>إدخال يدوي</span>
                      </button>
                    </div>
                  </div>

                  {editingInsurance && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        onSetMonthInsurance(Math.max(0, insuranceDraft));
                        setEditingInsurance(false);
                      }}
                      className="flex flex-wrap items-center gap-2 pt-1"
                    >
                      <ManualNumberInput
                        min={0}
                        emptyWhenZero
                        value={insuranceDraft}
                        onChangeValue={setInsuranceDraft}
                        placeholder={`اكتب مبلغ التأمينات (${currency})...`}
                        className="flex-1 min-w-[150px] min-h-[38px] px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-emerald-400 dark:border-emerald-700 text-xs font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100"
                      />
                      <button
                        type="submit"
                        className="min-h-[38px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1 whitespace-nowrap"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>حفظ</span>
                      </button>
                      {activeMonth.manualInsurance !== undefined && (
                        <button
                          type="button"
                          onClick={() => {
                            onSetMonthInsurance(undefined);
                            setEditingInsurance(false);
                          }}
                          className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap"
                        >
                          رجوع للافتراضي
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setEditingInsurance(false)}
                        className="min-h-[38px] px-2.5 rounded-xl text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                      >
                        إلغاء
                      </button>
                    </form>
                  )}
                </div>

                {summary.advancesTotal > 0 && (
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-slate-700 dark:text-slate-300">السُلف المسحوبة</span>
                    <span className="font-mono font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                      -{m(summary.advancesTotal, currency)}
                    </span>
                  </div>
                )}
                {summary.absenceDeduction > 0 && (
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-slate-700 dark:text-slate-300">
                      خصم الغياب ({summary.absentDays} يوم × {settings.absencePenaltyMultiplier}x)
                    </span>
                    <span className="font-mono font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                      -{m(summary.absenceDeduction, currency)}
                    </span>
                  </div>
                )}
                {summary.halfDayDeduction > 0 && (
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-slate-700 dark:text-slate-300">
                      خصم نص يوم ({summary.halfDays} يوم)
                    </span>
                    <span className="font-mono font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                      -{m(summary.halfDayDeduction, currency)}
                    </span>
                  </div>
                )}
                {(summary.incomeTaxDeduction > 0 || settings.taxMode === 'auto_eg') && (
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-slate-700 dark:text-slate-300">
                      ضريبة كسب العمل
                      {settings.taxMode === 'auto_eg' && summary.incomeTaxBracketLabel
                        ? ` (تلقائي · ${summary.incomeTaxBracketLabel})`
                        : settings.taxMode === 'percent' && settings.incomeTaxPercent
                        ? ` (${formatCleanNum(settings.incomeTaxPercent)}%)`
                        : ''}
                    </span>
                    <span
                      className={`font-mono font-bold tabular-nums ${
                        summary.incomeTaxDeduction > 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {summary.incomeTaxDeduction > 0
                        ? `-${m(summary.incomeTaxDeduction, currency)}`
                        : `0 ${currency}`}
                    </span>
                  </div>
                )}
                {summary.otherFixedDeduction > 0 && (
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-slate-700 dark:text-slate-300">
                      استقطاعات ثابتة أخرى
                    </span>
                    <span className="font-mono font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                      -{m(summary.otherFixedDeduction, currency)}
                    </span>
                  </div>
                )}
                {summary.excessPermissionSalaryDeduction > 0 && (
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-slate-700 dark:text-slate-300">
                      خصم أذونات زائدة (بعد المجاني والإضافي)
                    </span>
                    <span className="font-mono font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                      -{m(summary.excessPermissionSalaryDeduction, currency)}
                    </span>
                  </div>
                )}
                {summary.latePolicyDeduction > 0 && (
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-slate-700 dark:text-slate-300">
                      خصم لائحة التأخير ({summary.latePenaltyDaysCount} يوم ·{' '}
                      {LATE_DEDUCTION_RULE_LABELS[settings.lateDeductionRule ?? 'none']})
                    </span>
                    <span className="font-mono font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                      -{m(summary.latePolicyDeduction, currency)}
                    </span>
                  </div>
                )}
                {summary.dailyDeductionsTotal + summary.ledgerDeductionsTotal > 0 && (
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-slate-700 dark:text-slate-300">
                      خصومات وجزاءات إضافية
                    </span>
                    <span className="font-mono font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                      -
                      {m(
                        summary.dailyDeductionsTotal + summary.ledgerDeductionsTotal,
                        currency
                      )}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Final Net Footer Line + Actual Received Salary Reconciliation */}
          <div className="space-y-3">
            <div className="pt-3.5 border-t-2 border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
              <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                صافي المرتب النهائي
              </span>
              <span
                className={`text-lg sm:text-2xl font-bold font-mono tabular-nums ${
                  summary.netSalary >= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {m(summary.netSalary, currency)}
              </span>
            </div>

            {/* Actual Salary Reconciliation Box */}
            <div className="rounded-xl bg-slate-50/90 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                  <Scale className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  <span>مراجعة القبض الفعلي</span>
                </div>

                {!editingActual && (
                  <button
                    type="button"
                    onClick={() => {
                      setActualDraft(activeMonth.actualReceivedSalary ?? Math.max(0, summary.netSalary));
                      setActualNoteDraft(activeMonth.actualReceivedNote ?? '');
                      setEditingActual(true);
                    }}
                    className="print:hidden min-h-[32px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 whitespace-nowrap transition-colors"
                  >
                    {activeMonth.actualReceivedSalary !== undefined
                      ? 'تعديل المقبوض'
                      : 'سجّل اللي قبضته فعلياً'}
                  </button>
                )}
              </div>

              {activeMonth.actualReceivedSalary !== undefined && !editingActual && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                  <div className="space-y-0.5">
                    <div className="text-slate-600 dark:text-slate-300">
                      المقبوض فعلياً في إيدك:{' '}
                      <strong className="font-mono text-slate-900 dark:text-slate-100">
                        {m(activeMonth.actualReceivedSalary, currency)}
                      </strong>
                    </div>
                    {activeMonth.actualReceivedNote && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        ملاحظة: {activeMonth.actualReceivedNote}
                      </div>
                    )}
                  </div>

                  {actualDiff !== null && (
                    <div
                      className={`font-mono font-bold text-xs px-2.5 py-1 rounded-lg ${
                        Math.abs(actualDiff) < 0.01
                          ? 'bg-emerald-100/80 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                          : actualDiff > 0
                          ? 'bg-indigo-100/80 dark:bg-indigo-950/50 text-indigo-800 dark:text-indigo-300'
                          : 'bg-rose-100/80 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {Math.abs(actualDiff) < 0.01
                        ? 'مطابق لحسابك 100%'
                        : actualDiff > 0
                        ? `زيادة +${m(actualDiff, currency)}`
                        : `عجز -${m(Math.abs(actualDiff), currency)}`}
                    </div>
                  )}
                </div>
              )}

              {activeMonth.actualReceivedSalary === undefined && !editingActual && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  لما تقبض آخر الشهر اكتب المبلغ اللي استلمته عشان التطبيق يطلّعلك فوراً لو فيه عجز
                  أو فرق مع المحاسب.
                </p>
              )}

              {editingActual && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    onSetActualReceived(Math.max(0, actualDraft), actualNoteDraft.trim() || undefined);
                    setEditingActual(false);
                  }}
                  className="space-y-2.5 pt-1"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <ManualNumberInput
                      showStepper
                      min={0}
                      step={50}
                      value={actualDraft}
                      onChangeValue={setActualDraft}
                      placeholder={`المبلغ المقبوض (${currency})`}
                      ariaLabel="المبلغ المقبوض فعلياً"
                    />
                    <input
                      type="text"
                      value={actualNoteDraft}
                      onChange={(e) => setActualNoteDraft(e.target.value)}
                      placeholder="ملاحظة (مثلاً: فرق ضرايب / بونص)..."
                      className="w-full min-h-[44px] px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="submit"
                      className="min-h-[36px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>حفظ المقارنة</span>
                    </button>
                    {activeMonth.actualReceivedSalary !== undefined && (
                      <button
                        type="button"
                        onClick={() => {
                          onSetActualReceived(undefined, undefined);
                          setEditingActual(false);
                        }}
                        className="min-h-[36px] px-3 rounded-xl border border-rose-200 dark:border-rose-900 text-xs font-bold text-rose-600 dark:text-rose-400"
                      >
                        مسح
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setEditingActual(false)}
                      className="min-h-[36px] px-2.5 rounded-xl text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    >
                      إلغاء
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </section>

        {/* Column 2: Attendance Breakdown + Latest Advances/Bonuses */}
        <div className="lg:col-span-5 flex flex-col gap-6">
          {/* Attendance Breakdown */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                ملخص الحضور والأيام
              </h2>
              <button
                type="button"
                onClick={() => onNavigateTab('calendar')}
                className="min-h-[36px] px-3 rounded-lg text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 flex items-center gap-1 whitespace-nowrap"
              >
                <CalendarCheck className="w-3.5 h-3.5" />
                <span>فتح التقويم</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3 tabular-nums text-center">
              <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/60 p-3">
                <div className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                  حضور
                </div>
                <div className="text-xl font-bold font-mono text-emerald-900 dark:text-emerald-200 mt-0.5">
                  {summary.presentDays}
                </div>
              </div>
              <div className="rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-900/60 p-3">
                <div className="text-xs font-semibold text-indigo-800 dark:text-indigo-300">
                  إضافي (س)
                </div>
                <div className="text-xl font-bold font-mono text-indigo-900 dark:text-indigo-200 mt-0.5">
                  {formatCleanNum(summary.totalOvertimeHours)}
                </div>
              </div>
              <div className="rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-900/60 p-3">
                <div className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                  غياب
                </div>
                <div className="text-xl font-bold font-mono text-rose-700 dark:text-rose-300 mt-0.5">
                  {summary.absentDays}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums pt-1">
              <span>نص يوم: {summary.halfDays}</span>
              <span aria-hidden="true">·</span>
              <span>أيام عطلات مشتغلة: {summary.extraDays}</span>
              <span aria-hidden="true">·</span>
              <span>إجازات مدفوعة: {summary.paidLeaveDays}</span>
              {summary.totalLateMinutes > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-700 dark:text-amber-400 font-semibold">
                    تأخير: {summary.totalLateMinutes} دقيقة
                  </span>
                </>
              )}
              {summary.carDelayCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-sky-700 dark:text-sky-400 font-semibold">
                    تأخير سيارة: {summary.carDelayCount} يوم
                    {summary.totalCarDelayMinutes > 0 ? ` (${summary.totalCarDelayMinutes} د)` : ''}
                  </span>
                </>
              )}
            </div>

            {/* Annual & Casual Leave Balance + Monthly Free Permissions Balance */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 space-y-2 text-xs tabular-nums">
              <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300 font-bold">
                <span>أذونات الشهر ({summary.permissionCount} إذن)</span>
                <span className="font-mono text-amber-700 dark:text-amber-400">
                  مستهلك {formatCleanNum(summary.totalPermissionHours)} س · مجاني{' '}
                  {formatCleanNum(summary.freePermissionUsed)}/
                  {formatCleanNum(summary.freePermissionQuota)} س
                </span>
              </div>
              {summary.permissionDeductedFromOvertime > 0 && (
                <p className="text-[11px] text-amber-700 dark:text-amber-400">
                  تم خصم {formatCleanNum(summary.permissionDeductedFromOvertime)} ساعة من رصيد
                  الإضافي تلقائياً (صباحي: {formatCleanNum(summary.morningPermissionHours)} س ·
                  مسائي: {formatCleanNum(summary.eveningPermissionHours)} س)
                </p>
              )}

              <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300 font-bold pt-1">
                <span>رصيد إجازاتك السنوية ({leaveBalance.year})</span>
                <span className="font-mono text-emerald-700 dark:text-emerald-400">
                  سنوية: {leaveBalance.annualRemaining}/{leaveBalance.annualQuota} · عارضة:{' '}
                  {leaveBalance.casualRemaining}/{leaveBalance.casualQuota}
                </span>
              </div>
              {leaveBalance.sickUsed > 0 && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  إجازات مرضية مسجّلة هذا العام: {leaveBalance.sickUsed} يوم
                </p>
              )}
            </div>
          </section>

          {/* Latest Transactions in Month */}
          <section className="flex-1 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                  آخر السُلف والمكافآت والخصومات
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigateTab('transactions')}
                  className="min-h-[36px] px-3 rounded-lg text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 flex items-center gap-1 whitespace-nowrap"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>إضافة حركة</span>
                </button>
              </div>

              {monthTransactions.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                  لا توجد سلف أو مكافآت مسجّلة هذا الشهر بعد.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {monthTransactions.map((tx) => {
                    const meta = TRANSACTION_META[tx.type];
                    return (
                      <div
                        key={tx.id}
                        className="py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                            {tx.title}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            {meta.label} · {formatDayDateAr(tx.dateIso)}
                          </div>
                        </div>
                        <div
                          className={`text-sm font-mono font-bold tabular-nums whitespace-nowrap shrink-0 ${meta.text}`}
                        >
                          {meta.sign}
                          {m(tx.amount, currency)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Annual Earnings Summary + 1-Tap Yearly Excel Export */}
            {annualSummary.monthsCount > 0 && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                    <span>
                      ملخص سنة {annualSummary.year} ({annualSummary.monthsCount} شهر)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      exportAnnualPayrollCsv(settings, allMonths, transactions, annualSummary.year)
                    }
                    className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline flex items-center gap-1 whitespace-nowrap"
                  >
                    <Download className="w-3 h-3" />
                    <span>تقرير السنة Excel</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                  <div className="rounded-xl bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-200/70 dark:border-emerald-900/50 p-2.5">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      إجمالي صافي السنة
                    </div>
                    <div className="font-mono font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
                      {m(annualSummary.totalNetSalary, currency)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 p-2.5">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      متوسط دخلك الشهري
                    </div>
                    <div className="font-mono font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                      {m(annualSummary.averageNetSalary, currency)}
                    </div>
                  </div>
                </div>

                {recentMonthsHistory.length > 1 && (
                  <div className="space-y-1.5 pt-1">
                    {recentMonthsHistory.map((item) => (
                      <button
                        key={item.monthKey}
                        type="button"
                        onClick={() => onChangeMonth(item.monthKey)}
                        className={`w-full px-3 py-2 rounded-xl border text-xs flex items-center justify-between transition-colors ${
                          item.monthKey === activeMonth.monthKey
                            ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 font-bold text-emerald-900 dark:text-emerald-200'
                            : 'bg-slate-50/70 dark:bg-slate-950/40 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                        }`}
                      >
                        <span>{formatMonthLabelAr(item.monthKey)}</span>
                        <span className="font-mono font-bold tabular-nums">
                          {m(item.summary.netSalary, currency)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Monthly Discipline Report */}
      <div className="print:hidden">
        <MonthlyDisciplineCard settings={settings} stats={disciplineStats} />
      </div>
    </div>
  );
};
