import React, { useMemo, useState } from 'react';
import { Coffee, Plus, ShoppingBag, Trash2, Utensils, Bus, Wallet } from 'lucide-react';
import {
  DAILY_EXPENSE_CATEGORY_LABELS,
  DailyExpenseCategory,
  DailyExpenseItem,
  SalarySettings,
  formatDayDateAr,
  formatPayrollPeriodLabelAr,
  getTodayIso,
} from './types';
import { computeDailyExpensesSummary } from './calculations';
import { ManualNumberInput } from './ManualNumberInput';
import { useMaskedMoney } from './PrivacyContext';

interface DailyExpensesPanelProps {
  settings: SalarySettings;
  activeMonthKey: string;
  expenses: DailyExpenseItem[];
  dailySafeSpend: number;
  onAddExpense: (item: Omit<DailyExpenseItem, 'id'>) => void;
  onDeleteExpense: (id: string) => void;
}

const CATEGORIES: DailyExpenseCategory[] = [
  'transport',
  'food',
  'coffee',
  'shopping',
  'other',
];

const QUICK_AMOUNTS = [15, 25, 50, 100, 200];

const CATEGORY_ICON: Record<DailyExpenseCategory, React.ReactNode> = {
  transport: <Bus className="w-3.5 h-3.5" />,
  food: <Utensils className="w-3.5 h-3.5" />,
  coffee: <Coffee className="w-3.5 h-3.5" />,
  shopping: <ShoppingBag className="w-3.5 h-3.5" />,
  other: <Wallet className="w-3.5 h-3.5" />,
};

export const DailyExpensesPanel: React.FC<DailyExpensesPanelProps> = ({
  settings,
  activeMonthKey,
  expenses,
  dailySafeSpend,
  onAddExpense,
  onDeleteExpense,
}) => {
  const m = useMaskedMoney();
  const todayIso = getTodayIso();
  const currency = settings.currency;
  const periodTitle = formatPayrollPeriodLabelAr(activeMonthKey, settings.cycleStartDay ?? 1);

  const [category, setCategory] = useState<DailyExpenseCategory>('transport');
  const [amount, setAmount] = useState<number>(0);
  const [note, setNote] = useState<string>('');
  const [dateIso, setDateIso] = useState<string>(() =>
    todayIso.startsWith(activeMonthKey) ? todayIso : `${activeMonthKey}-01`
  );
  const [filterCat, setFilterCat] = useState<'all' | DailyExpenseCategory>('all');

  const summary = useMemo(
    () => computeDailyExpensesSummary(expenses, activeMonthKey, todayIso),
    [expenses, activeMonthKey, todayIso]
  );

  const monthList = useMemo(
    () =>
      expenses
        .filter((e) => e.monthKey === activeMonthKey)
        .filter((e) => (filterCat === 'all' ? true : e.category === filterCat))
        .sort((a, b) => b.dateIso.localeCompare(a.dateIso)),
    [expenses, activeMonthKey, filterCat]
  );

  const remainingToday = Math.round((dailySafeSpend - summary.todayTotal) * 100) / 100;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(amount) || amount <= 0) return;
    const cleanDate = dateIso || todayIso;
    onAddExpense({
      dateIso: cleanDate,
      monthKey: cleanDate.slice(0, 7),
      category,
      amount,
      note: note.trim() || undefined,
    });
    setAmount(0);
    setNote('');
  };

  return (
    <div className="space-y-6">
      {/* KPI Header Strip */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
        <div>
          <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
            دفتر المصروف اليومي السريع — {periodTitle}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            سجّل مصروفك اليومي في ثانيتين (مواصلات، أكل، شاي وقهوة) وقارنه بحد الصرف اليومي المتاح
            حتى القبض
          </p>
        </div>

        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-4 tabular-nums">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">مصاريف النهاردة</p>
            <p className="text-xl font-bold font-mono text-amber-700 dark:text-amber-400 mt-0.5">
              {m(summary.todayTotal, currency)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              المتبقي من حد اليوم ({dailySafeSpend > 0 ? m(dailySafeSpend, currency) : 'غير محدد'})
            </p>
            <p
              className={`text-xl font-bold font-mono mt-0.5 ${
                dailySafeSpend <= 0
                  ? 'text-slate-500 dark:text-slate-400'
                  : remainingToday >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {dailySafeSpend > 0
                ? remainingToday >= 0
                  ? m(remainingToday, currency)
                  : `تجاوز ${m(Math.abs(remainingToday), currency)}`
                : '—'}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              إجمالي مصاريف الشهر ({summary.count} عملية)
            </p>
            <p className="text-xl font-bold font-mono text-slate-900 dark:text-slate-100 mt-0.5">
              {m(summary.monthTotal, currency)}
            </p>
          </div>
        </div>

        {/* Category Totals Mini-Line */}
        {summary.monthTotal > 0 && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
            {CATEGORIES.filter((c) => summary.byCategory[c] > 0).map((c) => (
              <span key={c} className="inline-flex items-center gap-1">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {DAILY_EXPENSE_CATEGORY_LABELS[c]}:
                </span>
                <strong className="font-mono">{m(summary.byCategory[c], currency)}</strong>
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Quick Add Daily Expense Form */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
        <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
          تسجيل مصروف سريع
        </h2>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {/* Category Picker */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-950">
            {CATEGORIES.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`min-h-[40px] px-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                    active
                      ? 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {CATEGORY_ICON[cat]}
                  <span>{DAILY_EXPENSE_CATEGORY_LABELS[cat]}</span>
                </button>
              );
            })}
          </div>

          {/* Quick Amount Shortcuts */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 me-1">
              مبلغ سريع:
            </span>
            {QUICK_AMOUNTS.map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => setAmount(val)}
                className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-mono font-bold tabular-nums transition-colors ${
                  amount === val
                    ? 'bg-emerald-700 border-emerald-700 text-white'
                    : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                {val} {currency}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-4 space-y-1">
              <label
                htmlFor="exp-amount"
                className="block text-xs font-bold text-slate-700 dark:text-slate-300"
              >
                المبلغ ({currency})
              </label>
              <ManualNumberInput
                id="exp-amount"
                showStepper
                min={0}
                step={5}
                emptyWhenZero
                value={amount}
                onChangeValue={setAmount}
                placeholder="مثلاً: 40"
                ariaLabel="مبلغ المصروف اليومي"
              />
            </div>

            <div className="sm:col-span-3 space-y-1">
              <label
                htmlFor="exp-date"
                className="block text-xs font-bold text-slate-700 dark:text-slate-300"
              >
                التاريخ
              </label>
              <input
                id="exp-date"
                type="date"
                value={dateIso}
                onChange={(e) => setDateIso(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm font-mono text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="sm:col-span-5 space-y-1">
              <label
                htmlFor="exp-note"
                className="block text-xs font-bold text-slate-700 dark:text-slate-300"
              >
                تفاصيل (اختياري)
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="exp-note"
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="مثلاً: ميكروباص + فطار..."
                  className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>سجّل</span>
                </button>
              </div>
            </div>
          </div>
        </form>
      </section>

      {/* Expenses List */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
            سجل المصاريف اليومية ({monthList.length})
          </h2>

          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setFilterCat('all')}
              className={`min-h-[32px] px-2.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                filterCat === 'all'
                  ? 'bg-emerald-700 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              الكل
            </button>
            {CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setFilterCat(c)}
                className={`min-h-[32px] px-2.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                  filterCat === c
                    ? 'bg-emerald-700 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {DAILY_EXPENSE_CATEGORY_LABELS[c]}
              </button>
            ))}
          </div>
        </div>

        {monthList.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            لسه مفيش مصاريف يومية مسجّلة في الشهر ده — سجّل مصروفك فوق عشان تتابع صرفك اليومي بسهولة.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {monthList.map((item) => (
              <div
                key={item.id}
                className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    {CATEGORY_ICON[item.category]}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                      {item.note || DAILY_EXPENSE_CATEGORY_LABELS[item.category]}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                        {DAILY_EXPENSE_CATEGORY_LABELS[item.category]}
                      </span>
                      {' · '}
                      {formatDayDateAr(item.dateIso)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-sm sm:text-base font-mono font-bold tabular-nums text-amber-700 dark:text-amber-400 whitespace-nowrap">
                    -{m(item.amount, currency)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteExpense(item.id)}
                    aria-label="حذف المصروف"
                    className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600 flex items-center justify-center transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
