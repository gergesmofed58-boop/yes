export type SalaryMode = 'monthly' | 'daily' | 'hourly';

export type DayStatus =
  | 'present'
  | 'half_day'
  | 'extra_day'
  | 'paid_leave'
  | 'absent'
  | 'weekly_off';

export type LeaveKind = 'annual' | 'casual' | 'sick';

export type ShiftPeriod = 'morning' | 'evening' | 'night';

export type TransactionType = 'advance' | 'bonus' | 'deduction';

export type InsuranceMode = 'fixed' | 'percent';

export type TaxMode = 'none' | 'auto_eg' | 'fixed' | 'percent';

export type TatbeeqCalcMode = 'normal_day' | 'multiplier' | 'fixed';

export type ExtraDayCalcMode = 'base_divisor' | 'multiplier';

export type SaharType = 'none' | 'until_7' | 'until_10';

export const SAHAR_TYPE_LABELS: Record<SaharType, string> = {
  none: 'بدون سهر',
  until_7: 'سهر للساعة 7',
  until_10: 'سهر للساعة 10',
};

export type OvertimeCalcRule = 'after_end_time' | 'after_daily_hours';

export type PermissionType = 'morning' | 'evening';

export type DailyExpenseCategory = 'transport' | 'food' | 'coffee' | 'shopping' | 'other';

export const DAILY_EXPENSE_CATEGORY_LABELS: Record<DailyExpenseCategory, string> = {
  transport: 'مواصلات',
  food: 'أكل وغدا',
  coffee: 'شاي وقهوة',
  shopping: 'مشتريات',
  other: 'أخرى',
};

export interface DailyExpenseItem {
  id: string;
  dateIso: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  category: DailyExpenseCategory;
  amount: number;
  note?: string;
}

export type VaultDocCategory = 'contract' | 'id_card' | 'payslip' | 'leave' | 'other';

export const VAULT_DOC_CATEGORY_LABELS: Record<VaultDocCategory, string> = {
  contract: 'عقد الشغل',
  id_card: 'كارنيه / بطاقة',
  payslip: 'إيصال قبض',
  leave: 'ورق إجازة',
  other: 'مستند آخر',
};

export interface VaultDocumentMeta {
  id: string;
  title: string;
  category: VaultDocCategory;
  dateIso: string;
  note?: string;
}

export const PERMISSION_TYPE_LABELS: Record<PermissionType, string> = {
  morning: 'إذن صباحي',
  evening: 'إذن مسائي',
};

export type LateDeductionRule = 'none' | 'per_minute' | 'quarter_day' | 'half_day';

export const LATE_DEDUCTION_RULE_LABELS: Record<LateDeductionRule, string> = {
  none: 'بدون خصم تلقائي',
  per_minute: 'بقيمة الدقائق الزائدة',
  quarter_day: 'خصم ربع يوم',
  half_day: 'خصم نص يوم',
};

export interface ShiftPreset {
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  allowance: number; // Daily allowance for working this shift
}

export type ShiftPresetsMap = Record<ShiftPeriod, ShiftPreset>;

export type InstallmentKind = 'installment' | 'gamiya';

export const INSTALLMENT_KIND_LABELS: Record<InstallmentKind, string> = {
  installment: 'قسط شهري',
  gamiya: 'جمعية',
};

export interface InstallmentItem {
  id: string;
  title: string;
  kind: InstallmentKind;
  monthlyAmount: number;
  totalMonths: number;
  paidMonthsCount: number;
  paidMonthKeys: Record<string, boolean>; // YYYY-MM -> paid flag
  note?: string;
}

export interface SavingsGoalItem {
  id: string;
  title: string;
  targetAmount: number;
  savedAmount: number;
  monthlyContribution: number;
  createdAtIso: string;
  note?: string;
}

export interface SalaryRaiseRecord {
  id: string;
  effectiveDateIso: string; // YYYY-MM-DD
  previousAmount: number;
  newAmount: number;
  salaryMode: SalaryMode;
  note?: string;
}

export type HolidayRegion = 'eg' | 'sa' | 'ae' | 'kw' | 'custom';

export const HOLIDAY_REGION_LABELS: Record<HolidayRegion, string> = {
  eg: 'مصر',
  sa: 'السعودية',
  ae: 'الإمارات',
  kw: 'الكويت',
  custom: 'مخصص فقط',
};

export interface CustomHolidayItem {
  id: string;
  dateIso: string; // YYYY-MM-DD
  name: string;
}

export type ShiftTaskPriority = 'normal' | 'urgent';

export interface ShiftTaskItem {
  id: string;
  title: string;
  done: boolean;
  priority: ShiftTaskPriority;
  createdDateIso: string; // YYYY-MM-DD
}

export interface CustomReminder {
  id: string;
  time: string; // HH:MM
  label: string;
  enabled: boolean;
}

export type ForgotCheckoutMode = 'after_shift' | 'fixed_time';

export interface WorkReminderSettings {
  enabled: boolean;
  workStartTime: string; // HH:MM
  workEndTime: string; // HH:MM
  remindBeforeMinutes: number;
  remindStartEnabled: boolean;
  remindEndEnabled: boolean;
  remindOvertimeStartEnabled?: boolean; // إشعار عند انتهاء ساعات العمل وبداية الإضافي
  remindForgotCheckoutEnabled?: boolean; // تنبيه ذكي لو نسيت تقفل الوردية
  forgotCheckoutMode?: ForgotCheckoutMode; // بعد نهاية الشغل بمدة مخصصة أو في ساعة محددة
  forgotCheckoutAfterHours?: number; // عدد الساعات بعد نهاية ساعات العمل الأساسية قبل التنبيه (الافتراضي 4)
  forgotCheckoutAfterMinutes?: number; // المدة الدقيقة بالدقائق بعد نهاية الساعات الأساسية (يعد بالدقيقة)
  forgotCheckoutFixedTime?: string; // ساعة محددة (HH:MM) للتنبيه لو الوردية لسه مفتوحة
  activeDays: number[]; // JS day numbers: 0=Sun..6=Sat
  soundEnabled: boolean;
  customToneName?: string; // Name of user-selected audio file stored in IndexedDB
  customReminders: CustomReminder[];
}

export interface WorkLocationSettings {
  enabled: boolean;
  placeName: string;
  latitude: number | null;
  longitude: number | null;
  radiusMeters: number;
  autoLogOnArrive: boolean;
  recordArrivalTimeNote: boolean;
}

export interface SalarySettings {
  employeeName: string;
  jobTitle: string;
  currency: string;
  salaryMode: SalaryMode;
  baseAmount: number; // Monthly salary OR daily rate OR hourly rate
  workingDaysPerMonth: number; // Usually 26 or 30
  dailyWorkHours: number; // Usually 8
  cycleStartDay?: number; // 1 = standard month; e.g. 25 = from 25th prev month to 24th current month
  paydayDayOfMonth?: number; // 1..31 day of month when salary is paid
  annualLeaveQuota?: number; // e.g., 21 days/year
  casualLeaveQuota?: number; // e.g., 6 days/year
  freePermissionHoursPerMonth?: number; // e.g., 4 free permission hours per month before deducting from overtime
  overtimeCalcRule?: OvertimeCalcRule; // 'after_end_time' (after regularWorkEndTime) or 'after_daily_hours'
  regularWorkEndTime?: string; // End of normal work hours & start of overtime (default '06:00' = 6:00 ص)
  lateGraceMinutes?: number; // Daily grace minutes before automatic late deduction kicks in (e.g. 15)
  lateDeductionRule?: LateDeductionRule; // Automatic late penalty rule
  shiftPresets?: ShiftPresetsMap; // Custom times + daily shift allowance for morning/evening/night
  overtimeMultiplier: number; // e.g., 1.5x or 1.35x
  customOvertimeHourRate: number; // If > 0, overrides calculated rate * multiplier
  extraDayCalcMode?: ExtraDayCalcMode; // 'base_divisor' (الأساسي ÷ 15) | 'multiplier'
  extraDayBaseDivisor?: number; // Default 15 for Saturday/Friday extra day (الأساسي ÷ 15)
  extraDayMultiplier: number; // e.g., 2x for working Friday/Holiday when using multiplier mode
  saharBaseDivisor?: number; // Default 210 for Sahar overtime formula (الأساسي ÷ 210)
  saharUntil7Multiplier?: number; // Default 3.5 for سهر للساعة 7
  saharUntil10Multiplier?: number; // Default 7 for سهر للساعة 10
  absencePenaltyMultiplier: number; // 1 = deduct 1 day, 2 = deduct 2 days
  weeklyOffDay: number; // Legacy primary weekly off day (0=Sun ... 5=Fri, 6=Sat)
  weeklyOffDays?: number[]; // Multi-select weekly rest days (e.g., [5, 6] for Friday + Saturday)
  monthlyIncentive?: number; // الحافز الشهري الثابت (يُضاف مع المجموع)
  quarterlyBonusEnabled?: boolean; // منحة كل 3 شهور (نصف شهر على الأساسي)
  quarterlyBonusMonthsRatio?: number; // الافتراضي 0.5 (نصف شهر على الأساسي)
  quarterlyBonusIntervalMonths?: number; // الافتراضي 3 (كل 3 شهور)
  quarterlyBonusStartMonth?: number; // 1..12 شهر مرجعي للصرف (الافتراضي 3 = مارس/يونيو/سبتمبر/ديسمبر)
  transportAllowance: number;
  mealAllowance: number;
  otherAllowance: number;
  insuranceMode?: InsuranceMode;
  socialInsurance: number; // Fixed manual monthly social insurance amount
  insurancePercent?: number; // Optional percentage of base salary (e.g., 11%)
  taxMode?: TaxMode; // 'none' | 'auto_eg' | 'fixed' | 'percent' (ضريبة كسب العمل)
  incomeTaxFixed?: number;
  incomeTaxPercent?: number;
  tatbeeqCalcMode?: TatbeeqCalcMode; // 'multiplier' (مضاعف أجر يوم) | 'fixed' (مبلغ ثابت للتطبيق)
  tatbeeqDayMultiplier?: number; // Default 1x day per تطبيق (double shift)
  tatbeeqFixedAmount?: number;
  otherFixedDeduction: number;
  holidayRegion?: HolidayRegion; // Official public holidays preset (default 'eg')
  reminders?: WorkReminderSettings;
  workLocation?: WorkLocationSettings;
}

export interface DayLogEntry {
  dateIso: string; // YYYY-MM-DD
  status: DayStatus;
  shift: ShiftPeriod;
  isTatbeeq?: boolean; // تطبيق في الوردية (وردية مزدوجة)
  saharType?: SaharType; // سهر للساعة 7 (الأساسي ÷ 210 × 3.5) أو سهر للساعة 10 (الأساسي ÷ 210 × 7)
  leaveKind?: LeaveKind; // Used when status === 'paid_leave'
  checkInTime?: string; // HH:MM
  checkInTimestampMs?: number; // Real Unix epoch ms when shift started (survives phone lock/background)
  checkOutTime?: string; // HH:MM
  lateMinutes?: number;
  isCarDelay?: boolean; // تأخير سيارة الشغل (تأخير بعذر بدون خصم)
  carDelayMinutes?: number; // دقائق تأخير السيارة (اختياري)
  permissionType?: PermissionType; // 'morning' (إذن صباحي) or 'evening' (إذن مسائي)
  permissionHours?: number; // Number of permission hours taken this day
  workHours?: number; // Relevant mainly for hourly mode
  overtimeHours: number;
  dailyBonus: number;
  dailyDeduction: number;
  hasAttachment?: boolean; // Offline photo stored in IndexedDB keyed by dateIso
  attachmentName?: string;
  note?: string;
}

export interface ManualAttendancePayload {
  dateIso: string;
  checkInTime: string;
  checkOutTime: string;
  isTatbeeq: boolean;
  isCarDelay?: boolean;
  carDelayMinutes?: number;
  permissionType?: PermissionType | 'none';
  permissionHours?: number;
}

export interface SalaryTransaction {
  id: string;
  dateIso: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  type: TransactionType;
  amount: number;
  title: string;
  note?: string;
}

export interface MonthlyCommitment {
  id: string;
  title: string;
  amount: number;
  paidMonths: Record<string, boolean>; // key: monthKey (YYYY-MM)
}

export interface MonthRecord {
  monthKey: string; // YYYY-MM
  days: Record<string, DayLogEntry>; // key: YYYY-MM-DD
  manualInsurance?: number; // Optional manual per-month social insurance override
  actualReceivedSalary?: number; // Actual cash received at payday for reconciliation
  actualReceivedNote?: string;
  monthNote?: string;
}

export interface WorkSalaryState {
  schemaVersion: number;
  isDemoData: boolean;
  settings: SalarySettings;
  months: Record<string, MonthRecord>;
  transactions: SalaryTransaction[];
  commitments?: MonthlyCommitment[];
  installments?: InstallmentItem[];
  savingsGoals?: SavingsGoalItem[];
  salaryHistory?: SalaryRaiseRecord[];
  dailyExpenses?: DailyExpenseItem[];
  vaultDocs?: VaultDocumentMeta[];
  customHolidays?: CustomHolidayItem[];
  shiftTasks?: ShiftTaskItem[];
  activeMonthKey: string;
}

export const DAY_STATUS_META: Record<
  DayStatus,
  {
    label: string;
    shortLabel: string;
    bg: string;
    text: string;
    border: string;
    barBg: string;
  }
> = {
  present: {
    label: 'حضور عادي',
    shortLabel: 'حضور',
    bg: 'bg-emerald-50 dark:bg-emerald-950/40',
    text: 'text-emerald-800 dark:text-emerald-300',
    border: 'border-emerald-200 dark:border-emerald-800/70',
    barBg: 'bg-emerald-600',
  },
  half_day: {
    label: 'نص يوم',
    shortLabel: 'نص يوم',
    bg: 'bg-amber-50 dark:bg-amber-950/40',
    text: 'text-amber-800 dark:text-amber-300',
    border: 'border-amber-200 dark:border-amber-800/70',
    barBg: 'bg-amber-500',
  },
  extra_day: {
    label: 'يوم إضافي / عطلة',
    shortLabel: 'إضافي',
    bg: 'bg-indigo-50 dark:bg-indigo-950/40',
    text: 'text-indigo-800 dark:text-indigo-300',
    border: 'border-indigo-200 dark:border-indigo-800/70',
    barBg: 'bg-indigo-600',
  },
  paid_leave: {
    label: 'إجازة مدفوعة',
    shortLabel: 'إجازة',
    bg: 'bg-sky-50 dark:bg-sky-950/40',
    text: 'text-sky-800 dark:text-sky-300',
    border: 'border-sky-200 dark:border-sky-800/70',
    barBg: 'bg-sky-600',
  },
  absent: {
    label: 'غياب بدون أجر',
    shortLabel: 'غياب',
    bg: 'bg-rose-50 dark:bg-rose-950/40',
    text: 'text-rose-700 dark:text-rose-300',
    border: 'border-rose-200 dark:border-rose-800/70',
    barBg: 'bg-rose-600',
  },
  weekly_off: {
    label: 'راحة أسبوعية',
    shortLabel: 'راحة',
    bg: 'bg-slate-100 dark:bg-slate-800/70',
    text: 'text-slate-600 dark:text-slate-400',
    border: 'border-slate-200 dark:border-slate-700',
    barBg: 'bg-slate-400',
  },
};

export const LEAVE_KIND_LABELS: Record<LeaveKind, string> = {
  annual: 'سنوية',
  casual: 'عارضة',
  sick: 'مرضية',
};

export const SHIFT_PERIOD_LABELS: Record<ShiftPeriod, string> = {
  morning: 'صباحية',
  evening: 'مسائية',
  night: 'ليلية',
};

export const TRANSACTION_META: Record<
  TransactionType,
  { label: string; sign: '+' | '-'; text: string; bg: string; border: string }
> = {
  advance: {
    label: 'سلفة',
    sign: '-',
    text: 'text-amber-700 dark:text-amber-300',
    bg: 'bg-amber-50 dark:bg-amber-950/35',
    border: 'border-amber-200 dark:border-amber-800/70',
  },
  bonus: {
    label: 'مكافأة / حافز',
    sign: '+',
    text: 'text-emerald-700 dark:text-emerald-300',
    bg: 'bg-emerald-50 dark:bg-emerald-950/35',
    border: 'border-emerald-200 dark:border-emerald-800/70',
  },
  deduction: {
    label: 'خصم / جزاء',
    sign: '-',
    text: 'text-rose-700 dark:text-rose-300',
    bg: 'bg-rose-50 dark:bg-rose-950/35',
    border: 'border-rose-200 dark:border-rose-800/70',
  },
};

export const ARABIC_WEEKDAYS = [
  'الأحد',
  'الاثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
  'السبت',
];

export const CALENDAR_HEADERS_SAT_FIRST = [
  { label: 'السبت', jsDay: 6 },
  { label: 'الأحد', jsDay: 0 },
  { label: 'الاثنين', jsDay: 1 },
  { label: 'الثلاثاء', jsDay: 2 },
  { label: 'الأربعاء', jsDay: 3 },
  { label: 'الخميس', jsDay: 4 },
  { label: 'الجمعة', jsDay: 5 },
];

export const ARABIC_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

export const CURRENCY_OPTIONS = [
  { code: 'ج.م', label: 'جنيه مصري (ج.م)' },
  { code: 'ر.س', label: 'ريال سعودي (ر.س)' },
  { code: 'د.إ', label: 'درهم إماراتي (د.إ)' },
  { code: 'د.ك', label: 'دينار كويتي (د.ك)' },
  { code: 'د.أ', label: 'دينار أردني (د.أ)' },
  { code: '$', label: 'دولار ($)' },
];

export function toIsoDateLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getTodayIso(): string {
  return toIsoDateLocal(new Date());
}

export function getCurrentHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 1 + deltaMonths, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthLabelAr(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const monthName = ARABIC_MONTHS[(m - 1) % 12] ?? '';
  return `${monthName} ${y}`;
}

export function formatDayDateAr(dateIso: string): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const weekday = ARABIC_WEEKDAYS[dt.getDay()] ?? '';
  const monthName = ARABIC_MONTHS[(m - 1) % 12] ?? '';
  return `${weekday} ${d} ${monthName}`;
}

export function formatShortDayMonthAr(dateIso: string): string {
  const [, m, d] = dateIso.split('-').map(Number);
  const monthName = ARABIC_MONTHS[(m - 1) % 12] ?? '';
  return `${d} ${monthName}`;
}

export function getDaysInMonth(monthKey: string): string[] {
  const [y, m] = monthKey.split('-').map(Number);
  const total = new Date(y, m, 0).getDate();
  const list: string[] = [];
  for (let d = 1; d <= total; d++) {
    list.push(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  }
  return list;
}

/**
 * Returns all YYYY-MM-DD dates belonging to the payroll cycle for monthKey.
 * If cycleStartDay === 1 -> normal calendar month (1st to end of month).
 * If cycleStartDay > 1 (e.g. 25) -> from 25th of previous month through 24th of monthKey.
 */
export function getPayrollPeriodDates(monthKey: string, cycleStartDay = 1): string[] {
  const startDay = Math.max(1, Math.min(28, Math.round(cycleStartDay || 1)));
  if (startDay === 1) {
    return getDaysInMonth(monthKey);
  }
  const [y, m] = monthKey.split('-').map(Number);
  const prevMonthDate = new Date(y, m - 2, startDay);
  const endDate = new Date(y, m - 1, startDay - 1);
  const list: string[] = [];
  const cursor = new Date(prevMonthDate.getTime());
  while (cursor <= endDate) {
    list.push(toIsoDateLocal(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return list;
}

export function formatPayrollPeriodLabelAr(monthKey: string, cycleStartDay = 1): string {
  const base = formatMonthLabelAr(monthKey);
  const startDay = Math.max(1, Math.min(28, Math.round(cycleStartDay || 1)));
  if (startDay === 1) return base;
  const dates = getPayrollPeriodDates(monthKey, startDay);
  if (dates.length === 0) return base;
  return `${base} (${formatShortDayMonthAr(dates[0])} – ${formatShortDayMonthAr(
    dates[dates.length - 1]
  )})`;
}

export function getDayEntryFromAllMonths(
  allMonths: Record<string, MonthRecord>,
  dateIso: string
): DayLogEntry | undefined {
  const mk = dateIso.slice(0, 7);
  return allMonths[mk]?.days[dateIso];
}

export function getJsDayFromIso(dateIso: string): number {
  const [y, m, d] = dateIso.split('-').map(Number);
  return new Date(y, m - 1, d).getDay();
}

export function createDefaultReminders(): WorkReminderSettings {
  return {
    enabled: true,
    workStartTime: '22:00',
    workEndTime: '06:00',
    remindBeforeMinutes: 30,
    remindStartEnabled: true,
    remindEndEnabled: true,
    remindOvertimeStartEnabled: true,
    remindForgotCheckoutEnabled: true,
    forgotCheckoutMode: 'after_shift',
    forgotCheckoutAfterHours: 4,
    forgotCheckoutAfterMinutes: 240,
    forgotCheckoutFixedTime: '22:00',
    activeDays: [6, 0, 1, 2, 3, 4], // Sat..Thu (Fri off)
    soundEnabled: true,
    customReminders: [],
  };
}

export function createDefaultWorkLocation(): WorkLocationSettings {
  return {
    enabled: false,
    placeName: 'مقر العمل',
    latitude: null,
    longitude: null,
    radiusMeters: 150,
    autoLogOnArrive: true,
    recordArrivalTimeNote: true,
  };
}

export function createDefaultShiftPresets(): ShiftPresetsMap {
  return {
    morning: { startTime: '08:00', endTime: '16:00', allowance: 0 },
    evening: { startTime: '16:00', endTime: '00:00', allowance: 0 },
    night: { startTime: '22:00', endTime: '06:00', allowance: 0 },
  };
}

export function getNormalizedShiftPresets(settings: SalarySettings): ShiftPresetsMap {
  const defaults = createDefaultShiftPresets();
  const baseStart = settings.reminders?.workStartTime || defaults.morning.startTime;
  const baseEnd = settings.reminders?.workEndTime || defaults.morning.endTime;
  return {
    morning: {
      startTime: settings.shiftPresets?.morning?.startTime || baseStart,
      endTime: settings.shiftPresets?.morning?.endTime || baseEnd,
      allowance: 0,
    },
    evening: {
      startTime: settings.shiftPresets?.evening?.startTime || defaults.evening.startTime,
      endTime: settings.shiftPresets?.evening?.endTime || defaults.evening.endTime,
      allowance: Math.max(0, settings.shiftPresets?.evening?.allowance ?? 0),
    },
    night: {
      startTime: settings.shiftPresets?.night?.startTime || defaults.night.startTime,
      endTime: settings.shiftPresets?.night?.endTime || defaults.night.endTime,
      allowance: Math.max(0, settings.shiftPresets?.night?.allowance ?? 0),
    },
  };
}

export function createDefaultSettings(): SalarySettings {
  return {
    employeeName: '',
    jobTitle: '',
    currency: 'ج.م',
    salaryMode: 'monthly',
    baseAmount: 6500,
    workingDaysPerMonth: 26,
    dailyWorkHours: 8,
    cycleStartDay: 1,
    paydayDayOfMonth: 1,
    annualLeaveQuota: 21,
    casualLeaveQuota: 6,
    freePermissionHoursPerMonth: 4,
    overtimeCalcRule: 'after_end_time',
    regularWorkEndTime: '06:00',
    lateGraceMinutes: 15,
    lateDeductionRule: 'none',
    shiftPresets: createDefaultShiftPresets(),
    overtimeMultiplier: 1.5,
    customOvertimeHourRate: 0,
    extraDayCalcMode: 'base_divisor',
    extraDayBaseDivisor: 15,
    extraDayMultiplier: 2,
    saharBaseDivisor: 210,
    saharUntil7Multiplier: 3.5,
    saharUntil10Multiplier: 7,
    absencePenaltyMultiplier: 1,
    weeklyOffDay: 5, // Friday
    weeklyOffDays: [5],
    transportAllowance: 0,
    mealAllowance: 0,
    otherAllowance: 0,
    insuranceMode: 'fixed',
    socialInsurance: 450,
    insurancePercent: 11,
    tatbeeqCalcMode: 'normal_day',
    quarterlyBonusEnabled: true,
    quarterlyBonusMonthsRatio: 0.5,
    quarterlyBonusIntervalMonths: 3,
    quarterlyBonusStartMonth: 3,
    otherFixedDeduction: 0,
    reminders: createDefaultReminders(),
    workLocation: createDefaultWorkLocation(),
  };
}

export interface NormalizedQuarterlyBonusConfig {
  enabled: boolean;
  monthsRatio: number; // e.g., 0.5 = نصف شهر على الأساسي
  intervalMonths: number; // e.g., 3 = كل 3 شهور
  startMonth: number; // 1..12 (e.g., 3 -> months 3, 6, 9, 12)
}

export function getNormalizedQuarterlyBonus(
  settings: Pick<
    SalarySettings,
    | 'quarterlyBonusEnabled'
    | 'quarterlyBonusMonthsRatio'
    | 'quarterlyBonusIntervalMonths'
    | 'quarterlyBonusStartMonth'
  >
): NormalizedQuarterlyBonusConfig {
  const enabled = settings.quarterlyBonusEnabled !== false;
  const rawRatio = Number(settings.quarterlyBonusMonthsRatio);
  const monthsRatio = Number.isFinite(rawRatio) && rawRatio > 0 ? rawRatio : 0.5;
  const rawInterval = Math.round(Number(settings.quarterlyBonusIntervalMonths));
  const intervalMonths =
    Number.isFinite(rawInterval) && rawInterval >= 1 && rawInterval <= 12 ? rawInterval : 3;
  const rawStart = Math.round(Number(settings.quarterlyBonusStartMonth));
  const startMonth = Number.isFinite(rawStart) && rawStart >= 1 && rawStart <= 12 ? rawStart : 3;
  return { enabled, monthsRatio, intervalMonths, startMonth };
}

export function isQuarterlyBonusMonth(
  monthKey: string,
  settings: Pick<
    SalarySettings,
    | 'quarterlyBonusEnabled'
    | 'quarterlyBonusMonthsRatio'
    | 'quarterlyBonusIntervalMonths'
    | 'quarterlyBonusStartMonth'
  >
): boolean {
  const cfg = getNormalizedQuarterlyBonus(settings);
  if (!cfg.enabled) return false;
  const monthNum = Number(monthKey.slice(5, 7));
  if (!Number.isFinite(monthNum) || monthNum < 1 || monthNum > 12) return false;
  const diff = (((monthNum - cfg.startMonth) % cfg.intervalMonths) + cfg.intervalMonths) % cfg.intervalMonths;
  return diff === 0;
}

export function getQuarterlyBonusPayoutMonths(
  settings: Pick<
    SalarySettings,
    | 'quarterlyBonusEnabled'
    | 'quarterlyBonusMonthsRatio'
    | 'quarterlyBonusIntervalMonths'
    | 'quarterlyBonusStartMonth'
  >
): number[] {
  const cfg = getNormalizedQuarterlyBonus(settings);
  const months: number[] = [];
  for (let m = 1; m <= 12; m++) {
    const diff = (((m - cfg.startMonth) % cfg.intervalMonths) + cfg.intervalMonths) % cfg.intervalMonths;
    if (diff === 0) months.push(m);
  }
  return months;
}

export function getNextQuarterlyBonusInfo(
  monthKey: string,
  settings: Pick<
    SalarySettings,
    | 'quarterlyBonusEnabled'
    | 'quarterlyBonusMonthsRatio'
    | 'quarterlyBonusIntervalMonths'
    | 'quarterlyBonusStartMonth'
  >
): { nextMonthName: string; monthsUntil: number } | null {
  const cfg = getNormalizedQuarterlyBonus(settings);
  if (!cfg.enabled) return null;
  const currentMonthNum = Number(monthKey.slice(5, 7));
  if (!Number.isFinite(currentMonthNum) || currentMonthNum < 1 || currentMonthNum > 12) return null;
  for (let step = 1; step <= 12; step++) {
    const candidate = ((currentMonthNum - 1 + step) % 12) + 1;
    const diff =
      (((candidate - cfg.startMonth) % cfg.intervalMonths) + cfg.intervalMonths) %
      cfg.intervalMonths;
    if (diff === 0) {
      return {
        nextMonthName: ARABIC_MONTHS[candidate - 1] ?? `شهر ${candidate}`,
        monthsUntil: step,
      };
    }
  }
  return null;
}

export const DEFAULT_TATBEEQ_CHECKOUT_TIME = '13:00'; // 1:00 م
export const DEFAULT_TATBEEQ_PERMISSION_HOURS = 4; // 4 ساعات (قابل للتقليل لأقل من 4 ساعات)

export function getEffectiveTatbeeqCalcMode(
  settings: Pick<SalarySettings, 'tatbeeqCalcMode'>
): TatbeeqCalcMode {
  if (settings.tatbeeqCalcMode === 'fixed') return 'fixed';
  if (settings.tatbeeqCalcMode === 'multiplier') return 'multiplier';
  return 'normal_day';
}

export const DEFAULT_REGULAR_WORK_END_TIME = '06:00';

export function getRegularWorkEndTime(
  settings: Pick<SalarySettings, 'regularWorkEndTime'>
): string {
  const val = settings.regularWorkEndTime;
  if (val && /^\d{1,2}:\d{2}$/.test(val)) return val;
  return DEFAULT_REGULAR_WORK_END_TIME;
}

export function getImpliedRegularStartTime(
  regularEndHHMM: string,
  dailyWorkHours: number
): string {
  const [hStr, mStr] = (regularEndHHMM || DEFAULT_REGULAR_WORK_END_TIME).split(':');
  const h = Math.max(0, Math.min(23, parseInt(hStr, 10) || 0));
  const m = Math.max(0, Math.min(59, parseInt(mStr, 10) || 0));
  const endMins = h * 60 + m;
  const spanMins = Math.max(60, Math.round((dailyWorkHours || 8) * 60));
  const startWrapped = (((endMins - spanMins) % 1440) + 1440) % 1440;
  return `${String(Math.floor(startWrapped / 60)).padStart(2, '0')}:${String(
    startWrapped % 60
  ).padStart(2, '0')}`;
}

export interface PostEndTimeQuickOption {
  hhmm: string;
  extraMinutes: number;
  isHighlight?: boolean;
}

export function getPostEndTimeQuickOptions(
  regularEndHHMM: string
): PostEndTimeQuickOption[] {
  const [hStr, mStr] = (regularEndHHMM || DEFAULT_REGULAR_WORK_END_TIME).split(':');
  const h = Math.max(0, Math.min(23, parseInt(hStr, 10) || 0));
  const m = Math.max(0, Math.min(59, parseInt(mStr, 10) || 0));
  const baseMins = h * 60 + m;
  const offsets = [0, 30, 60, 90, 120, 150, 180, 240];
  return offsets.map((extraMinutes) => {
    const wrapped = (baseMins + extraMinutes) % 1440;
    const hhmm = `${String(Math.floor(wrapped / 60)).padStart(2, '0')}:${String(
      wrapped % 60
    ).padStart(2, '0')}`;
    return {
      hhmm,
      extraMinutes,
      isHighlight: extraMinutes === 150, // +2h 30m (e.g. 6:00 ص -> 8:30 ص)
    };
  });
}

export function getWeeklyOffDays(
  settings: Pick<SalarySettings, 'weeklyOffDay' | 'weeklyOffDays'>
): number[] {
  if (Array.isArray(settings.weeklyOffDays)) {
    const valid = settings.weeklyOffDays.filter(
      (d) => typeof d === 'number' && Number.isInteger(d) && d >= 0 && d <= 6
    );
    return Array.from(new Set(valid)).sort((a, b) => a - b);
  }
  const fallback =
    typeof settings.weeklyOffDay === 'number' &&
    settings.weeklyOffDay >= 0 &&
    settings.weeklyOffDay <= 6
      ? settings.weeklyOffDay
      : 5;
  return [fallback];
}

export function isWeeklyOffDate(
  dateIso: string,
  settings: Pick<SalarySettings, 'weeklyOffDay' | 'weeklyOffDays'>
): boolean {
  return getWeeklyOffDays(settings).includes(getJsDayFromIso(dateIso));
}

export function createEmptyMonthRecord(monthKey: string): MonthRecord {
  return {
    monthKey,
    days: {},
    monthNote: '',
  };
}

export function createCleanInitialState(): WorkSalaryState {
  const activeMonthKey = getCurrentMonthKey();
  return {
    schemaVersion: 2,
    isDemoData: false,
    settings: {
      ...createDefaultSettings(),
      baseAmount: 0,
      transportAllowance: 0,
      mealAllowance: 0,
      socialInsurance: 0,
    },
    months: {
      [activeMonthKey]: createEmptyMonthRecord(activeMonthKey),
    },
    transactions: [],
    commitments: [],
    activeMonthKey,
  };
}

export function createDemoInitialState(): WorkSalaryState {
  const activeMonthKey = getCurrentMonthKey();
  const allDates = getDaysInMonth(activeMonthKey);
  const todayIso = getTodayIso();
  const todayDayNum = Math.min(allDates.length, Math.max(12, Number(todayIso.slice(8, 10)) || 15));

  const days: Record<string, DayLogEntry> = {};
  for (let i = 0; i < todayDayNum; i++) {
    const dateIso = allDates[i];
    const jsDay = getJsDayFromIso(dateIso);
    if (jsDay === 5) {
      if (i > 6 && i <= 14) {
        days[dateIso] = {
          dateIso,
          status: 'extra_day',
          shift: 'morning',
          checkInTime: '08:00',
          checkOutTime: '16:00',
          overtimeHours: 0,
          dailyBonus: 0,
          dailyDeduction: 0,
          note: 'شغل يوم الجمعة',
        };
      } else {
        days[dateIso] = {
          dateIso,
          status: 'weekly_off',
          shift: 'morning',
          overtimeHours: 0,
          dailyBonus: 0,
          dailyDeduction: 0,
        };
      }
    } else if (i === 5) {
      days[dateIso] = {
        dateIso,
        status: 'absent',
        shift: 'morning',
        overtimeHours: 0,
        dailyBonus: 0,
        dailyDeduction: 0,
        note: 'ظرف عائلي',
      };
    } else if (i === 8) {
      days[dateIso] = {
        dateIso,
        status: 'paid_leave',
        shift: 'morning',
        leaveKind: 'annual',
        overtimeHours: 0,
        dailyBonus: 0,
        dailyDeduction: 0,
        note: 'إجازة سنوية',
      };
    } else if (i === 9) {
      days[dateIso] = {
        dateIso,
        status: 'half_day',
        shift: 'morning',
        checkInTime: '08:00',
        checkOutTime: '12:00',
        overtimeHours: 0,
        dailyBonus: 0,
        dailyDeduction: 0,
        note: 'انصراف مبكر بإذن',
      };
    } else {
      const ot = i === 2 ? 2 : i === 7 ? 3 : i === 10 ? 2 : 0;
      days[dateIso] = {
        dateIso,
        status: 'present',
        shift: 'morning',
        checkInTime: '08:00',
        checkOutTime: ot > 0 ? `${String(16 + ot).padStart(2, '0')}:00` : '16:00',
        overtimeHours: ot,
        dailyBonus: 0,
        dailyDeduction: 0,
        note: ot > 0 ? 'ساعات إضافية لتسليم الشغل' : undefined,
      };
    }
  }

  const demoTransactions: SalaryTransaction[] = [
    {
      id: 'tx_demo_1',
      dateIso: allDates[Math.min(6, allDates.length - 1)],
      monthKey: activeMonthKey,
      type: 'advance',
      amount: 500,
      title: 'سلفة منتصف الشهر',
      note: 'سلفة نقدية',
    },
    {
      id: 'tx_demo_2',
      dateIso: allDates[Math.min(10, allDates.length - 1)],
      monthKey: activeMonthKey,
      type: 'bonus',
      amount: 350,
      title: 'حافز التزام وإنتاج',
    },
    {
      id: 'tx_demo_3',
      dateIso: allDates[Math.min(8, allDates.length - 1)],
      monthKey: activeMonthKey,
      type: 'deduction',
      amount: 100,
      title: 'خصم تأخير صباحي',
    },
  ];

  const demoCommitments: MonthlyCommitment[] = [
    {
      id: 'com_demo_1',
      title: 'إيجار الشقة',
      amount: 1800,
      paidMonths: {},
    },
    {
      id: 'com_demo_2',
      title: 'فواتير كهرباء ونت ومياه',
      amount: 650,
      paidMonths: {},
    },
    {
      id: 'com_demo_3',
      title: 'قسط / جمعية شهرية',
      amount: 1000,
      paidMonths: {},
    },
  ];

  return {
    schemaVersion: 2,
    isDemoData: true,
    settings: {
      ...createDefaultSettings(),
      employeeName: 'أحمد محمود',
      jobTitle: 'فني تشغيل',
    },
    months: {
      [activeMonthKey]: {
        monthKey: activeMonthKey,
        days,
        monthNote: '',
      },
    },
    transactions: demoTransactions,
    commitments: demoCommitments,
    activeMonthKey,
  };
}
