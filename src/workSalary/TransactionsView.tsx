import React, { useMemo, useState } from 'react';
import { Check, CheckCircle2, Layers, Minus, Plus, Trash2 } from 'lucide-react';
import {
  DailyExpenseItem,
  INSTALLMENT_KIND_LABELS,
  InstallmentItem,
  InstallmentKind,
  MonthlyCommitment,
  SalarySettings,
  SalaryTransaction,
  SavingsGoalItem,
  TRANSACTION_META,
  TransactionType,
  formatDayDateAr,
  formatPayrollPeriodLabelAr,
  getPayrollPeriodDates,
  getTodayIso,
} from './types';
import {
  MonthlyPayrollSummary,
  computeCommitmentsSummary,
  computeDaysUntilPayday,
  computeInstallmentsSummary,
  computeSavingsGoalsSummary,
} from './calculations';
import { ManualNumberInput } from './ManualNumberInput';
import { SavingsGoalsPanel } from './SavingsGoalsPanel';
import { DailyExpensesPanel } from './DailyExpensesPanel';
import { useMaskedMoney } from './PrivacyContext';

interface TransactionsViewProps {
  settings: SalarySettings;
  activeMonthKey: string;
  transactions: SalaryTransaction[];
  dailyExpenses: DailyExpenseItem[];
  commitments: MonthlyCommitment[];
  installments: InstallmentItem[];
  savingsGoals: SavingsGoalItem[];
  summary: MonthlyPayrollSummary;
  onAddTransaction: (tx: Omit<SalaryTransaction, 'id'>) => void;
  onDeleteTransaction: (id: string) => void;
  onAddDailyExpense: (item: Omit<DailyExpenseItem, 'id'>) => void;
  onDeleteDailyExpense: (id: string) => void;
  onAddCommitment: (title: string, amount: number) => void;
  onToggleCommitmentPaid: (id: string) => void;
  onDeleteCommitment: (id: string) => void;
  onAddInstallment: (item: Omit<InstallmentItem, 'id' | 'paidMonthKeys'>) => void;
  onToggleInstallmentMonthPaid: (id: string) => void;
  onAdjustInstallmentCount: (id: string, delta: number) => void;
  onDeleteInstallment: (id: string) => void;
  onAddSavingsGoal: (goal: Omit<SavingsGoalItem, 'id' | 'createdAtIso'>) => void;
  onAdjustSavingsGoalSaved: (id: string, delta: number) => void;
  onDeleteSavingsGoal: (id: string) => void;
}

const TX_TYPES: TransactionType[] = ['advance', 'bonus', 'deduction'];

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  settings,
  activeMonthKey,
  transactions,
  dailyExpenses,
  commitments,
  installments,
  savingsGoals,
  summary,
  onAddTransaction,
  onDeleteTransaction,
  onAddDailyExpense,
  onDeleteDailyExpense,
  onAddCommitment,
  onToggleCommitmentPaid,
  onDeleteCommitment,
  onAddInstallment,
  onToggleInstallmentMonthPaid,
  onAdjustInstallmentCount,
  onDeleteInstallment,
  onAddSavingsGoal,
  onAdjustSavingsGoalSaved,
  onDeleteSavingsGoal,
}) => {
  const m = useMaskedMoney();
  const [sectionMode, setSectionMode] = useState<
    'ledger' | 'expenses' | 'budget' | 'installments' | 'savings'
  >('ledger');

  const cycleStartDay = settings.cycleStartDay ?? 1;
  const periodDates = useMemo(
    () => getPayrollPeriodDates(activeMonthKey, cycleStartDay),
    [activeMonthKey, cycleStartDay]
  );
  const periodStartIso = periodDates[0] ?? `${activeMonthKey}-01`;
  const periodEndIso = periodDates[periodDates.length - 1] ?? `${activeMonthKey}-28`;

  const todayIso = getTodayIso();
  const defaultDate =
    todayIso >= periodStartIso && todayIso <= periodEndIso ? todayIso : periodStartIso;

  // Ledger state
  const [type, setType] = useState<TransactionType>('advance');
  const [amountNum, setAmountNum] = useState<number>(0);
  const [title, setTitle] = useState('');
  const [dateIso, setDateIso] = useState(defaultDate);
  const [note, setNote] = useState('');
  const [filterType, setFilterType] = useState<'all' | TransactionType>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Commitments state
  const [comTitle, setComTitle] = useState('');
  const [comAmountNum, setComAmountNum] = useState<number>(0);

  // Installments / Gam'iya state
  const [instKind, setInstKind] = useState<InstallmentKind>('installment');
  const [instTitle, setInstTitle] = useState('');
  const [instMonthlyAmount, setInstMonthlyAmount] = useState<number>(0);
  const [instTotalMonths, setInstTotalMonths] = useState<number>(12);
  const [instPaidCount, setInstPaidCount] = useState<number>(0);
  const [instNote, setInstNote] = useState('');

  const periodTitle = formatPayrollPeriodLabelAr(activeMonthKey, cycleStartDay);

  const monthList = useMemo(
    () =>
      transactions
        .filter((t) =>
          cycleStartDay === 1
            ? t.monthKey === activeMonthKey
            : t.dateIso >= periodStartIso && t.dateIso <= periodEndIso
        )
        .sort((a, b) => b.dateIso.localeCompare(a.dateIso)),
    [transactions, activeMonthKey, cycleStartDay, periodStartIso, periodEndIso]
  );

  const filteredList = useMemo(() => {
    if (filterType === 'all') return monthList;
    return monthList.filter((t) => t.type === filterType);
  }, [monthList, filterType]);

  const totals = useMemo(() => {
    const advance = monthList
      .filter((t) => t.type === 'advance')
      .reduce((s, t) => s + t.amount, 0);
    const bonus = monthList
      .filter((t) => t.type === 'bonus')
      .reduce((s, t) => s + t.amount, 0);
    const deduction = monthList
      .filter((t) => t.type === 'deduction')
      .reduce((s, t) => s + t.amount, 0);
    return { advance, bonus, deduction };
  }, [monthList]);

  const commitSummary = useMemo(
    () => computeCommitmentsSummary(commitments, activeMonthKey),
    [commitments, activeMonthKey]
  );
  const instSummary = useMemo(
    () => computeInstallmentsSummary(installments, activeMonthKey),
    [installments, activeMonthKey]
  );

  const savingsSummary = useMemo(
    () => computeSavingsGoalsSummary(savingsGoals),
    [savingsGoals]
  );
  const paydayInfo = computeDaysUntilPayday(settings.paydayDayOfMonth ?? 1);
  const totalBurden = commitSummary.total + instSummary.monthlyTotal;
  const totalPaidBurden = commitSummary.paid + instSummary.monthlyPaid;
  const freeAfterAll = summary.netSalary - totalBurden;
  const freeCashAfterSavings = freeAfterAll - savingsSummary.monthlyContributionTotal;
  const daysForDailyBudget = paydayInfo.daysLeft > 0 ? paydayInfo.daysLeft : 30;
  const dailySafeSpend = Math.round((freeCashAfterSavings / daysForDailyBudget) * 100) / 100;
  const monthExpensesCount = useMemo(
    () => dailyExpenses.filter((e) => e.monthKey === activeMonthKey).length,
    [dailyExpenses, activeMonthKey]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(amountNum) || amountNum <= 0) return;

    const cleanDate = dateIso || defaultDate;
    const txMonthKey = cleanDate.slice(0, 7);
    const cleanTitle =
      title.trim() ||
      (type === 'advance'
        ? 'سلفة نقدية'
        : type === 'bonus'
        ? 'مكافأة / حافز'
        : 'خصم / جزاء');

    onAddTransaction({
      type,
      amount: amountNum,
      title: cleanTitle,
      dateIso: cleanDate,
      monthKey: txMonthKey,
      note: note.trim() || undefined,
    });

    setAmountNum(0);
    setTitle('');
    setNote('');
  };

  const handleAddCommitmentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!comTitle.trim() || !Number.isFinite(comAmountNum) || comAmountNum <= 0) return;
    onAddCommitment(comTitle.trim(), comAmountNum);
    setComTitle('');
    setComAmountNum(0);
  };

  const handleAddInstallmentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!instTitle.trim() || instMonthlyAmount <= 0 || instTotalMonths < 1) return;
    onAddInstallment({
      title: instTitle.trim(),
      kind: instKind,
      monthlyAmount: instMonthlyAmount,
      totalMonths: Math.max(1, Math.round(instTotalMonths)),
      paidMonthsCount: Math.max(0, Math.min(Math.round(instTotalMonths), Math.round(instPaidCount))),
      note: instNote.trim() || undefined,
    });
    setInstTitle('');
    setInstMonthlyAmount(0);
    setInstTotalMonths(12);
    setInstPaidCount(0);
    setInstNote('');
  };

  return (
    <div className="space-y-6">
      {/* 5-Tab Mode Switcher: Ledger | Daily Expenses | Commitments | Installments & Gam'iya | Savings Goals */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5 p-1 rounded-2xl bg-slate-200/70 dark:bg-slate-800/80">
        <button
          type="button"
          onClick={() => setSectionMode('ledger')}
          className={`min-h-[42px] px-3 rounded-xl text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
            sectionMode === 'ledger'
              ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          السُلف والمكافآت
        </button>
        <button
          type="button"
          onClick={() => setSectionMode('expenses')}
          className={`min-h-[42px] px-3 rounded-xl text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
            sectionMode === 'expenses'
              ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          المصروف اليومي ({monthExpensesCount})
        </button>
        <button
          type="button"
          onClick={() => setSectionMode('budget')}
          className={`min-h-[42px] px-3 rounded-xl text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
            sectionMode === 'budget'
              ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          التزامات الشهر ({commitments.length})
        </button>
        <button
          type="button"
          onClick={() => setSectionMode('installments')}
          className={`min-h-[42px] px-3 rounded-xl text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
            sectionMode === 'installments'
              ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          الجمعيات والأقساط ({instSummary.activeCount})
        </button>
        <button
          type="button"
          onClick={() => setSectionMode('savings')}
          className={`min-h-[42px] px-3 rounded-xl text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
            sectionMode === 'savings'
              ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          حصّالة الأهداف ({savingsGoals.length})
        </button>
      </div>

      {sectionMode === 'ledger' && (
        <>
          {/* Totals Strip */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
            <div>
              <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                السُلف والمكافآت والخصومات — {periodTitle}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                أي سلفة أو مكافأة أو خصم تسجله هنا بيتحسب أوتوماتيك في صافي مرتب الفترة
              </p>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-4 tabular-nums">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">إجمالي السُلف</p>
                <p className="text-xl font-bold font-mono text-amber-700 dark:text-amber-400 mt-0.5">
                  -{m(totals.advance, settings.currency)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  إجمالي المكافآت والحوافز
                </p>
                <p className="text-xl font-bold font-mono text-emerald-700 dark:text-emerald-400 mt-0.5">
                  +{m(totals.bonus, settings.currency)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  إجمالي الخصومات والجزاءات
                </p>
                <p className="text-xl font-bold font-mono text-rose-600 dark:text-rose-400 mt-0.5">
                  -{m(totals.deduction, settings.currency)}
                </p>
              </div>
            </div>
          </section>

          {/* Add New Transaction Form */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
              تسجيل حركة جديدة
            </h2>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-950">
                {TX_TYPES.map((t) => {
                  const active = type === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setType(t)}
                      className={`min-h-[42px] rounded-lg text-xs font-bold transition-colors ${
                        active
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {TRANSACTION_META[t].label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="tx-amount"
                    className="block text-xs font-semibold text-slate-600 dark:text-slate-400"
                  >
                    المبلغ ({settings.currency})
                  </label>
                  <ManualNumberInput
                    id="tx-amount"
                    showStepper
                    min={0}
                    step={50}
                    emptyWhenZero
                    value={amountNum}
                    onChangeValue={setAmountNum}
                    placeholder="مثلاً: 500"
                    ariaLabel="مبلغ الحركة"
                  />
                </div>

                <div className="space-y-1 lg:col-span-2">
                  <label
                    htmlFor="tx-title"
                    className="block text-xs font-semibold text-slate-600 dark:text-slate-400"
                  >
                    البيان / السبب
                  </label>
                  <input
                    id="tx-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={
                      type === 'advance'
                        ? 'مثلاً: سلفة منتصف الشهر'
                        : type === 'bonus'
                        ? 'مثلاً: حافز إنتاج / بونص'
                        : 'مثلاً: خصم تأخير / جزاء'
                    }
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="tx-date"
                    className="block text-xs font-semibold text-slate-600 dark:text-slate-400"
                  >
                    التاريخ
                  </label>
                  <input
                    id="tx-date"
                    type="date"
                    value={dateIso}
                    onChange={(e) => setDateIso(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="ملاحظة إضافية (اختياري)..."
                  className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>إضافة إلى كشف الشهر</span>
                </button>
              </div>
            </form>
          </section>

          {/* Ledger List */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                سجل الحركات ({filteredList.length})
              </h2>

              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-950">
                {(
                  [
                    { id: 'all', label: 'الكل' },
                    { id: 'advance', label: 'سُلف' },
                    { id: 'bonus', label: 'مكافآت' },
                    { id: 'deduction', label: 'خصومات' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterType(tab.id)}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                      filterType === tab.id
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredList.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                لا توجد حركات مطابقة في هذه الفترة.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredList.map((tx) => {
                  const meta = TRANSACTION_META[tx.type];
                  const isConfirming = confirmDeleteId === tx.id;
                  return (
                    <div
                      key={tx.id}
                      className="px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {tx.title}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          <span className={`font-bold ${meta.text}`}>{meta.label}</span>
                          {' · '}
                          {formatDayDateAr(tx.dateIso)}
                          {tx.note ? ` · ${tx.note}` : ''}
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <span
                          className={`text-sm sm:text-base font-mono font-bold tabular-nums whitespace-nowrap ${meta.text}`}
                        >
                          {meta.sign}
                          {m(tx.amount, settings.currency)}
                        </span>

                        {isConfirming ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteTransaction(tx.id);
                                setConfirmDeleteId(null);
                              }}
                              className="min-h-[36px] px-2.5 rounded-lg bg-rose-600 text-white text-xs font-bold"
                            >
                              حذف
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300"
                            >
                              إلغاء
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(tx.id)}
                            aria-label={`حذف ${tx.title}`}
                            className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600 hover:border-rose-300 flex items-center justify-center transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      {sectionMode === 'budget' && (
        /* POST-SALARY COMMITMENTS & BUDGET PLANNER */
        <>
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
            <div>
              <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                التزامات وميزانية المرتب بعد القبض — {periodTitle}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                سجّل التزاماتك الشهرية الثابتة وشوف الصافي الحقيقي المتبقي في إيدك بعد الالتزامات
                والأقساط والجمعيات
              </p>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-4 tabular-nums">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">صافي المرتب المستحق</p>
                <p className="text-xl font-bold font-mono text-slate-900 dark:text-slate-100 mt-0.5">
                  {m(summary.netSalary, settings.currency)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  الالتزامات والأقساط (اتدفع {m(totalPaidBurden, settings.currency)})
                </p>
                <p className="text-xl font-bold font-mono text-rose-600 dark:text-rose-400 mt-0.5">
                  -{m(totalBurden, settings.currency)}
                </p>
                {instSummary.monthlyTotal > 0 && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    منها {m(instSummary.monthlyTotal, settings.currency)} جمعيات وأقساط
                  </p>
                )}
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  المتبقي الحقيقي بعد كل الالتزامات
                </p>
                <p
                  className={`text-xl font-bold font-mono mt-0.5 ${
                    freeAfterAll >= 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {m(freeAfterAll, settings.currency)}
                </p>
              </div>
            </div>
          </section>

          {/* Add Commitment Form */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-3">
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
              إضافة التزام شهري ثابت
            </h2>
            <form
              onSubmit={handleAddCommitmentSubmit}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2.5"
            >
              <input
                type="text"
                required
                value={comTitle}
                onChange={(e) => setComTitle(e.target.value)}
                placeholder="اسم الالتزام (مثلاً: إيجار / فاتورة كهرباء / نت)..."
                className="sm:col-span-5 min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
              />
              <div className="sm:col-span-4">
                <ManualNumberInput
                  showStepper
                  min={0}
                  step={50}
                  emptyWhenZero
                  value={comAmountNum}
                  onChangeValue={setComAmountNum}
                  placeholder={`المبلغ (${settings.currency})`}
                  ariaLabel="مبلغ الالتزام"
                />
              </div>
              <button
                type="submit"
                className="sm:col-span-3 min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة الالتزام</span>
              </button>
            </form>
          </section>

          {/* Commitments Checklist */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                قائمة الالتزامات الثابتة ({commitments.length})
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                علّم على اللي دفعته هذا الشهر
              </span>
            </div>

            {commitments.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                لا توجد التزامات شهرية مسجّلة بعد — أضف التزاماتك فوق عشان تتابع المتبقي من مرتبك.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {commitments.map((c) => {
                  const isPaid = Boolean(c.paidMonths?.[activeMonthKey]);
                  return (
                    <div
                      key={c.id}
                      className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => onToggleCommitmentPaid(c.id)}
                        className="flex items-center gap-3 min-w-0 flex-1 text-start"
                      >
                        <span
                          className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                            isPaid
                              ? 'bg-emerald-700 border-emerald-700 text-white'
                              : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950'
                          }`}
                        >
                          {isPaid && <Check className="w-3.5 h-3.5" />}
                        </span>
                        <div className="min-w-0">
                          <div
                            className={`text-sm font-bold truncate ${
                              isPaid
                                ? 'line-through text-slate-400 dark:text-slate-500'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {c.title}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {isPaid ? 'تم السداد هذا الشهر' : 'لم يُسدد بعد'}
                          </div>
                        </div>
                      </button>

                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-sm sm:text-base font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                          {m(c.amount, settings.currency)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onDeleteCommitment(c.id)}
                          aria-label={`حذف ${c.title}`}
                          className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600 flex items-center justify-center transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      {sectionMode === 'installments' && (
        /* INSTALLMENTS & GAM'IYA TRACKER */
        <>
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
            <div className="flex items-start gap-2.5">
              <Layers className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                  متابعة الجمعيات والأقساط
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  سجّل أي قسط أو جمعية بعدد شهورها — بيتحسب ضمن ميزانية الشهر تلقائياً ويقف لوحده
                  أول ما الأقساط تخلص
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-4 tabular-nums">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  عبء الأقساط هذا الشهر ({instSummary.activeCount} نشط)
                </p>
                <p className="text-xl font-bold font-mono text-rose-600 dark:text-rose-400 mt-0.5">
                  {m(instSummary.monthlyTotal, settings.currency)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  اتدفع هذا الشهر
                </p>
                <p className="text-xl font-bold font-mono text-emerald-700 dark:text-emerald-400 mt-0.5">
                  {m(instSummary.monthlyPaid, settings.currency)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  إجمالي المتبقي لإنهاء كل الأقساط
                </p>
                <p className="text-xl font-bold font-mono text-slate-900 dark:text-slate-100 mt-0.5">
                  {m(instSummary.totalRemainingDebt, settings.currency)}
                </p>
              </div>
            </div>
          </section>

          {/* Add Installment / Gam'iya Form */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
              إضافة قسط أو جمعية جديدة
            </h2>

            <form onSubmit={handleAddInstallmentSubmit} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-950 max-w-xs">
                {(['installment', 'gamiya'] as InstallmentKind[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setInstKind(k)}
                    className={`min-h-[38px] rounded-lg text-xs font-bold transition-colors ${
                      instKind === k
                        ? 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {INSTALLMENT_KIND_LABELS[k]}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="inst-title"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300"
                  >
                    اسم {INSTALLMENT_KIND_LABELS[instKind]}
                  </label>
                  <input
                    id="inst-title"
                    type="text"
                    required
                    value={instTitle}
                    onChange={(e) => setInstTitle(e.target.value)}
                    placeholder={
                      instKind === 'gamiya'
                        ? 'مثلاً: جمعية الشغل (القبض شهر 8)'
                        : 'مثلاً: قسط موبايل / موتوسيكل'
                    }
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="inst-amount"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300"
                  >
                    القيمة الشهرية ({settings.currency})
                  </label>
                  <ManualNumberInput
                    id="inst-amount"
                    showStepper
                    min={0}
                    step={50}
                    emptyWhenZero
                    value={instMonthlyAmount}
                    onChangeValue={setInstMonthlyAmount}
                    placeholder="مثلاً: 1000"
                    ariaLabel="القيمة الشهرية"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="inst-total-months"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300"
                  >
                    إجمالي عدد الشهور
                  </label>
                  <ManualNumberInput
                    id="inst-total-months"
                    showStepper
                    integer
                    min={1}
                    max={120}
                    step={1}
                    value={instTotalMonths}
                    onChangeValue={setInstTotalMonths}
                    placeholder="12"
                    ariaLabel="عدد الشهور الكلي"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="inst-paid-months"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300"
                  >
                    اتدفع منهم كام شهر لحد دلوقتي
                  </label>
                  <ManualNumberInput
                    id="inst-paid-months"
                    showStepper
                    integer
                    min={0}
                    max={instTotalMonths}
                    step={1}
                    value={instPaidCount}
                    onChangeValue={setInstPaidCount}
                    placeholder="0"
                    ariaLabel="عدد الشهور المدفوعة"
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <input
                  type="text"
                  value={instNote}
                  onChange={(e) => setInstNote(e.target.value)}
                  placeholder="ملاحظة (مثلاً: ميعاد القبض أو اسم صاحب الجمعية)..."
                  className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>إضافة</span>
                </button>
              </div>
            </form>
          </section>

          {/* Installments Progress Cards */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                الجمعيات والأقساط المسجّلة ({installments.length})
              </h2>
              {instSummary.completedCount > 0 && (
                <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                  مكتمل: {instSummary.completedCount}
                </span>
              )}
            </div>

            {installments.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                لا توجد جمعيات أو أقساط مسجّلة بعد — أضف أول قسط أو جمعية فوق لمتابعة شهورها
                تلقائياً.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {installments.map((item) => {
                  const totalM = Math.max(1, item.totalMonths);
                  const paidM = Math.max(0, Math.min(totalM, item.paidMonthsCount));
                  const remainingM = totalM - paidM;
                  const pct = Math.round((paidM / totalM) * 100);
                  const isCompleted = remainingM === 0;
                  const paidThisMonth = Boolean(item.paidMonthKeys?.[activeMonthKey]);

                  return (
                    <div key={item.id} className="p-4 sm:p-5 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                              {item.title}
                            </span>
                            <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                              ({INSTALLMENT_KIND_LABELS[item.kind]})
                            </span>
                            {isCompleted && (
                              <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>مكتمل بالكامل</span>
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            {m(item.monthlyAmount, settings.currency)} / شهر · المدفوع:{' '}
                            <strong>
                              {paidM} من {totalM} شهر
                            </strong>
                            {remainingM > 0
                              ? ` · متبقي ${remainingM} شهر (${m(
                                  remainingM * item.monthlyAmount,
                                  settings.currency
                                )})`
                              : ' · تم سداد جميع الشهور'}
                            {item.note ? ` · ${item.note}` : ''}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {(!isCompleted || paidThisMonth) && (
                            <button
                              type="button"
                              onClick={() => onToggleInstallmentMonthPaid(item.id)}
                              className={`min-h-[38px] px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                                paidThisMonth
                                  ? 'bg-emerald-700 text-white'
                                  : 'bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100/70'
                              }`}
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>{paidThisMonth ? 'اتدفع هذا الشهر' : 'تسجيل دفع الشهر'}</span>
                            </button>
                          )}

                          <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-50 dark:bg-slate-950">
                            <button
                              type="button"
                              disabled={paidM >= totalM}
                              onClick={() => onAdjustInstallmentCount(item.id, 1)}
                              aria-label="زيادة شهر مدفوع"
                              className="w-8 h-9 flex items-center justify-center text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 disabled:opacity-35"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={paidM <= 0}
                              onClick={() => onAdjustInstallmentCount(item.id, -1)}
                              aria-label="إنقاص شهر مدفوع"
                              className="w-8 h-9 flex items-center justify-center border-s border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-35"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => onDeleteInstallment(item.id)}
                            aria-label={`حذف ${item.title}`}
                            className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600 flex items-center justify-center transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Progress Bar */}
                      <div className="space-y-1">
                        <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            style={{ width: `${pct}%` }}
                            className={`h-full rounded-full transition-all duration-300 ${
                              isCompleted ? 'bg-emerald-600' : 'bg-teal-600 dark:bg-teal-500'
                            }`}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                          <span>نسبة الإنجاز: {pct}%</span>
                          <span>
                            الإجمالي الكلي: {m(totalM * item.monthlyAmount, settings.currency)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      {sectionMode === 'expenses' && (
        <DailyExpensesPanel
          settings={settings}
          activeMonthKey={activeMonthKey}
          expenses={dailyExpenses}
          dailySafeSpend={dailySafeSpend}
          onAddExpense={onAddDailyExpense}
          onDeleteExpense={onDeleteDailyExpense}
        />
      )}

      {sectionMode === 'savings' && (
        <SavingsGoalsPanel
          settings={settings}
          goals={savingsGoals}
          freeCashBeforeSavings={freeAfterAll}
          onAddGoal={onAddSavingsGoal}
          onAdjustGoalSaved={onAdjustSavingsGoalSaved}
          onDeleteGoal={onDeleteSavingsGoal}
        />
      )}
    </div>
  );
};
