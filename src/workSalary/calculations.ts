import {
  DAY_STATUS_META,
  DailyExpenseCategory,
  DailyExpenseItem,
  DayLogEntry,
  InstallmentItem,
  LateDeductionRule,
  MonthRecord,
  MonthlyCommitment,
  OvertimeCalcRule,
  PERMISSION_TYPE_LABELS,
  SalarySettings,
  SalaryTransaction,
  SavingsGoalItem,
  formatDayDateAr,
  formatMonthLabelAr,
  formatPayrollPeriodLabelAr,
  getDayEntryFromAllMonths,
  getEffectiveTatbeeqCalcMode,
  getJsDayFromIso,
  getNextQuarterlyBonusInfo,
  getNormalizedQuarterlyBonus,
  getNormalizedShiftPresets,
  getPayrollPeriodDates,
  getTodayIso,
  isQuarterlyBonusMonth,
  isWeeklyOffDate,
} from './types';
import { parseTimeToMinutes } from './reminderUtils';
import { triggerMobileSafeDownload } from './mobileUtils';

export interface MonthlyPayrollSummary {
  monthKey: string;
  periodStartIso: string;
  periodEndIso: string;
  presentDays: number;
  halfDays: number;
  extraDays: number;
  paidLeaveDays: number;
  absentDays: number;
  weeklyOffDays: number;
  loggedDaysCount: number;
  totalDaysInMonth: number;
  totalWorkedDaysEquivalent: number;
  totalWorkHours: number;
  totalOvertimeHours: number;
  netBillableOvertimeHours: number;
  totalLateMinutes: number;
  carDelayCount: number;
  totalCarDelayMinutes: number;

  // Permissions (أذونات صباحية / مسائية)
  freePermissionQuota: number;
  totalPermissionHours: number;
  morningPermissionHours: number;
  eveningPermissionHours: number;
  permissionCount: number;
  freePermissionUsed: number;
  freePermissionRemaining: number;
  excessPermissionHours: number;
  permissionDeductedFromOvertime: number;
  excessPermissionSalaryDeduction: number;

  // Derived rates
  effectiveDailyRate: number;
  effectiveHourlyRate: number;
  effectiveOvertimeHourRate: number;
  effectiveExtraDayRate: number;
  sahar7Rate: number;
  sahar10Rate: number;

  // Earnings
  basePay: number;
  monthlyIncentive: number;
  allowancesTotal: number;
  shiftAllowancesTotal: number;
  tatbeeqCount: number;
  tatbeeqPay: number;
  sahar7Count: number;
  sahar10Count: number;
  saharPay: number;
  overtimePay: number;
  extraDaysPay: number;
  dailyBonusesTotal: number;
  ledgerBonusesTotal: number;
  totalBonuses: number;
  isQuarterlyBonusMonth: boolean;
  quarterlyBonusPay: number;
  quarterlyBonusFullAmount: number;
  quarterlyBonusMonthsRatio: number;
  quarterlyBonusIntervalMonths: number;
  quarterlyBonusNextMonthName?: string;
  quarterlyBonusMonthsUntilNext?: number;
  grossEarnings: number;

  // Deductions
  absenceDeduction: number;
  halfDayDeduction: number;
  latePenaltyDaysCount: number;
  latePolicyDeduction: number;
  socialInsuranceDeduction: number;
  incomeTaxDeduction: number;
  incomeTaxBracketLabel?: string;
  otherFixedDeduction: number;
  fixedDeductionsTotal: number;
  dailyDeductionsTotal: number;
  ledgerDeductionsTotal: number;
  advancesTotal: number;
  totalDeductions: number;

  // Final Net
  netSalary: number;
}

export interface AutoEgyptianTaxResult {
  monthlyTax: number;
  annualTax: number;
  annualTaxableIncome: number;
  bracketLabel: string;
}

/**
 * Automatic Egyptian Payroll Income Tax (Law No. 7 of 2024 — ضريبة كسب العمل):
 * Deducts employee social insurance + 20,000 EGP annual personal exemption,
 * then applies progressive brackets (0% up to 40,000 EGP = 60,000 EGP total exempt/year).
 */
export function computeAutoEgyptianMonthlyTax(
  monthlyGrossEarnings: number,
  monthlySocialInsurance: number
): AutoEgyptianTaxResult {
  const annualGross = Math.max(0, monthlyGrossEarnings) * 12;
  const annualInsurance = Math.max(0, monthlySocialInsurance) * 12;
  const personalExemption = 20000;
  const annualTaxable = Math.max(0, annualGross - annualInsurance - personalExemption);

  if (annualTaxable <= 40000) {
    return {
      monthlyTax: 0,
      annualTax: 0,
      annualTaxableIncome: round2(annualTaxable),
      bracketLabel: 'معفى من الضريبة (أقل من 60 ألف سنوياً)',
    };
  }

  let annualTax = 0;
  let bracketLabel = 'شريحة 10%';

  if (annualTaxable <= 600000) {
    const s2 = Math.max(0, Math.min(annualTaxable, 55000) - 40000);
    const s3 = Math.max(0, Math.min(annualTaxable, 70000) - 55000);
    const s4 = Math.max(0, Math.min(annualTaxable, 200000) - 70000);
    const s5 = Math.max(0, Math.min(annualTaxable, 400000) - 200000);
    const s6 = Math.max(0, annualTaxable - 400000);
    annualTax = s2 * 0.1 + s3 * 0.15 + s4 * 0.2 + s5 * 0.225 + s6 * 0.25;

    if (annualTaxable <= 55000) bracketLabel = 'شريحة 10%';
    else if (annualTaxable <= 70000) bracketLabel = 'شريحة 15%';
    else if (annualTaxable <= 200000) bracketLabel = 'شريحة 20%';
    else if (annualTaxable <= 400000) bracketLabel = 'شريحة 22.5%';
    else bracketLabel = 'شريحة 25%';
  } else if (annualTaxable <= 700000) {
    annualTax =
      55000 * 0.1 +
      15000 * 0.15 +
      130000 * 0.2 +
      200000 * 0.225 +
      (annualTaxable - 400000) * 0.25;
    bracketLabel = 'شريحة 25%';
  } else if (annualTaxable <= 800000) {
    annualTax =
      70000 * 0.15 +
      130000 * 0.2 +
      200000 * 0.225 +
      (annualTaxable - 400000) * 0.25;
    bracketLabel = 'شريحة 25%';
  } else if (annualTaxable <= 900000) {
    annualTax =
      200000 * 0.2 +
      200000 * 0.225 +
      (annualTaxable - 400000) * 0.25;
    bracketLabel = 'شريحة 25%';
  } else if (annualTaxable <= 1200000) {
    annualTax = 400000 * 0.225 + (annualTaxable - 400000) * 0.25;
    bracketLabel = 'شريحة 25%';
  } else {
    annualTax = 1200000 * 0.25 + (annualTaxable - 1200000) * 0.275;
    bracketLabel = 'شريحة 27.5%';
  }

  return {
    monthlyTax: round2(annualTax / 12),
    annualTax: round2(annualTax),
    annualTaxableIncome: round2(annualTaxable),
    bracketLabel,
  };
}

export interface AnnualPayrollSummary {
  year: string;
  monthsCount: number;
  totalNetSalary: number;
  averageNetSalary: number;
  totalGrossEarnings: number;
  totalOvertimeHours: number;
  totalAdvances: number;
  totalPermissionHours: number;
  totalAbsentDays: number;
}

export interface AnnualLeaveBalance {
  year: string;
  annualQuota: number;
  annualUsed: number;
  annualRemaining: number;
  casualQuota: number;
  casualUsed: number;
  casualRemaining: number;
  sickUsed: number;
}

export interface ShiftTimeCalculation {
  workedHours: number;
  overtimeHours: number;
  lateMinutes: number;
}

export function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function formatMoney(amount: number, currency: string): string {
  const safe = Number.isFinite(amount) ? round2(amount) : 0;
  const formatted = safe.toLocaleString('en-US', {
    minimumFractionDigits: Number.isInteger(safe) ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${formatted} ${currency}`;
}

export function formatCleanNum(val: number): string {
  const r = round2(val);
  return Number.isInteger(r) ? String(r) : r.toFixed(1).replace(/\.0$/, '');
}

/**
 * Formats decimal hours cleanly in Arabic exact hours & minutes (e.g., 1.25 -> "1 س 15 د", 0.0167 -> "1 د")
 * so counters never show confusing decimal fractions like "9.15".
 */
export function formatHoursToHrMinAr(hours: number): string {
  const totalMins = Math.max(0, Math.round((Number.isFinite(hours) ? hours : 0) * 60));
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  if (h === 0) return `${m} د`;
  if (m === 0) return `${h} س`;
  return `${h} س ${m} د`;
}

export interface CompanyExtraAndSaharRates {
  extraDayCalcMode: 'base_divisor' | 'multiplier';
  extraDayBaseDivisor: number;
  extraDayRate: number;
  saharBaseDivisor: number;
  saharUntil7Multiplier: number;
  saharUntil10Multiplier: number;
  sahar7Rate: number;
  sahar10Rate: number;
}

/**
 * Computes exact Saturday/Friday extra-day payout and Sahar (until 7 PM / until 10 PM) rates:
 * - Saturday/Friday default: baseAmount / 15
 * - Sahar until 7: (baseAmount / 210) * 3.5
 * - Sahar until 10: (baseAmount / 210) * 7
 */
export function computeCompanyExtraAndSaharRates(
  settings: SalarySettings
): CompanyExtraAndSaharRates {
  const base = Math.max(0, settings.baseAmount || 0);
  const workingDaysDivisor = Math.max(1, settings.workingDaysPerMonth || 26);
  const effectiveDailyRate = base / workingDaysDivisor;

  const extraDayCalcMode = settings.extraDayCalcMode === 'multiplier' ? 'multiplier' : 'base_divisor';
  const extraDayBaseDivisor = Math.max(1, settings.extraDayBaseDivisor ?? 15);
  const extraDayRate =
    extraDayCalcMode === 'base_divisor'
      ? base / extraDayBaseDivisor
      : effectiveDailyRate * Math.max(1, settings.extraDayMultiplier || 2);

  const saharBaseDivisor = Math.max(1, settings.saharBaseDivisor ?? 210);
  const saharUntil7Multiplier = Math.max(0, settings.saharUntil7Multiplier ?? 3.5);
  const saharUntil10Multiplier = Math.max(0, settings.saharUntil10Multiplier ?? 7);
  const sahar7Rate = (base / saharBaseDivisor) * saharUntil7Multiplier;
  const sahar10Rate = (base / saharBaseDivisor) * saharUntil10Multiplier;

  return {
    extraDayCalcMode,
    extraDayBaseDivisor,
    extraDayRate,
    saharBaseDivisor,
    saharUntil7Multiplier,
    saharUntil10Multiplier,
    sahar7Rate,
    sahar10Rate,
  };
}

/**
 * Returns the span in hours between official work start and end times (handles overnight shifts).
 */
export function getOfficialShiftSpanHours(
  startHHMM: string,
  endHHMM: string
): number {
  const startMins = parseTimeToMinutes(startHHMM || '08:00');
  let endMins = parseTimeToMinutes(endHHMM || '17:00');
  if (endMins <= startMins) {
    endMins += 1440;
  }
  return round2((endMins - startMins) / 60);
}

/**
 * Calculates total worked hours, automatic overtime hours, and late minutes
 * from check-in & check-out HH:MM strings (supports overnight/night shifts).
 * - 'after_end_time': overtime is any time worked past official expectedEndHHMM (e.g., 17:00).
 * - 'after_daily_hours': overtime is any total duration exceeding dailyWorkHours (e.g., 8h).
 */
export function calculateShiftTimes(
  checkInHHMM: string,
  checkOutHHMM: string,
  expectedStartHHMM: string,
  dailyWorkHours: number,
  expectedEndHHMM?: string,
  overtimeCalcRule: OvertimeCalcRule = 'after_end_time'
): ShiftTimeCalculation {
  const expectedStart = parseTimeToMinutes(expectedStartHHMM || '08:00');
  let expectedEnd = parseTimeToMinutes(expectedEndHHMM || '17:00');
  if (expectedEnd <= expectedStart) {
    expectedEnd += 1440;
  }

  let inMins = parseTimeToMinutes(checkInHHMM);
  let outMins = parseTimeToMinutes(checkOutHHMM);
  if (expectedEnd > 1440 && inMins < expectedStart - 360) {
    inMins += 1440;
  }
  if (outMins <= inMins) {
    outMins += 1440; // Overnight shift crossing midnight
  }

  const workedMins = Math.max(0, outMins - inMins);
  const workedHours = Math.round((workedMins / 60) * 10000) / 10000;

  let rawExtraMins = 0;
  if (overtimeCalcRule === 'after_end_time' && expectedEndHHMM) {
    rawExtraMins = Math.max(0, outMins - expectedEnd);
  } else {
    const standardMins = Math.max(60, (dailyWorkHours || 8) * 60);
    rawExtraMins = Math.max(0, workedMins - standardMins);
  }
  const overtimeHours = rawExtraMins > 0 ? Math.round((rawExtraMins / 60) * 10000) / 10000 : 0;

  // Compute late arrival minutes relative to configured workStartTime (ignore if > 4h diff e.g. different shift)
  const diffFromExpected = inMins - expectedStart;
  const lateMinutes =
    diffFromExpected > 0 && diffFromExpected <= 240 ? diffFromExpected : 0;

  return { workedHours, overtimeHours, lateMinutes };
}

/**
 * Computes how many days remain until the next payday.
 */
export function computeDaysUntilPayday(paydayDayOfMonth = 1): {
  daysLeft: number;
  label: string;
} {
  const targetDay = Math.max(1, Math.min(31, Math.round(paydayDayOfMonth || 1)));
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const makeClampedDate = (year: number, monthIndex: number, day: number) => {
    const lastDay = new Date(year, monthIndex + 1, 0).getDate();
    return new Date(year, monthIndex, Math.min(day, lastDay));
  };

  let nextPayday = makeClampedDate(today.getFullYear(), today.getMonth(), targetDay);
  if (nextPayday < today) {
    nextPayday = makeClampedDate(today.getFullYear(), today.getMonth() + 1, targetDay);
  }

  const diffDays = Math.round((nextPayday.getTime() - today.getTime()) / 86400000);
  if (diffDays === 0) {
    return { daysLeft: 0, label: 'النهاردة يوم القبض!' };
  }
  if (diffDays === 1) {
    return { daysLeft: 1, label: 'بكرة يوم القبض' };
  }
  return { daysLeft: diffDays, label: `فاضل ${diffDays} يوم على القبض` };
}

/**
 * Calculates annual & casual leave balances for a given calendar year across all saved months.
 */
export function computeAnnualLeaveBalance(
  settings: SalarySettings,
  allMonths: Record<string, MonthRecord>,
  year: string
): AnnualLeaveBalance {
  const annualQuota = Math.max(0, settings.annualLeaveQuota ?? 21);
  const casualQuota = Math.max(0, settings.casualLeaveQuota ?? 6);
  let annualUsed = 0;
  let casualUsed = 0;
  let sickUsed = 0;

  for (const [mk, rec] of Object.entries(allMonths)) {
    if (!mk.startsWith(`${year}-`)) continue;
    for (const entry of Object.values(rec.days)) {
      if (entry.status !== 'paid_leave') continue;
      if (entry.leaveKind === 'casual') casualUsed += 1;
      else if (entry.leaveKind === 'sick') sickUsed += 1;
      else annualUsed += 1;
    }
  }

  return {
    year,
    annualQuota,
    annualUsed,
    annualRemaining: Math.max(0, annualQuota - annualUsed),
    casualQuota,
    casualUsed,
    casualRemaining: Math.max(0, casualQuota - casualUsed),
    sickUsed,
  };
}

export function computeCommitmentsSummary(
  commitments: MonthlyCommitment[] | undefined,
  monthKey: string
): { total: number; paid: number; remaining: number } {
  const list = commitments ?? [];
  let total = 0;
  let paid = 0;
  for (const c of list) {
    const amt = Math.max(0, c.amount || 0);
    total += amt;
    if (c.paidMonths?.[monthKey]) paid += amt;
  }
  return {
    total: round2(total),
    paid: round2(paid),
    remaining: round2(total - paid),
  };
}

export function computeInstallmentsSummary(
  installments: InstallmentItem[] | undefined,
  monthKey: string
): {
  activeCount: number;
  completedCount: number;
  monthlyTotal: number;
  monthlyPaid: number;
  monthlyRemaining: number;
  totalRemainingDebt: number;
} {
  const list = installments ?? [];
  let activeCount = 0;
  let completedCount = 0;
  let monthlyTotal = 0;
  let monthlyPaid = 0;
  let totalRemainingDebt = 0;

  for (const item of list) {
    const amt = Math.max(0, item.monthlyAmount || 0);
    const totalM = Math.max(1, Math.round(item.totalMonths || 1));
    const paidCount = Math.max(0, Math.min(totalM, Math.round(item.paidMonthsCount || 0)));
    const isCompleted = paidCount >= totalM;
    const paidThisMonth = Boolean(item.paidMonthKeys?.[monthKey]);

    if (isCompleted) {
      completedCount += 1;
      if (paidThisMonth) {
        monthlyTotal += amt;
        monthlyPaid += amt;
      }
    } else {
      activeCount += 1;
      monthlyTotal += amt;
      if (paidThisMonth) monthlyPaid += amt;
      totalRemainingDebt += (totalM - paidCount) * amt;
    }
  }

  return {
    activeCount,
    completedCount,
    monthlyTotal: round2(monthlyTotal),
    monthlyPaid: round2(monthlyPaid),
    monthlyRemaining: round2(monthlyTotal - monthlyPaid),
    totalRemainingDebt: round2(totalRemainingDebt),
  };
}

export function computeMonthlyPayroll(
  settings: SalarySettings,
  allMonths: Record<string, MonthRecord>,
  monthKey: string,
  allTransactions: SalaryTransaction[]
): MonthlyPayrollSummary {
  const cycleStartDay = Math.max(1, Math.min(28, settings.cycleStartDay ?? 1));
  const allDates = getPayrollPeriodDates(monthKey, cycleStartDay);
  const totalDaysInMonth = allDates.length;
  const periodStartIso = allDates[0] ?? `${monthKey}-01`;
  const periodEndIso = allDates[allDates.length - 1] ?? `${monthKey}-28`;
  const activeMonthMeta = allMonths[monthKey];

  let presentDays = 0;
  let halfDays = 0;
  let extraDays = 0;
  let paidLeaveDays = 0;
  let absentDays = 0;
  let weeklyOffDays = 0;
  let loggedDaysCount = 0;
  let totalWorkHours = 0;
  let totalOvertimeHours = 0;
  let totalLateMinutes = 0;
  let carDelayCount = 0;
  let totalCarDelayMinutes = 0;
  let totalPermissionHours = 0;
  let morningPermissionHours = 0;
  let eveningPermissionHours = 0;
  let permissionCount = 0;
  let dailyBonusesTotal = 0;
  let dailyDeductionsTotal = 0;
  let shiftAllowancesTotal = 0;
  let tatbeeqCount = 0;
  let sahar7Count = 0;
  let sahar10Count = 0;
  let latePenaltyDaysCount = 0;
  let billableExcessLateMinutes = 0;

  const shiftPresets = getNormalizedShiftPresets(settings);
  const lateGraceMinutes = Math.max(0, settings.lateGraceMinutes ?? 15);
  const lateRule: LateDeductionRule = settings.lateDeductionRule ?? 'none';

  for (const dateIso of allDates) {
    const entry: DayLogEntry | undefined = getDayEntryFromAllMonths(allMonths, dateIso);
    if (!entry) continue;
    loggedDaysCount += 1;

    const hrs =
      entry.workHours !== undefined && entry.workHours >= 0
        ? entry.workHours
        : entry.status === 'half_day'
        ? settings.dailyWorkHours / 2
        : entry.status === 'present' || entry.status === 'extra_day'
        ? settings.dailyWorkHours
        : 0;

    const shiftAllow = Math.max(0, shiftPresets[entry.shift]?.allowance ?? 0);

    const isRestDayWork = isWeeklyOffDate(entry.dateIso, settings);

    if (entry.status === 'present') {
      if (isRestDayWork) {
        // Working on any selected weekly rest day automatically counts as an extra overtime day
        extraDays += 1;
      } else {
        presentDays += 1;
      }
      totalWorkHours += hrs;
      shiftAllowancesTotal += shiftAllow;
      if (entry.isTatbeeq) tatbeeqCount += 1;
      if (entry.saharType === 'until_7') sahar7Count += 1;
      else if (entry.saharType === 'until_10') sahar10Count += 1;
    } else if (entry.status === 'half_day') {
      if (isRestDayWork) {
        extraDays += 0.5;
      } else {
        halfDays += 1;
      }
      totalWorkHours += hrs;
      shiftAllowancesTotal += shiftAllow * 0.5;
      if (entry.isTatbeeq) tatbeeqCount += 1;
      if (entry.saharType === 'until_7') sahar7Count += 1;
      else if (entry.saharType === 'until_10') sahar10Count += 1;
    } else if (entry.status === 'extra_day') {
      extraDays += 1;
      totalWorkHours += hrs;
      shiftAllowancesTotal += shiftAllow;
      if (entry.isTatbeeq) tatbeeqCount += 1;
      if (entry.saharType === 'until_7') sahar7Count += 1;
      else if (entry.saharType === 'until_10') sahar10Count += 1;
    } else if (entry.status === 'paid_leave') {
      paidLeaveDays += 1;
    } else if (entry.status === 'absent') {
      absentDays += 1;
    } else if (entry.status === 'weekly_off') {
      weeklyOffDays += 1;
    }

    totalOvertimeHours += Math.max(0, entry.overtimeHours || 0);
    const dayLate = Math.max(0, entry.lateMinutes || 0);
    totalLateMinutes += dayLate;
    const isCarDelayDay = Boolean(entry.isCarDelay || (entry.carDelayMinutes && entry.carDelayMinutes > 0));
    if (
      isCarDelayDay &&
      (entry.status === 'present' || entry.status === 'half_day' || entry.status === 'extra_day')
    ) {
      carDelayCount += 1;
      totalCarDelayMinutes += Math.max(0, Math.round(entry.carDelayMinutes || 0));
    }
    if (
      lateRule !== 'none' &&
      !isCarDelayDay &&
      (entry.status === 'present' || entry.status === 'half_day' || entry.status === 'extra_day') &&
      dayLate > lateGraceMinutes
    ) {
      latePenaltyDaysCount += 1;
      billableExcessLateMinutes += dayLate - lateGraceMinutes;
    }

    if (entry.permissionType && entry.permissionHours && entry.permissionHours > 0) {
      const pHrs = Math.max(0, entry.permissionHours);
      totalPermissionHours += pHrs;
      permissionCount += 1;
      if (entry.permissionType === 'morning') morningPermissionHours += pHrs;
      else eveningPermissionHours += pHrs;
    }
    dailyBonusesTotal += Math.max(0, entry.dailyBonus || 0);
    dailyDeductionsTotal += Math.max(0, entry.dailyDeduction || 0);
  }

  const workingDaysDivisor = Math.max(1, settings.workingDaysPerMonth || 26);
  const dailyHoursDivisor = Math.max(1, settings.dailyWorkHours || 8);

  const effectiveDailyRate = settings.baseAmount / workingDaysDivisor;
  const effectiveHourlyRate = effectiveDailyRate / dailyHoursDivisor;

  const effectiveOvertimeHourRate =
    settings.customOvertimeHourRate > 0
      ? settings.customOvertimeHourRate
      : effectiveHourlyRate * Math.max(0.5, settings.overtimeMultiplier || 1.5);

  const monthTransactions = allTransactions.filter((t) =>
    cycleStartDay === 1
      ? t.monthKey === monthKey
      : t.dateIso >= periodStartIso && t.dateIso <= periodEndIso
  );

  const advancesTotal = round2(
    monthTransactions
      .filter((t) => t.type === 'advance')
      .reduce((sum, t) => sum + Math.max(0, t.amount), 0)
  );
  const ledgerBonusesTotal = round2(
    monthTransactions
      .filter((t) => t.type === 'bonus')
      .reduce((sum, t) => sum + Math.max(0, t.amount), 0)
  );
  const ledgerDeductionsTotal = round2(
    monthTransactions
      .filter((t) => t.type === 'deduction')
      .reduce((sum, t) => sum + Math.max(0, t.amount), 0)
  );

  const basePay = round2(settings.baseAmount);
  const companyRates = computeCompanyExtraAndSaharRates(settings);
  const absenceDeduction = round2(
    absentDays * effectiveDailyRate * Math.max(0, settings.absencePenaltyMultiplier ?? 1)
  );
  const halfDayDeduction = round2(halfDays * 0.5 * effectiveDailyRate);
  const extraDaysPay = round2(extraDays * companyRates.extraDayRate);
  const saharPay = round2(
    sahar7Count * companyRates.sahar7Rate + sahar10Count * companyRates.sahar10Rate
  );

  // Permissions rule: first X hours (default 4h) per month are free;
  // any excess hours are deducted from overtime hours first, then remaining (if any) from salary at regular hourly rate.
  const freePermissionQuota = Math.max(0, settings.freePermissionHoursPerMonth ?? 4);
  const roundedTotalPerm = round2(totalPermissionHours);
  const freePermissionUsed = round2(Math.min(roundedTotalPerm, freePermissionQuota));
  const freePermissionRemaining = round2(Math.max(0, freePermissionQuota - roundedTotalPerm));
  const excessPermissionHours = round2(Math.max(0, roundedTotalPerm - freePermissionQuota));
  const permissionDeductedFromOvertime = round2(
    Math.min(round2(totalOvertimeHours), excessPermissionHours)
  );
  const netBillableOvertimeHours = round2(
    Math.max(0, round2(totalOvertimeHours) - permissionDeductedFromOvertime)
  );
  const unmatchedExcessPermissionHours = round2(
    Math.max(0, excessPermissionHours - permissionDeductedFromOvertime)
  );
  const excessPermissionSalaryDeduction = round2(
    unmatchedExcessPermissionHours * effectiveHourlyRate
  );

  const monthlyIncentive = round2(Math.max(0, settings.monthlyIncentive || 0));

  const allowancesTotal = round2(Math.max(0, settings.otherAllowance || 0));
  const roundedShiftAllowances = round2(shiftAllowancesTotal);

  const tatbeeqMode = getEffectiveTatbeeqCalcMode(settings);
  const tatbeeqPay =
    tatbeeqCount > 0 && tatbeeqMode !== 'normal_day'
      ? tatbeeqMode === 'fixed'
        ? round2(tatbeeqCount * Math.max(0, settings.tatbeeqFixedAmount || 0))
        : round2(tatbeeqCount * effectiveDailyRate * Math.max(0.25, settings.tatbeeqDayMultiplier ?? 1))
      : 0;

  const overtimePay = round2(netBillableOvertimeHours * effectiveOvertimeHourRate);
  const totalBonuses = round2(dailyBonusesTotal + ledgerBonusesTotal);

  const quarterlyCfg = getNormalizedQuarterlyBonus(settings);
  const quarterlyBonusFullAmount = quarterlyCfg.enabled
    ? round2(Math.max(0, settings.baseAmount || 0) * quarterlyCfg.monthsRatio)
    : 0;
  const isQuarterlyBonusMonthNow = isQuarterlyBonusMonth(monthKey, settings);
  const quarterlyBonusPay = isQuarterlyBonusMonthNow ? quarterlyBonusFullAmount : 0;
  const nextQuarterlyInfo =
    quarterlyCfg.enabled && !isQuarterlyBonusMonthNow
      ? getNextQuarterlyBonusInfo(monthKey, settings)
      : null;

  const grossEarnings = round2(
    basePay +
      monthlyIncentive +
      allowancesTotal +
      roundedShiftAllowances +
      tatbeeqPay +
      saharPay +
      overtimePay +
      extraDaysPay +
      totalBonuses +
      quarterlyBonusPay
  );

  let latePolicyDeduction = 0;
  if (lateRule === 'per_minute') {
    latePolicyDeduction = round2((billableExcessLateMinutes / 60) * effectiveHourlyRate);
  } else if (lateRule === 'quarter_day') {
    latePolicyDeduction = round2(latePenaltyDaysCount * effectiveDailyRate * 0.25);
  } else if (lateRule === 'half_day') {
    latePolicyDeduction = round2(latePenaltyDaysCount * effectiveDailyRate * 0.5);
  }

  const socialInsuranceDeduction =
    activeMonthMeta?.manualInsurance !== undefined
      ? round2(Math.max(0, activeMonthMeta.manualInsurance))
      : settings.insuranceMode === 'percent'
      ? round2(basePay * (Math.max(0, settings.insurancePercent ?? 0) / 100))
      : round2(Math.max(0, settings.socialInsurance || 0));

  let incomeTaxDeduction = 0;
  let incomeTaxBracketLabel: string | undefined;

  if (settings.taxMode === 'auto_eg') {
    const autoTax = computeAutoEgyptianMonthlyTax(grossEarnings, socialInsuranceDeduction);
    incomeTaxDeduction = autoTax.monthlyTax;
    incomeTaxBracketLabel = autoTax.bracketLabel;
  } else if (settings.taxMode === 'fixed') {
    incomeTaxDeduction = round2(Math.max(0, settings.incomeTaxFixed || 0));
  } else if (settings.taxMode === 'percent') {
    incomeTaxDeduction = round2(
      grossEarnings * (Math.max(0, settings.incomeTaxPercent || 0) / 100)
    );
  }

  const otherFixedDeduction = round2(Math.max(0, settings.otherFixedDeduction || 0));
  const fixedDeductionsTotal = round2(
    socialInsuranceDeduction + incomeTaxDeduction + otherFixedDeduction
  );

  const totalDeductions = round2(
    absenceDeduction +
      halfDayDeduction +
      latePolicyDeduction +
      fixedDeductionsTotal +
      dailyDeductionsTotal +
      ledgerDeductionsTotal +
      excessPermissionSalaryDeduction +
      advancesTotal
  );

  const netSalary = round2(grossEarnings - totalDeductions);
  const totalWorkedDaysEquivalent = round2(presentDays + halfDays * 0.5 + extraDays);

  return {
    monthKey,
    periodStartIso,
    periodEndIso,
    presentDays,
    halfDays,
    extraDays,
    paidLeaveDays,
    absentDays,
    weeklyOffDays,
    loggedDaysCount,
    totalDaysInMonth,
    totalWorkedDaysEquivalent,
    totalWorkHours: round2(totalWorkHours),
    totalOvertimeHours: round2(totalOvertimeHours),
    netBillableOvertimeHours,
    totalLateMinutes,
    carDelayCount,
    totalCarDelayMinutes,
    freePermissionQuota,
    totalPermissionHours: roundedTotalPerm,
    morningPermissionHours: round2(morningPermissionHours),
    eveningPermissionHours: round2(eveningPermissionHours),
    permissionCount,
    freePermissionUsed,
    freePermissionRemaining,
    excessPermissionHours,
    permissionDeductedFromOvertime,
    excessPermissionSalaryDeduction,
    effectiveDailyRate: round2(effectiveDailyRate),
    effectiveHourlyRate: round2(effectiveHourlyRate),
    effectiveOvertimeHourRate: round2(effectiveOvertimeHourRate),
    effectiveExtraDayRate: round2(companyRates.extraDayRate),
    sahar7Rate: round2(companyRates.sahar7Rate),
    sahar10Rate: round2(companyRates.sahar10Rate),
    basePay,
    monthlyIncentive,
    allowancesTotal,
    shiftAllowancesTotal: roundedShiftAllowances,
    tatbeeqCount,
    tatbeeqPay,
    sahar7Count,
    sahar10Count,
    saharPay,
    overtimePay,
    extraDaysPay,
    dailyBonusesTotal: round2(dailyBonusesTotal),
    ledgerBonusesTotal,
    totalBonuses,
    isQuarterlyBonusMonth: isQuarterlyBonusMonthNow,
    quarterlyBonusPay,
    quarterlyBonusFullAmount,
    quarterlyBonusMonthsRatio: quarterlyCfg.monthsRatio,
    quarterlyBonusIntervalMonths: quarterlyCfg.intervalMonths,
    quarterlyBonusNextMonthName: nextQuarterlyInfo?.nextMonthName,
    quarterlyBonusMonthsUntilNext: nextQuarterlyInfo?.monthsUntil,
    grossEarnings,
    absenceDeduction,
    halfDayDeduction,
    latePenaltyDaysCount,
    latePolicyDeduction,
    socialInsuranceDeduction,
    incomeTaxDeduction,
    incomeTaxBracketLabel,
    otherFixedDeduction,
    fixedDeductionsTotal,
    dailyDeductionsTotal: round2(dailyDeductionsTotal),
    ledgerDeductionsTotal,
    advancesTotal,
    totalDeductions,
    netSalary,
  };
}

/**
 * Aggregates full-year earnings, overtime, advances, permissions, and absences across all saved months of a year.
 */
export function computeAnnualPayrollSummary(
  settings: SalarySettings,
  allMonths: Record<string, MonthRecord>,
  allTransactions: SalaryTransaction[],
  year: string
): AnnualPayrollSummary {
  const yearKeys = Object.keys(allMonths)
    .filter((mk) => mk.startsWith(`${year}-`))
    .sort();

  let totalNetSalary = 0;
  let totalGrossEarnings = 0;
  let totalOvertimeHours = 0;
  let totalAdvances = 0;
  let totalPermissionHours = 0;
  let totalAbsentDays = 0;

  for (const mk of yearKeys) {
    const s = computeMonthlyPayroll(settings, allMonths, mk, allTransactions);
    totalNetSalary += s.netSalary;
    totalGrossEarnings += s.grossEarnings;
    totalOvertimeHours += s.netBillableOvertimeHours;
    totalAdvances += s.advancesTotal;
    totalPermissionHours += s.totalPermissionHours;
    totalAbsentDays += s.absentDays;
  }

  const monthsCount = yearKeys.length;
  return {
    year,
    monthsCount,
    totalNetSalary: round2(totalNetSalary),
    averageNetSalary: monthsCount > 0 ? round2(totalNetSalary / monthsCount) : 0,
    totalGrossEarnings: round2(totalGrossEarnings),
    totalOvertimeHours: round2(totalOvertimeHours),
    totalAdvances: round2(totalAdvances),
    totalPermissionHours: round2(totalPermissionHours),
    totalAbsentDays,
  };
}

export function buildWhatsappPayslip(
  settings: SalarySettings,
  summary: MonthlyPayrollSummary
): string {
  const c = settings.currency;
  const periodTitle = formatPayrollPeriodLabelAr(summary.monthKey, settings.cycleStartDay ?? 1);
  const lines: string[] = [];
  lines.push(`*كشف حضوري — ${periodTitle}*`);
  if (settings.employeeName.trim()) {
    lines.push(
      `الاسم: ${settings.employeeName.trim()}${
        settings.jobTitle.trim() ? ` (${settings.jobTitle.trim()})` : ''
      }`
    );
  }
  lines.push('────────────────');
  lines.push(
    `الحضور: ${summary.presentDays} يوم${
      summary.halfDays > 0 ? ` · نص يوم: ${summary.halfDays}` : ''
    }${summary.extraDays > 0 ? ` · أيام إضافية: ${summary.extraDays}` : ''}${
      summary.absentDays > 0 ? ` · غياب: ${summary.absentDays}` : ''
    }`
  );
  if (summary.totalOvertimeHours > 0) {
    lines.push(
      summary.permissionDeductedFromOvertime > 0
        ? `ساعات الإضافي: ${formatCleanNum(summary.totalOvertimeHours)} س − ${formatCleanNum(
            summary.permissionDeductedFromOvertime
          )} س أذونات = ${formatCleanNum(summary.netBillableOvertimeHours)} س صافي`
        : `ساعات الإضافي: ${formatCleanNum(summary.totalOvertimeHours)} ساعة`
    );
  }
  if (summary.totalPermissionHours > 0) {
    lines.push(
      `الأذونات: ${formatCleanNum(summary.totalPermissionHours)} س (مجاني: ${formatCleanNum(
        summary.freePermissionUsed
      )}/${formatCleanNum(summary.freePermissionQuota)} س${
        summary.permissionDeductedFromOvertime > 0
          ? ` · خُصم ${formatCleanNum(summary.permissionDeductedFromOvertime)} س من الإضافي`
          : ''
      })`
    );
  }
  if (summary.totalLateMinutes > 0) {
    lines.push(`إجمالي التأخير: ${summary.totalLateMinutes} دقيقة`);
  }
  if (summary.carDelayCount > 0) {
    lines.push(
      `تأخير سيارة: ${summary.carDelayCount} يوم${
        summary.totalCarDelayMinutes > 0 ? ` (${summary.totalCarDelayMinutes} دقيقة · بدون خصم)` : ' (بدون خصم)'
      }`
    );
  }
  lines.push('');
  lines.push('*المستحقات:*');
  lines.push(`• الأساسي: ${formatMoney(summary.basePay, c)}`);
  if (summary.monthlyIncentive > 0) {
    lines.push(`• الحافز الشهري: +${formatMoney(summary.monthlyIncentive, c)}`);
  }
  if (summary.allowancesTotal > 0) {
    lines.push(`• البدلات الثابتة: ${formatMoney(summary.allowancesTotal, c)}`);
  }
  if (summary.shiftAllowancesTotal > 0) {
    lines.push(`• بدل الوردية الليلية: ${formatMoney(summary.shiftAllowancesTotal, c)}`);
  }
  if (summary.tatbeeqPay > 0) {
    lines.push(`• تطبيق وردية (${summary.tatbeeqCount} تطبيق): ${formatMoney(summary.tatbeeqPay, c)}`);
  }
  if (summary.saharPay > 0) {
    const parts: string[] = [];
    if (summary.sahar7Count > 0) parts.push(`${summary.sahar7Count} سهر لـ 7`);
    if (summary.sahar10Count > 0) parts.push(`${summary.sahar10Count} سهر لـ 10`);
    lines.push(`• السهر (${parts.join(' + ')}): +${formatMoney(summary.saharPay, c)}`);
  }
  if (summary.overtimePay > 0) {
    lines.push(
      `• صافي الإضافي (${formatCleanNum(summary.netBillableOvertimeHours)} س): ${formatMoney(
        summary.overtimePay,
        c
      )}`
    );
  }
  if (summary.extraDaysPay > 0) {
    lines.push(
      `• أيام العطلات/الجمعة (${summary.extraDays} يوم): ${formatMoney(summary.extraDaysPay, c)}`
    );
  }
  if (summary.quarterlyBonusPay > 0) {
    lines.push(
      `• منحة كل ${summary.quarterlyBonusIntervalMonths} شهور (${formatCleanNum(
        summary.quarterlyBonusMonthsRatio
      )} شهر على الأساسي): +${formatMoney(summary.quarterlyBonusPay, c)}`
    );
  }
  if (summary.totalBonuses > 0) {
    lines.push(`• المكافآت والحوافز: ${formatMoney(summary.totalBonuses, c)}`);
  }

  if (summary.totalDeductions > 0) {
    lines.push('');
    lines.push('*الاستقطاعات والسُلف:*');
    if (summary.advancesTotal > 0) {
      lines.push(`• السُلف: -${formatMoney(summary.advancesTotal, c)}`);
    }
    if (summary.absenceDeduction > 0) {
      lines.push(
        `• خصم الغياب (${summary.absentDays} يوم): -${formatMoney(summary.absenceDeduction, c)}`
      );
    }
    if (summary.halfDayDeduction > 0) {
      lines.push(`• خصم نص يوم: -${formatMoney(summary.halfDayDeduction, c)}`);
    }
    if (summary.latePolicyDeduction > 0) {
      lines.push(
        `• خصم لائحة التأخير (${summary.latePenaltyDaysCount} يوم): -${formatMoney(
          summary.latePolicyDeduction,
          c
        )}`
      );
    }
    if (summary.socialInsuranceDeduction > 0) {
      lines.push(`• التأمينات الاجتماعية: -${formatMoney(summary.socialInsuranceDeduction, c)}`);
    }
    if (summary.incomeTaxDeduction > 0) {
      lines.push(
        `• ضريبة كسب العمل${
          summary.incomeTaxBracketLabel ? ` (${summary.incomeTaxBracketLabel})` : ''
        }: -${formatMoney(summary.incomeTaxDeduction, c)}`
      );
    }
    if (summary.otherFixedDeduction > 0) {
      lines.push(`• استقطاعات ثابتة أخرى: -${formatMoney(summary.otherFixedDeduction, c)}`);
    }
    if (summary.excessPermissionSalaryDeduction > 0) {
      lines.push(
        `• خصم أذونات زائدة عن المجاني والإضافي: -${formatMoney(
          summary.excessPermissionSalaryDeduction,
          c
        )}`
      );
    }
    if (summary.dailyDeductionsTotal + summary.ledgerDeductionsTotal > 0) {
      lines.push(
        `• خصومات وجزاءات: -${formatMoney(
          summary.dailyDeductionsTotal + summary.ledgerDeductionsTotal,
          c
        )}`
      );
    }
  }

  lines.push('────────────────');
  lines.push(`*صافي المرتب المستحق: ${formatMoney(summary.netSalary, c)}*`);
  return lines.join('\n');
}

export function exportMonthPayrollCsv(
  settings: SalarySettings,
  allMonths: Record<string, MonthRecord>,
  monthKey: string,
  summary: MonthlyPayrollSummary
): void {
  const periodTitle = formatPayrollPeriodLabelAr(monthKey, settings.cycleStartDay ?? 1);
  const rows: string[][] = [
    ['كشف حضوري', periodTitle, settings.employeeName || ''],
    [
      'التاريخ',
      'اليوم',
      'الحالة',
      'الدخول',
      'الخروج',
      'تأخير (دقيقة)',
      'تأخير سيارة',
      'نوع الإذن',
      'ساعات الإذن',
      'ساعات إضافي',
      'خصم يومي',
      'ملاحظات',
    ],
  ];

  const allDates = getPayrollPeriodDates(monthKey, settings.cycleStartDay ?? 1);
  for (const dateIso of allDates) {
    const entry = getDayEntryFromAllMonths(allMonths, dateIso);
    if (!entry) continue;
    rows.push([
      dateIso,
      formatDayDateAr(dateIso),
      DAY_STATUS_META[entry.status].label,
      entry.checkInTime ?? '',
      entry.checkOutTime ?? '',
      String(entry.lateMinutes || 0),
      entry.isCarDelay
        ? entry.carDelayMinutes && entry.carDelayMinutes > 0
          ? `نعم (${entry.carDelayMinutes} د)`
          : 'نعم'
        : '',
      entry.permissionType ? PERMISSION_TYPE_LABELS[entry.permissionType] : '',
      String(entry.permissionHours || 0),
      String(entry.overtimeHours || 0),
      String(entry.dailyDeduction || 0),
      entry.note ?? '',
    ]);
  }

  rows.push([]);
  rows.push(['ملخص المرتب', 'القيمة', settings.currency]);
  rows.push(['الأساسي', String(summary.basePay), settings.currency]);
  if (summary.monthlyIncentive > 0) {
    rows.push(['الحافز الشهري', String(summary.monthlyIncentive), settings.currency]);
  }
  rows.push(['البدلات', String(summary.allowancesTotal), settings.currency]);
  if (summary.shiftAllowancesTotal > 0) {
    rows.push(['بدل الوردية الليلية', String(summary.shiftAllowancesTotal), settings.currency]);
  }
  rows.push(['صافي الإضافي', String(summary.overtimePay), settings.currency]);
  if (summary.totalPermissionHours > 0) {
    rows.push([
      `الأذونات (مستهلك ${formatCleanNum(summary.totalPermissionHours)} س · مجاني ${formatCleanNum(
        summary.freePermissionUsed
      )} س · خصم من الإضافي ${formatCleanNum(summary.permissionDeductedFromOvertime)} س)`,
      String(-summary.excessPermissionSalaryDeduction),
      settings.currency,
    ]);
  }
  if (summary.tatbeeqPay > 0) {
    rows.push([`تطبيق وردية (${summary.tatbeeqCount})`, String(summary.tatbeeqPay), settings.currency]);
  }
  rows.push(['أيام العطلات', String(summary.extraDaysPay), settings.currency]);
  if (summary.quarterlyBonusPay > 0) {
    rows.push([
      `منحة كل ${summary.quarterlyBonusIntervalMonths} شهور (${formatCleanNum(
        summary.quarterlyBonusMonthsRatio
      )} شهر على الأساسي)`,
      String(summary.quarterlyBonusPay),
      settings.currency,
    ]);
  }
  rows.push(['المكافآت', String(summary.totalBonuses), settings.currency]);
  rows.push(['السُلف', String(-summary.advancesTotal), settings.currency]);
  rows.push(['خصم الغياب', String(-summary.absenceDeduction), settings.currency]);
  if (summary.latePolicyDeduction > 0) {
    rows.push(['خصم لائحة التأخير', String(-summary.latePolicyDeduction), settings.currency]);
  }
  rows.push(['التأمينات الاجتماعية', String(-summary.socialInsuranceDeduction), settings.currency]);
  if (summary.incomeTaxDeduction > 0) {
    rows.push(['ضريبة كسب العمل', String(-summary.incomeTaxDeduction), settings.currency]);
  }
  if (summary.otherFixedDeduction > 0) {
    rows.push(['استقطاعات ثابتة أخرى', String(-summary.otherFixedDeduction), settings.currency]);
  }
  rows.push([
    'خصومات وجزاءات',
    String(-(summary.dailyDeductionsTotal + summary.ledgerDeductionsTotal)),
    settings.currency,
  ]);
  rows.push(['صافي المرتب', String(summary.netSalary), settings.currency]);

  const csvContent =
    '\uFEFF' +
    rows
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  triggerMobileSafeDownload(blob, `حضوري-${monthKey}.csv`);
}

export function exportAnnualPayrollCsv(
  settings: SalarySettings,
  allMonths: Record<string, MonthRecord>,
  allTransactions: SalaryTransaction[],
  year: string
): void {
  const yearKeys = Object.keys(allMonths)
    .filter((mk) => mk.startsWith(`${year}-`))
    .sort();

  const rows: string[][] = [
    [`تقرير حضوري السنوي — ${year}`, settings.employeeName || '', settings.currency],
    [
      'الشهر',
      'أيام الحضور',
      'أيام الغياب',
      'ساعات الإضافي (صافي)',
      'ساعات الأذونات',
      'إجمالي المستحقات',
      'السُلف',
      'التأمينات',
      'صافي المرتب',
    ],
  ];

  let sumNet = 0;
  let sumGross = 0;
  let sumOt = 0;
  let sumAdv = 0;

  for (const mk of yearKeys) {
    const s = computeMonthlyPayroll(settings, allMonths, mk, allTransactions);
    sumNet += s.netSalary;
    sumGross += s.grossEarnings;
    sumOt += s.netBillableOvertimeHours;
    sumAdv += s.advancesTotal;
    rows.push([
      formatMonthLabelAr(mk),
      String(s.presentDays),
      String(s.absentDays),
      String(s.netBillableOvertimeHours),
      String(s.totalPermissionHours),
      String(s.grossEarnings),
      String(s.advancesTotal),
      String(s.socialInsuranceDeduction),
      String(s.netSalary),
    ]);
  }

  rows.push([]);
  rows.push([
    `إجمالي سنة ${year}`,
    '',
    '',
    String(round2(sumOt)),
    '',
    String(round2(sumGross)),
    String(round2(sumAdv)),
    '',
    String(round2(sumNet)),
  ]);

  const csvContent =
    '\uFEFF' +
    rows
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  triggerMobileSafeDownload(blob, `تقرير-سنة-${year}-حضوري.csv`);
}

export interface MonthForecastSummary {
  isApplicable: boolean;
  remainingWorkDays: number;
  avgDailyOvertimeHours: number;
  projectedExtraOvertimeHours: number;
  projectedAdditionalEarnings: number;
  projectedNetSalary: number;
}

/**
 * Forecasts expected end-of-month net salary for the current payroll period
 * based on remaining unlogged workdays and the user's current pace of attendance & overtime.
 */
export function computeMonthForecast(
  settings: SalarySettings,
  allMonths: Record<string, MonthRecord>,
  monthKey: string,
  summary: MonthlyPayrollSummary
): MonthForecastSummary {
  const todayIso = getTodayIso();
  const cycleStartDay = settings.cycleStartDay ?? 1;
  const periodDates = getPayrollPeriodDates(monthKey, cycleStartDay);

  // Only forecast when today falls within (or before the end of) this payroll period
  if (periodDates.length === 0 || todayIso >= summary.periodEndIso) {
    return {
      isApplicable: false,
      remainingWorkDays: 0,
      avgDailyOvertimeHours: 0,
      projectedExtraOvertimeHours: 0,
      projectedAdditionalEarnings: 0,
      projectedNetSalary: summary.netSalary,
    };
  }

  let remainingWorkDays = 0;
  for (const dIso of periodDates) {
    if (dIso <= todayIso) continue;
    if (isWeeklyOffDate(dIso, settings)) continue;
    const alreadyLogged = getDayEntryFromAllMonths(allMonths, dIso);
    if (alreadyLogged) continue;
    remainingWorkDays += 1;
  }

  if (remainingWorkDays === 0) {
    return {
      isApplicable: false,
      remainingWorkDays: 0,
      avgDailyOvertimeHours: 0,
      projectedExtraOvertimeHours: 0,
      projectedAdditionalEarnings: 0,
      projectedNetSalary: summary.netSalary,
    };
  }

  const workedDaysSoFar = Math.max(
    0,
    summary.presentDays + summary.halfDays * 0.5 + summary.extraDays
  );
  const avgDailyOvertimeHours =
    workedDaysSoFar > 0 ? round2(summary.totalOvertimeHours / workedDaysSoFar) : 0;
  const avgDailyShiftAllowance =
    workedDaysSoFar > 0 ? summary.shiftAllowancesTotal / workedDaysSoFar : 0;

  const projectedExtraOvertimeHours = round2(remainingWorkDays * avgDailyOvertimeHours);
  const projectedOtPay = projectedExtraOvertimeHours * summary.effectiveOvertimeHourRate;
  const projectedShiftPay = remainingWorkDays * avgDailyShiftAllowance;

  // Monthly base salary is already included in summary.basePay.
  const projectedAdditionalEarnings = round2(projectedOtPay + projectedShiftPay);
  const projectedNetSalary = round2(summary.netSalary + projectedAdditionalEarnings);

  return {
    isApplicable: true,
    remainingWorkDays,
    avgDailyOvertimeHours,
    projectedExtraOvertimeHours,
    projectedAdditionalEarnings,
    projectedNetSalary,
  };
}

export interface SavingsGoalsSummary {
  totalSaved: number;
  totalTarget: number;
  monthlyContributionTotal: number;
  activeCount: number;
  completedCount: number;
}

export function computeSavingsGoalsSummary(goals: SavingsGoalItem[]): SavingsGoalsSummary {
  let totalSaved = 0;
  let totalTarget = 0;
  let monthlyContributionTotal = 0;
  let activeCount = 0;
  let completedCount = 0;

  for (const g of goals) {
    const saved = Math.max(0, g.savedAmount || 0);
    const target = Math.max(0, g.targetAmount || 0);
    totalSaved += saved;
    totalTarget += target;
    if (target > 0 && saved >= target) {
      completedCount += 1;
    } else {
      activeCount += 1;
      monthlyContributionTotal += Math.max(0, g.monthlyContribution || 0);
    }
  }

  return {
    totalSaved: round2(totalSaved),
    totalTarget: round2(totalTarget),
    monthlyContributionTotal: round2(monthlyContributionTotal),
    activeCount,
    completedCount,
  };
}

export interface DailyExpensesSummary {
  todayTotal: number;
  monthTotal: number;
  count: number;
  byCategory: Record<DailyExpenseCategory, number>;
}

export function computeDailyExpensesSummary(
  expenses: DailyExpenseItem[],
  monthKey: string,
  todayIso: string
): DailyExpensesSummary {
  const byCategory: Record<DailyExpenseCategory, number> = {
    transport: 0,
    food: 0,
    coffee: 0,
    shopping: 0,
    other: 0,
  };
  let todayTotal = 0;
  let monthTotal = 0;
  let count = 0;

  for (const exp of expenses) {
    const amt = Math.max(0, exp.amount || 0);
    if (exp.dateIso === todayIso) {
      todayTotal += amt;
    }
    if (exp.monthKey === monthKey) {
      monthTotal += amt;
      count += 1;
      byCategory[exp.category] = round2((byCategory[exp.category] || 0) + amt);
    }
  }

  return {
    todayTotal: round2(todayTotal),
    monthTotal: round2(monthTotal),
    count,
    byCategory,
  };
}

export interface MonthlyDisciplineStats {
  commitmentScore: number; // 0..100
  attendedDays: number;
  onTimeDays: number;
  lateDays: number;
  absentDays: number;
  longestPresentStreak: number;
  avgCheckInHHMM: string | null;
  avgCheckOutHHMM: string | null;
  topOvertimeWeekday: string | null;
  topOvertimeWeekdayHours: number;
  prevMonthKey: string;
  hasPrevMonthData: boolean;
  prevMonthNetDiff: number;
  prevMonthOvertimeDiff: number;
}

const ARABIC_WEEKDAY_NAMES = [
  'الأحد',
  'الاثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
  'السبت',
];

function hhmmToMinsSafe(hhmm: string): number | null {
  const parts = hhmm.split(':');
  if (parts.length < 2) return null;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return ((h % 24) + 24) % 24 * 60 + Math.max(0, Math.min(59, m));
}

function minsToHHMMSafe(totalMins: number): string {
  const norm = ((Math.round(totalMins) % 1440) + 1440) % 1440;
  const h = Math.floor(norm / 60);
  const m = norm % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function computeMonthlyDisciplineStats(
  settings: SalarySettings,
  allMonths: Record<string, MonthRecord>,
  monthKey: string,
  allTransactions: SalaryTransaction[],
  currentSummary: MonthlyPayrollSummary
): MonthlyDisciplineStats {
  const cycleStartDay = Math.max(1, Math.min(28, settings.cycleStartDay ?? 1));
  const dates = getPayrollPeriodDates(monthKey, cycleStartDay);
  const graceMins = Math.max(0, settings.lateGraceMinutes ?? 15);

  let attendedDays = 0;
  let onTimeDays = 0;
  let lateDays = 0;
  let absentDays = 0;
  let currentStreak = 0;
  let longestPresentStreak = 0;

  let checkInSum = 0;
  let checkInCount = 0;
  let checkOutSum = 0;
  let checkOutCount = 0;

  const overtimeByWeekday: number[] = [0, 0, 0, 0, 0, 0, 0];

  for (const dateIso of dates) {
    const entry = getDayEntryFromAllMonths(allMonths, dateIso);
    if (!entry) {
      continue;
    }

    if (entry.status === 'present' || entry.status === 'half_day' || entry.status === 'extra_day') {
      attendedDays += 1;
      currentStreak += 1;
      if (currentStreak > longestPresentStreak) longestPresentStreak = currentStreak;

      const lateM = Math.max(0, entry.lateMinutes || 0);
      if (lateM > graceMins) lateDays += 1;
      else onTimeDays += 1;

      if (entry.checkInTime) {
        const mins = hhmmToMinsSafe(entry.checkInTime);
        if (mins !== null) {
          checkInSum += mins;
          checkInCount += 1;
        }
      }
      if (entry.checkOutTime) {
        const mins = hhmmToMinsSafe(entry.checkOutTime);
        if (mins !== null) {
          // Handle night-shift wrap-around smoothly relative to check-in
          const adjusted =
            entry.checkInTime && hhmmToMinsSafe(entry.checkInTime) !== null && mins < (hhmmToMinsSafe(entry.checkInTime) as number)
              ? mins + 1440
              : mins;
          checkOutSum += adjusted;
          checkOutCount += 1;
        }
      }

      if (entry.overtimeHours > 0) {
        const [y, m, d] = dateIso.split('-').map(Number);
        const jsDay = new Date(y, (m || 1) - 1, d || 1).getDay();
        overtimeByWeekday[jsDay] += entry.overtimeHours;
      }
    } else if (entry.status === 'absent') {
      absentDays += 1;
      currentStreak = 0;
    }
  }

  let topDayIdx = -1;
  let topDayHrs = 0;
  for (let i = 0; i < 7; i++) {
    if (overtimeByWeekday[i] > topDayHrs) {
      topDayHrs = overtimeByWeekday[i];
      topDayIdx = i;
    }
  }

  // Commitment score (0-100): penalize absences strongly and late days moderately
  const totalEvaluated = attendedDays + absentDays;
  const rawScore =
    totalEvaluated === 0
      ? 100
      : Math.round(((attendedDays - lateDays * 0.25) / totalEvaluated) * 100);
  const commitmentScore = Math.max(0, Math.min(100, rawScore));

  // Compare against previous month
  const [yr, mo] = monthKey.split('-').map(Number);
  const prevDate = new Date(yr, (mo || 1) - 2, 1);
  const prevMonthKey = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(
    2,
    '0'
  )}`;
  const prevSummary = computeMonthlyPayroll(settings, allMonths, prevMonthKey, allTransactions);
  const hasPrevMonthData = prevSummary.loggedDaysCount > 0;

  return {
    commitmentScore,
    attendedDays,
    onTimeDays,
    lateDays,
    absentDays,
    longestPresentStreak,
    avgCheckInHHMM: checkInCount > 0 ? minsToHHMMSafe(checkInSum / checkInCount) : null,
    avgCheckOutHHMM: checkOutCount > 0 ? minsToHHMMSafe(checkOutSum / checkOutCount) : null,
    topOvertimeWeekday: topDayIdx >= 0 ? ARABIC_WEEKDAY_NAMES[topDayIdx] : null,
    topOvertimeWeekdayHours: round2(topDayHrs),
    prevMonthKey,
    hasPrevMonthData,
    prevMonthNetDiff: hasPrevMonthData ? round2(currentSummary.netSalary - prevSummary.netSalary) : 0,
    prevMonthOvertimeDiff: hasPrevMonthData
      ? round2(currentSummary.totalOvertimeHours - prevSummary.totalOvertimeHours)
      : 0,
  };
}



