import React, { useMemo, useState } from 'react';
import {
  Bus,
  CalendarCheck,
  CalendarHeart,
  ChevronLeft,
  ChevronRight,
  Clock,
  Paperclip,
  RotateCcw,
} from 'lucide-react';
import {
  ARABIC_MONTHS,
  CALENDAR_HEADERS_SAT_FIRST,
  CustomHolidayItem,
  DAY_STATUS_META,
  DayLogEntry,
  LEAVE_KIND_LABELS,
  MonthRecord,
  PERMISSION_TYPE_LABELS,
  SHIFT_PERIOD_LABELS,
  SalarySettings,
  formatDayDateAr,
  formatPayrollPeriodLabelAr,
  getDayEntryFromAllMonths,
  getJsDayFromIso,
  getPayrollPeriodDates,
  getTodayIso,
  shiftMonthKey,
} from './types';
import { MonthlyPayrollSummary, formatCleanNum } from './calculations';
import { getHolidaysMapForYears, getPeriodHolidays } from './holidaysUtils';
import { formatTimeAr12h } from './reminderUtils';
import { useMaskedMoney } from './PrivacyContext';

interface CalendarLogViewProps {
  settings: SalarySettings;
  activeMonthKey: string;
  allMonths: Record<string, MonthRecord>;
  customHolidays: CustomHolidayItem[];
  summary: MonthlyPayrollSummary;
  onChangeMonth: (monthKey: string) => void;
  onOpenDayEditor: (dateIso: string) => void;
  onFillMonthPresent: () => void;
  onClearMonthDays: () => void;
}

export const CalendarLogView: React.FC<CalendarLogViewProps> = ({
  settings,
  activeMonthKey,
  allMonths,
  customHolidays,
  summary,
  onChangeMonth,
  onOpenDayEditor,
  onFillMonthPresent,
  onClearMonthDays,
}) => {
  const m = useMaskedMoney();
  const [confirmClear, setConfirmClear] = useState(false);
  const todayIso = getTodayIso();
  const cycleStartDay = settings.cycleStartDay ?? 1;
  const holidayRegion = settings.holidayRegion ?? 'eg';

  const periodDates = useMemo(
    () => getPayrollPeriodDates(activeMonthKey, cycleStartDay),
    [activeMonthKey, cycleStartDay]
  );

  const periodHolidays = useMemo(
    () => getPeriodHolidays(periodDates, holidayRegion, customHolidays),
    [periodDates, holidayRegion, customHolidays]
  );

  const holidaysMap = useMemo(() => {
    const years = Array.from(
      new Set(periodDates.map((d) => Number(d.slice(0, 4))).filter((y) => Number.isFinite(y)))
    );
    return getHolidaysMapForYears(holidayRegion, customHolidays, years);
  }, [periodDates, holidayRegion, customHolidays]);

  const calendarCells = useMemo(() => {
    if (periodDates.length === 0) return [];
    const firstJsDay = getJsDayFromIso(periodDates[0]);
    const leadingEmptyCount = (firstJsDay + 1) % 7;
    const cells: Array<string | null> = [];
    for (let i = 0; i < leadingEmptyCount; i++) cells.push(null);
    for (const d of periodDates) cells.push(d);
    return cells;
  }, [periodDates]);

  const loggedEntries = useMemo(() => {
    const list: DayLogEntry[] = [];
    for (const d of periodDates) {
      const e = getDayEntryFromAllMonths(allMonths, d);
      if (e) list.push(e);
    }
    return list.reverse();
  }, [periodDates, allMonths]);

  const periodTitle = formatPayrollPeriodLabelAr(activeMonthKey, cycleStartDay);

  return (
    <div className="space-y-6">
      {/* Month Bar & Quick Bulk Helpers */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onChangeMonth(shiftMonthKey(activeMonthKey, -1))}
              aria-label="الشهر السابق"
              className="w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 flex items-center justify-center text-slate-700 dark:text-slate-200 shrink-0"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <div className="px-1">
              <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                سجل أيام العمل — {periodTitle}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                حضور: {summary.presentDays}
                {summary.tatbeeqCount > 0 ? ` · تطبيق: ${summary.tatbeeqCount}` : ''}
                {summary.carDelayCount > 0 ? ` · تأخير سيارة: ${summary.carDelayCount}` : ''} · إضافي:{' '}
                {formatCleanNum(summary.totalOvertimeHours)} س · غياب: {summary.absentDays} · صافي:{' '}
                {m(summary.netSalary, settings.currency)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onChangeMonth(shiftMonthKey(activeMonthKey, 1))}
              aria-label="الشهر التالي"
              className="w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 flex items-center justify-center text-slate-700 dark:text-slate-200 shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onFillMonthPresent}
              className="min-h-[40px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <CalendarCheck className="w-4 h-4" />
              <span>تسجيل الفترة حضور تلقائي</span>
            </button>

            {confirmClear ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onClearMonthDays();
                    setConfirmClear(false);
                  }}
                  className="min-h-[40px] px-3 rounded-xl bg-rose-600 text-white text-xs font-bold whitespace-nowrap"
                >
                  تأكيد المسح
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
                >
                  تراجع
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>تصفير الفترة</span>
              </button>
            )}
          </div>
        </div>

        {/* Clean Unboxed Legend */}
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600 dark:text-slate-400">
          <span>اضغط على أي يوم في التقويم لتسجيل الحضور أو ساعات الدخول والخروج أو الغياب:</span>
          <span className="font-semibold text-emerald-700 dark:text-emerald-400">حضور</span>
          <span aria-hidden="true">·</span>
          <span className="font-semibold text-amber-700 dark:text-amber-400">نص يوم</span>
          <span aria-hidden="true">·</span>
          <span className="font-semibold text-indigo-700 dark:text-indigo-400">يوم إضافي/عطلة</span>
          <span aria-hidden="true">·</span>
          <span className="font-semibold text-sky-700 dark:text-sky-400">إجازة مدفوعة</span>
          <span aria-hidden="true">·</span>
          <span className="font-semibold text-rose-600 dark:text-rose-400">غياب</span>
        </div>

        {/* 7-Column Interactive Calendar Grid */}
        <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
          {CALENDAR_HEADERS_SAT_FIRST.map((h) => (
            <div
              key={h.label}
              className="text-center text-[11px] sm:text-xs font-bold text-slate-500 dark:text-slate-400 py-1.5"
            >
              {h.label}
            </div>
          ))}

          {calendarCells.map((dateIso, idx) => {
            if (!dateIso) {
              return <div key={`empty-${idx}`} className="min-h-[64px] sm:min-h-[84px]" />;
            }
            const dayNum = Number(dateIso.slice(8, 10));
            const monthNum = Number(dateIso.slice(5, 7));
            const entry = getDayEntryFromAllMonths(allMonths, dateIso);
            const meta = entry ? DAY_STATUS_META[entry.status] : null;
            const holiday = holidaysMap[dateIso];
            const isToday = dateIso === todayIso;
            const showMonthTag = cycleStartDay > 1 && (dayNum === 1 || dateIso === periodDates[0]);

            return (
              <button
                key={dateIso}
                type="button"
                title={holiday ? `عطلة رسمية: ${holiday.name}` : undefined}
                onClick={() => onOpenDayEditor(dateIso)}
                className={`min-h-[64px] sm:min-h-[84px] p-1.5 sm:p-2 rounded-xl border text-center flex flex-col items-center justify-between transition-colors ${
                  meta
                    ? `${meta.bg} ${meta.border} ${meta.text} hover:brightness-95`
                    : holiday
                    ? 'bg-indigo-50/75 dark:bg-indigo-950/35 border-indigo-300 dark:border-indigo-800 text-indigo-800 dark:text-indigo-200 hover:border-indigo-500'
                    : 'bg-slate-50/70 dark:bg-slate-950/40 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-emerald-400'
                } ${isToday ? 'ring-2 ring-emerald-600 dark:ring-emerald-400' : ''}`}
              >
                <div className="flex items-center justify-center gap-0.5 leading-none">
                  <span className="text-xs sm:text-sm font-mono font-bold tabular-nums">
                    {dayNum}
                  </span>
                  {holiday && (
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-indigo-600 dark:bg-indigo-400 shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  {entry?.hasAttachment && (
                    <Paperclip className="w-2.5 h-2.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  )}
                  {showMonthTag && (
                    <span className="text-[9px] font-semibold opacity-75">
                      {ARABIC_MONTHS[(monthNum - 1) % 12]?.slice(0, 3)}
                    </span>
                  )}
                </div>

                <span className="text-[10px] sm:text-xs font-bold truncate max-w-full leading-tight">
                  {meta ? meta.shortLabel : holiday ? 'عطلة رسمية' : '—'}
                </span>

                <span className="text-[9px] sm:text-[10px] font-mono font-bold tabular-nums leading-none min-h-[12px] truncate max-w-full">
                  {entry?.saharType === 'until_10'
                    ? 'سهر 10'
                    : entry?.saharType === 'until_7'
                    ? 'سهر 7'
                    : entry?.isTatbeeq
                    ? 'تطبيق'
                    : entry?.overtimeHours && entry.overtimeHours > 0
                    ? `+${formatCleanNum(entry.overtimeHours)}س`
                    : entry?.permissionType && entry.permissionHours && entry.permissionHours > 0
                    ? `إذن ${formatCleanNum(entry.permissionHours)}س`
                    : entry?.isCarDelay
                    ? entry.carDelayMinutes && entry.carDelayMinutes > 0
                      ? `سيارة ${entry.carDelayMinutes}د`
                      : 'تأخير سيارة'
                    : entry?.lateMinutes && entry.lateMinutes > 0
                    ? `تأخير ${entry.lateMinutes}د`
                    : entry?.dailyDeduction
                    ? `-${formatCleanNum(entry.dailyDeduction)}`
                    : holiday
                    ? holiday.name.split(' ').slice(0, 2).join(' ')
                    : ''}
                </span>
              </button>
            );
          })}
        </div>

        {/* Official Holidays in Active Period */}
        {periodHolidays.length > 0 && (
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-800 dark:text-indigo-300">
              <CalendarHeart className="w-4 h-4 shrink-0" />
              <span>العطلات والإجازات الرسمية في هذه الفترة (اضغط لتسجيلها بأجر مضاعف لو نزلت شغل):</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {periodHolidays.map((h) => {
                const entry = getDayEntryFromAllMonths(allMonths, h.dateIso);
                return (
                  <button
                    key={h.dateIso}
                    type="button"
                    onClick={() => onOpenDayEditor(h.dateIso)}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800/80 bg-indigo-50/70 dark:bg-indigo-950/35 hover:bg-indigo-100/70 text-xs font-bold text-indigo-900 dark:text-indigo-200 flex items-center gap-2 transition-colors"
                  >
                    <span>{h.name}</span>
                    <span className="text-[11px] font-mono opacity-80 tabular-nums">
                      ({formatDayDateAr(h.dateIso)})
                    </span>
                    {entry && (
                      <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                        · {DAY_STATUS_META[entry.status].shortLabel}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Scrollable Detailed Daily Log */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
            تفصيل الأيام المسجّلة ({loggedEntries.length} يوم)
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            اضغط على أي يوم للتعديل
          </span>
        </div>

        {loggedEntries.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            مفيش أيام مسجّلة في {periodTitle} لسه — اضغط على أي رقم في التقويم فوق أو استخدم «تسجيل
            الفترة حضور تلقائي».
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {loggedEntries.map((entry) => {
              const meta = DAY_STATUS_META[entry.status];
              const holiday = holidaysMap[entry.dateIso];
              return (
                <button
                  key={entry.dateIso}
                  type="button"
                  onClick={() => onOpenDayEditor(entry.dateIso)}
                  className="w-full px-4 sm:px-5 py-3.5 text-start flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-100 flex flex-wrap items-center gap-2">
                      <span>{formatDayDateAr(entry.dateIso)}</span>
                      {holiday && (
                        <span className="text-[11px] font-bold text-indigo-700 dark:text-indigo-400">
                          · عطلة رسمية: {holiday.name}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                      <span className={`font-bold ${meta.text}`}>
                        {meta.label}
                        {entry.status === 'paid_leave' && entry.leaveKind
                          ? ` (${LEAVE_KIND_LABELS[entry.leaveKind]})`
                          : ''}
                      </span>
                      {(entry.status === 'present' ||
                        entry.status === 'half_day' ||
                        entry.status === 'extra_day') && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>وردية {SHIFT_PERIOD_LABELS[entry.shift]}</span>
                        </>
                      )}
                      {entry.isTatbeeq && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-violet-700 dark:text-violet-400 font-bold">
                            تطبيق (يوم عادي)
                          </span>
                        </>
                      )}
                      {(entry.checkInTime || entry.checkOutTime) && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            {entry.checkInTime ? formatTimeAr12h(entry.checkInTime) : '—'} –{' '}
                            {entry.checkOutTime ? formatTimeAr12h(entry.checkOutTime) : '—'}
                          </span>
                        </>
                      )}
                      {entry.isCarDelay ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-sky-700 dark:text-sky-400 font-bold inline-flex items-center gap-0.5">
                            <Bus className="w-3 h-3" />
                            <span>
                              تأخير سيارة
                              {entry.carDelayMinutes && entry.carDelayMinutes > 0
                                ? ` (${entry.carDelayMinutes} د)`
                                : ''}
                            </span>
                          </span>
                        </>
                      ) : null}
                      {entry.lateMinutes && entry.lateMinutes > 0 ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-700 dark:text-amber-400 font-semibold">
                            تأخير {entry.lateMinutes} د
                          </span>
                        </>
                      ) : null}
                      {entry.permissionType && entry.permissionHours && entry.permissionHours > 0 ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-700 dark:text-amber-400 font-bold">
                            {PERMISSION_TYPE_LABELS[entry.permissionType]} (
                            {formatCleanNum(entry.permissionHours)} س)
                          </span>
                        </>
                      ) : null}
                      {entry.hasAttachment && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-700 dark:text-emerald-400 font-semibold inline-flex items-center gap-0.5">
                            <Paperclip className="w-3 h-3" />
                            <span>صورة مرفقة</span>
                          </span>
                        </>
                      )}
                      {entry.note && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate max-w-[220px]">{entry.note}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="text-left shrink-0 tabular-nums space-y-0.5">
                    {entry.overtimeHours > 0 && (
                      <div className="text-xs font-mono font-bold text-indigo-700 dark:text-indigo-400 flex items-center justify-end gap-1">
                        <Clock className="w-3 h-3" />
                        <span>+{formatCleanNum(entry.overtimeHours)} س إضافي</span>
                      </div>
                    )}
                    {entry.dailyDeduction > 0 && (
                      <div className="text-xs font-mono font-bold text-rose-600 dark:text-rose-400">
                        -{m(entry.dailyDeduction, settings.currency)}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
