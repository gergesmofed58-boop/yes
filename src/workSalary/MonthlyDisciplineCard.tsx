import React from 'react';
import {
  Award,
  Clock,
  Flame,
  TrendingDown,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { SalarySettings, formatMonthLabelAr } from './types';
import { MonthlyDisciplineStats, formatCleanNum } from './calculations';
import { formatTimeAr12h } from './reminderUtils';
import { useMaskedMoney } from './PrivacyContext';

interface MonthlyDisciplineCardProps {
  settings: SalarySettings;
  stats: MonthlyDisciplineStats;
}

export const MonthlyDisciplineCard: React.FC<MonthlyDisciplineCardProps> = ({
  settings,
  stats,
}) => {
  const m = useMaskedMoney();
  const currency = settings.currency;

  const scoreTone =
    stats.commitmentScore >= 90
      ? {
          label: 'التزام ممتاز',
          text: 'text-emerald-700 dark:text-emerald-400',
          bar: 'bg-emerald-600 dark:bg-emerald-500',
          box: 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200/80 dark:border-emerald-900/60',
        }
      : stats.commitmentScore >= 75
      ? {
          label: 'التزام جيد جداً',
          text: 'text-amber-700 dark:text-amber-400',
          bar: 'bg-amber-500',
          box: 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200/80 dark:border-amber-900/60',
        }
      : {
          label: 'يحتاج انتظام أكتر',
          text: 'text-rose-700 dark:text-rose-400',
          bar: 'bg-rose-500',
          box: 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200/80 dark:border-rose-900/60',
        };

  return (
    <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 flex flex-col justify-between space-y-4">
      <div className="space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/80 dark:border-emerald-900/70 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Award className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                تقرير الانضباط وأداء الشهر
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                مؤشر التزامك، متوسط مواعيد بصمتك، ومقارنة بالشهر اللي فات
              </p>
            </div>
          </div>
        </div>

        {/* Commitment Score Box */}
        <div className={`rounded-xl border p-3.5 space-y-2.5 ${scoreTone.box}`}>
          <div className="flex items-center justify-between gap-2 tabular-nums">
            <div>
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                نسبة الانضباط الشهري
              </div>
              <div className={`text-xs font-bold mt-0.5 ${scoreTone.text}`}>
                {stats.attendedDays + stats.absentDays === 0
                  ? 'لسه مفيش أيام مسجلة الشهر ده'
                  : scoreTone.label}
              </div>
            </div>
            <div className={`text-2xl font-mono font-extrabold ${scoreTone.text}`}>
              {stats.commitmentScore}%
            </div>
          </div>

          <div className="w-full h-2 rounded-full bg-white/80 dark:bg-slate-950/70 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${scoreTone.bar}`}
              style={{ width: `${stats.commitmentScore}%` }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
            <span>
              في الميعاد: <strong className="font-mono">{stats.onTimeDays}</strong> يوم
            </span>
            <span>
              تأخير عن السماح: <strong className="font-mono">{stats.lateDays}</strong> يوم
            </span>
            <span>
              غياب: <strong className="font-mono">{stats.absentDays}</strong> يوم
            </span>
          </div>
        </div>

        {/* Metrics Grid */}
        <div className="grid grid-cols-2 gap-2.5 text-xs tabular-nums">
          <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-3">
            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>متوسط وقت الدخول</span>
            </div>
            <div className="font-mono font-bold text-sm text-slate-900 dark:text-slate-100 mt-1">
              {stats.avgCheckInHHMM ? formatTimeAr12h(stats.avgCheckInHHMM) : 'غير مسجّل بعد'}
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-3">
            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>متوسط وقت الخروج</span>
            </div>
            <div className="font-mono font-bold text-sm text-slate-900 dark:text-slate-100 mt-1">
              {stats.avgCheckOutHHMM ? formatTimeAr12h(stats.avgCheckOutHHMM) : 'غير مسجّل بعد'}
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-3">
            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <Flame className="w-3.5 h-3.5 text-orange-500" />
              <span>أطول سلسلة حضور متواصل</span>
            </div>
            <div className="font-mono font-bold text-sm text-slate-900 dark:text-slate-100 mt-1">
              {stats.longestPresentStreak} {stats.longestPresentStreak === 1 ? 'يوم' : 'أيام'}
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-3">
            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <Zap className="w-3.5 h-3.5 text-amber-500" />
              <span>أكتر يوم فيه إضافي</span>
            </div>
            <div className="font-bold text-sm text-slate-900 dark:text-slate-100 mt-1">
              {stats.topOvertimeWeekday
                ? `${stats.topOvertimeWeekday} (${formatCleanNum(stats.topOvertimeWeekdayHours)} س)`
                : 'مفيش إضافي مسجل'}
            </div>
          </div>
        </div>
      </div>

      {/* Previous Month Comparison Footer */}
      <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 text-xs">
        {stats.hasPrevMonthData ? (
          <div className="flex flex-wrap items-center justify-between gap-2 tabular-nums">
            <span className="text-slate-600 dark:text-slate-400">
              مقارنة بـ <strong className="text-slate-800 dark:text-slate-200">{formatMonthLabelAr(stats.prevMonthKey)}</strong>:
            </span>
            <div className="flex flex-wrap items-center gap-3">
              <span
                className={`font-mono font-bold flex items-center gap-1 ${
                  stats.prevMonthNetDiff >= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {stats.prevMonthNetDiff >= 0 ? (
                  <TrendingUp className="w-3.5 h-3.5" />
                ) : (
                  <TrendingDown className="w-3.5 h-3.5" />
                )}
                <span>
                  {stats.prevMonthNetDiff >= 0 ? '+' : ''}
                  {m(stats.prevMonthNetDiff, currency)}
                </span>
              </span>
              <span className="text-slate-500 dark:text-slate-400">
                إضافي:{' '}
                <strong
                  className={`font-mono ${
                    stats.prevMonthOvertimeDiff >= 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {stats.prevMonthOvertimeDiff >= 0 ? '+' : ''}
                  {formatCleanNum(stats.prevMonthOvertimeDiff)} س
                </strong>
              </span>
            </div>
          </div>
        ) : (
          <span className="text-slate-500 dark:text-slate-400">
            أول ما تسجّل شهرين ورا بعض هيظهرلك هنا مقارنة تلقائية بصافي المرتب وساعات الإضافي.
          </span>
        )}
      </div>
    </section>
  );
};
