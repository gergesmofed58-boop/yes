import React, { useState } from 'react';
import { ArrowLeft, Plus, Trash2, TrendingUp } from 'lucide-react';
import {
  SalaryRaiseRecord,
  SalarySettings,
  formatDayDateAr,
  getTodayIso,
} from './types';
import { ManualNumberInput } from './ManualNumberInput';
import { useMaskedMoney } from './PrivacyContext';

interface SalaryHistorySectionProps {
  settings: SalarySettings;
  history: SalaryRaiseRecord[];
  onRecordRaise: (record: Omit<SalaryRaiseRecord, 'id'>, applyToCurrentSalary: boolean) => void;
  onDeleteRecord: (id: string) => void;
}

export const SalaryHistorySection: React.FC<SalaryHistorySectionProps> = ({
  settings,
  history,
  onRecordRaise,
  onDeleteRecord,
}) => {
  const m = useMaskedMoney();
  const [newAmount, setNewAmount] = useState<number>(settings.baseAmount);
  const [effectiveDate, setEffectiveDate] = useState<string>(getTodayIso());
  const [note, setNote] = useState<string>('');
  const [applyToCurrent, setApplyToCurrent] = useState<boolean>(true);
  const [savedFlag, setSavedFlag] = useState<boolean>(false);

  const sortedHistory = [...history].sort((a, b) =>
    b.effectiveDateIso.localeCompare(a.effectiveDateIso)
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(newAmount) || newAmount <= 0) return;

    onRecordRaise(
      {
        effectiveDateIso: effectiveDate || getTodayIso(),
        previousAmount: settings.baseAmount,
        newAmount,
        salaryMode: 'monthly',
        note: note.trim() || undefined,
      },
      applyToCurrent
    );

    setNote('');
    setSavedFlag(true);
    window.setTimeout(() => setSavedFlag(false), 2400);
  };

  return (
    <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <TrendingUp className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
              سجل تطور المرتب والزيادات
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              احتفظ بأرشيف كل زيادة سنوية أو ترقية وتاريخها ونسبتها بدل ما رقم مرتبك القديم يضيع
            </p>
          </div>
        </div>
        <span className="text-xs font-mono font-bold text-slate-600 dark:text-slate-300 tabular-nums">
          المرتب الشهري الحالي: {m(settings.baseAmount, settings.currency)}
        </span>
      </div>

      {/* Record New Raise / Promotion Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl bg-slate-50/80 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 p-3.5 space-y-3"
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label
              htmlFor="raise-new-amount"
              className="block text-xs font-bold text-slate-700 dark:text-slate-300"
            >
              المرتب الشهري الجديد ({settings.currency})
            </label>
            <ManualNumberInput
              id="raise-new-amount"
              showStepper
              min={0}
              step={250}
              value={newAmount}
              onChangeValue={setNewAmount}
              placeholder="اكتب المرتب الجديد"
              ariaLabel="المرتب الشهري الجديد"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="raise-date"
              className="block text-xs font-bold text-slate-700 dark:text-slate-300"
            >
              تاريخ الزيادة / الترقية
            </label>
            <input
              id="raise-date"
              type="date"
              value={effectiveDate}
              onChange={(e) => setEffectiveDate(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="raise-note"
              className="block text-xs font-bold text-slate-700 dark:text-slate-300"
            >
              السبب / الملاحظة (اختياري)
            </label>
            <input
              id="raise-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="مثلاً: زيادة سنوية / ترقية مشرف"
              className="w-full min-h-[44px] px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={applyToCurrent}
              onChange={(e) => setApplyToCurrent(e.target.checked)}
              className="w-4 h-4 rounded accent-emerald-700"
            />
            <span>تحديث المرتب الأساسي الحالي تلقائياً بالمبلغ الجديد</span>
          </label>

          <button
            type="submit"
            disabled={newAmount <= 0}
            className="min-h-[40px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{savedFlag ? 'تم حفظ السجل!' : 'تسجيل في أرشيف المرتب'}</span>
          </button>
        </div>
      </form>

      {/* Raise Timeline List */}
      {sortedHistory.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400 py-3 text-center">
          لا توجد زيادات مسجّلة في الأرشيف بعد — لما تاخد زيادة أو ترقية سجلها هنا لمتابعة تطور دخلك.
        </p>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {sortedHistory.map((rec) => {
            const diff = rec.newAmount - rec.previousAmount;
            const pct =
              rec.previousAmount > 0 ? Math.round((diff / rec.previousAmount) * 100) : 0;
            const isPositive = diff >= 0;

            return (
              <div
                key={rec.id}
                className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 font-mono font-bold tabular-nums">
                    <span className="text-slate-500 dark:text-slate-400">
                      {m(rec.previousAmount, settings.currency)}
                    </span>
                    <ArrowLeft className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="text-sm text-slate-900 dark:text-slate-100">
                      {m(rec.newAmount, settings.currency)}
                    </span>
                    {diff !== 0 && (
                      <span
                        className={`text-[11px] font-bold ${
                          isPositive
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        ({isPositive ? '+' : ''}
                        {m(diff, settings.currency)}
                        {rec.previousAmount > 0 ? ` · ${isPositive ? '+' : ''}${pct}%` : ''})
                      </span>
                    )}
                  </div>
                  <div className="text-slate-500 dark:text-slate-400 tabular-nums">
                    {formatDayDateAr(rec.effectiveDateIso)} · مرتب شهري
                    {rec.note ? ` · ${rec.note}` : ''}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onDeleteRecord(rec.id)}
                  aria-label="حذف السجل"
                  className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600 flex items-center justify-center shrink-0 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
