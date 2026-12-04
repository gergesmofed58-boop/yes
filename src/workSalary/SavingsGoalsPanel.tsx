import React, { useMemo, useState } from 'react';
import { CheckCircle2, Minus, PiggyBank, Plus, Trash2 } from 'lucide-react';
import { SalarySettings, SavingsGoalItem, getTodayIso } from './types';
import { computeSavingsGoalsSummary } from './calculations';
import { ManualNumberInput } from './ManualNumberInput';
import { useMaskedMoney } from './PrivacyContext';

interface SavingsGoalsPanelProps {
  settings: SalarySettings;
  goals: SavingsGoalItem[];
  freeCashBeforeSavings: number;
  onAddGoal: (goal: Omit<SavingsGoalItem, 'id' | 'createdAtIso'>) => void;
  onAdjustGoalSaved: (id: string, delta: number) => void;
  onDeleteGoal: (id: string) => void;
}

export const SavingsGoalsPanel: React.FC<SavingsGoalsPanelProps> = ({
  settings,
  goals,
  freeCashBeforeSavings,
  onAddGoal,
  onAdjustGoalSaved,
  onDeleteGoal,
}) => {
  const m = useMaskedMoney();
  const [title, setTitle] = useState('');
  const [targetAmount, setTargetAmount] = useState<number>(0);
  const [savedAmount, setSavedAmount] = useState<number>(0);
  const [monthlyContribution, setMonthlyContribution] = useState<number>(0);
  const [note, setNote] = useState('');
  const [customDeltaDraft, setCustomDeltaDraft] = useState<Record<string, number>>({});

  const goalsSummary = useMemo(() => computeSavingsGoalsSummary(goals), [goals]);
  const freeAfterSavings = freeCashBeforeSavings - goalsSummary.monthlyContributionTotal;
  const overallPct =
    goalsSummary.totalTarget > 0
      ? Math.min(100, Math.round((goalsSummary.totalSaved / goalsSummary.totalTarget) * 100))
      : 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || targetAmount <= 0) return;
    onAddGoal({
      title: title.trim(),
      targetAmount,
      savedAmount: Math.max(0, savedAmount),
      monthlyContribution: Math.max(0, monthlyContribution),
      note: note.trim() || undefined,
    });
    setTitle('');
    setTargetAmount(0);
    setSavedAmount(0);
    setMonthlyContribution(0);
    setNote('');
  };

  return (
    <>
      {/* Summary Card */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <PiggyBank className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                حصّالة الأهداف والتوفير
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                حدد أهدافك المالية (طوارئ، موبايل، مصيف، تجهيز) وخصص لها توفير شهري من صافي مرتبك
              </p>
            </div>
          </div>
          {goalsSummary.totalTarget > 0 && (
            <span className="text-xs font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
              إنجاز كلي {overallPct}%
            </span>
          )}
        </div>

        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-4 tabular-nums">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">إجمالي ما وفّرته حتى الآن</p>
            <p className="text-xl font-bold font-mono text-emerald-700 dark:text-emerald-400 mt-0.5">
              {m(goalsSummary.totalSaved, settings.currency)}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              من أصل {m(goalsSummary.totalTarget, settings.currency)} ({goalsSummary.activeCount} هدف جاري)
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">المخصص للتوفير شهرياً</p>
            <p className="text-xl font-bold font-mono text-indigo-700 dark:text-indigo-400 mt-0.5">
              {m(goalsSummary.monthlyContributionTotal, settings.currency)}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              يُقتطع اختيارياً من الفائض بعد الالتزامات
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              المتبقي الحر بعد الالتزامات والتوفير
            </p>
            <p
              className={`text-xl font-bold font-mono mt-0.5 ${
                freeAfterSavings >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {m(freeAfterSavings, settings.currency)}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {goalsSummary.completedCount > 0
                ? `${goalsSummary.completedCount} هدف مكتمل`
                : 'مبلغ حر لمصاريفك الشخصية'}
            </p>
          </div>
        </div>
      </section>

      {/* Add Goal Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4"
      >
        <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
          إضافة هدف توفير جديد
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="space-y-1">
            <label
              htmlFor="goal-title"
              className="block text-xs font-bold text-slate-700 dark:text-slate-300"
            >
              اسم الهدف
            </label>
            <input
              id="goal-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثلاً: صندوق طوارئ / موبايل"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="goal-target"
              className="block text-xs font-bold text-slate-700 dark:text-slate-300"
            >
              المبلغ المطلوب للهدف ({settings.currency})
            </label>
            <ManualNumberInput
              id="goal-target"
              showStepper
              min={0}
              step={500}
              emptyWhenZero
              value={targetAmount}
              onChangeValue={setTargetAmount}
              placeholder="مثلاً: 15000"
              ariaLabel="المبلغ المطلوب للهدف"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="goal-monthly"
              className="block text-xs font-bold text-slate-700 dark:text-slate-300"
            >
              توفير شهري مستهدف ({settings.currency})
            </label>
            <ManualNumberInput
              id="goal-monthly"
              showStepper
              min={0}
              step={100}
              emptyWhenZero
              value={monthlyContribution}
              onChangeValue={setMonthlyContribution}
              placeholder="مثلاً: 1500"
              ariaLabel="التوفير الشهري المستهدف"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="goal-initial"
              className="block text-xs font-bold text-slate-700 dark:text-slate-300"
            >
              معاك حالياً للهدف (اختياري)
            </label>
            <ManualNumberInput
              id="goal-initial"
              showStepper
              min={0}
              step={100}
              emptyWhenZero
              value={savedAmount}
              onChangeValue={setSavedAmount}
              placeholder="0"
              ariaLabel="المبلغ المدخر حالياً"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="ملاحظة اختيارية (مثلاً: حساب توفير / ذهب / حصالة بيت)..."
            className="flex-1 min-w-[200px] min-h-[42px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
          />
          <button
            type="submit"
            disabled={!title.trim() || targetAmount <= 0}
            className="min-h-[44px] px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة الهدف للحصّالة</span>
          </button>
        </div>
      </form>

      {/* Goals List */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
            أهدافك الحالية ({goals.length})
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            سجّل أي مبلغ تحطه في الحصّالة بضغطة واحدة
          </span>
        </div>

        {goals.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">
            لسه مفيش أهداف توفير مسجّلة — ابدأ بهدف بسيط زي صندوق الطوارئ وتابع تقدمك كل شهر.
          </p>
        ) : (
          <div className="space-y-3">
            {goals.map((g) => {
              const target = Math.max(1, g.targetAmount);
              const saved = Math.max(0, g.savedAmount);
              const remaining = Math.max(0, target - saved);
              const pct = Math.min(100, Math.round((saved / target) * 100));
              const isDone = remaining <= 0;
              const estMonths =
                !isDone && g.monthlyContribution > 0
                  ? Math.ceil(remaining / g.monthlyContribution)
                  : null;
              const customAmount = customDeltaDraft[g.id] ?? 0;

              return (
                <div
                  key={g.id}
                  className={`p-3.5 sm:p-4 rounded-xl border space-y-3 transition-colors ${
                    isDone
                      ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/60'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {g.title}
                        </span>
                        {isDone && (
                          <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>تحقق الهدف!</span>
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        المدّخر:{' '}
                        <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                          {m(saved, settings.currency)}
                        </strong>{' '}
                        من <strong className="font-mono">{m(target, settings.currency)}</strong>
                        {!isDone && (
                          <>
                            {' '}
                            · متبقي <strong className="font-mono">{m(remaining, settings.currency)}</strong>
                          </>
                        )}
                        {estMonths !== null && (
                          <>
                            {' '}
                            · فاضل تقريباً{' '}
                            <strong className="text-indigo-700 dark:text-indigo-400">
                              {estMonths} شهر
                            </strong>
                          </>
                        )}
                        {g.note ? ` · ${g.note}` : ''}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {!isDone && g.monthlyContribution > 0 && (
                        <button
                          type="button"
                          onClick={() => onAdjustGoalSaved(g.id, g.monthlyContribution)}
                          className="min-h-[38px] px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1 whitespace-nowrap transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>إيداع الشهر ({m(g.monthlyContribution, settings.currency)})</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteGoal(g.id)}
                        aria-label={`حذف ${g.title}`}
                        className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600 flex items-center justify-center transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="space-y-1">
                    <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        style={{ width: `${pct}%` }}
                        className={`h-full rounded-full transition-all duration-300 ${
                          isDone ? 'bg-emerald-600' : 'bg-indigo-600 dark:bg-indigo-500'
                        }`}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      <span>نسبة التحقيق: {pct}%</span>
                      {g.monthlyContribution > 0 && (
                        <span>توفير شهري: {m(g.monthlyContribution, settings.currency)}</span>
                      )}
                    </div>
                  </div>

                  {/* Quick custom deposit / withdraw row */}
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      تعديل رصيد الهدف يدوياً:
                    </span>
                    <div className="w-40">
                      <ManualNumberInput
                        showStepper
                        min={0}
                        step={100}
                        emptyWhenZero
                        value={customAmount}
                        onChangeValue={(v) =>
                          setCustomDeltaDraft((prev) => ({ ...prev, [g.id]: v }))
                        }
                        placeholder="مبلغ..."
                        ariaLabel={`مبلغ تعديل ${g.title}`}
                      />
                    </div>
                    <button
                      type="button"
                      disabled={customAmount <= 0}
                      onClick={() => {
                        if (customAmount <= 0) return;
                        onAdjustGoalSaved(g.id, customAmount);
                        setCustomDeltaDraft((prev) => ({ ...prev, [g.id]: 0 }));
                      }}
                      className="min-h-[36px] px-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-800 dark:text-emerald-300 disabled:opacity-40 flex items-center gap-1 whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>إيداع</span>
                    </button>
                    <button
                      type="button"
                      disabled={customAmount <= 0 || saved <= 0}
                      onClick={() => {
                        if (customAmount <= 0) return;
                        onAdjustGoalSaved(g.id, -customAmount);
                        setCustomDeltaDraft((prev) => ({ ...prev, [g.id]: 0 }));
                      }}
                      className="min-h-[36px] px-3 rounded-xl border border-rose-200 dark:border-rose-900/60 text-xs font-bold text-rose-600 dark:text-rose-400 disabled:opacity-40 flex items-center gap-1 whitespace-nowrap"
                    >
                      <Minus className="w-3.5 h-3.5" />
                      <span>سحب</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
};

export function createSavingsGoalRecord(
  goal: Omit<SavingsGoalItem, 'id' | 'createdAtIso'>
): SavingsGoalItem {
  return {
    ...goal,
    id: `goal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    createdAtIso: getTodayIso(),
  };
}
