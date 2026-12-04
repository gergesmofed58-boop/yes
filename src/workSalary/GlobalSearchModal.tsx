import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  Paperclip,
  ReceiptText,
  Search,
  X,
} from 'lucide-react';
import {
  DAY_STATUS_META,
  DayLogEntry,
  PERMISSION_TYPE_LABELS,
  SHIFT_PERIOD_LABELS,
  SalaryTransaction,
  TRANSACTION_META,
  WorkSalaryState,
  formatDayDateAr,
} from './types';
import { formatCleanNum } from './calculations';
import { useMaskedMoney } from './PrivacyContext';

type QuickFilter =
  | 'all'
  | 'tatbeeq'
  | 'absent'
  | 'late'
  | 'permissions'
  | 'overtime'
  | 'advances'
  | 'attachments';

interface GlobalSearchModalProps {
  open: boolean;
  state: WorkSalaryState;
  onSelectDay: (dateIso: string) => void;
  onSelectTransactionMonth: (monthKey: string) => void;
  onClose: () => void;
}

type SearchResultItem =
  | {
      kind: 'day';
      id: string;
      dateIso: string;
      entry: DayLogEntry;
      headline: string;
      subline: string;
    }
  | {
      kind: 'tx';
      id: string;
      dateIso: string;
      tx: SalaryTransaction;
      headline: string;
      subline: string;
    };

const FILTERS: Array<{ id: QuickFilter; label: string }> = [
  { id: 'all', label: 'الكل' },
  { id: 'tatbeeq', label: 'التطبيق' },
  { id: 'absent', label: 'أيام الغياب' },
  { id: 'late', label: 'التأخير' },
  { id: 'permissions', label: 'الأذونات' },
  { id: 'overtime', label: 'الإضافي' },
  { id: 'advances', label: 'السُلف' },
  { id: 'attachments', label: 'صور مرفقة' },
];

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  open,
  state,
  onSelectDay,
  onSelectTransactionMonth,
  onClose,
}) => {
  const m = useMaskedMoney();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<QuickFilter>('all');

  const results = useMemo<SearchResultItem[]>(() => {
    if (!open) return [];
    const q = query.trim().toLowerCase();
    const items: SearchResultItem[] = [];

    // 1. Search all days across all months
    const includeDays = filter !== 'advances';
    if (includeDays) {
      for (const monthRec of Object.values(state.months)) {
        for (const entry of Object.values(monthRec.days)) {
          if (filter === 'tatbeeq' && !entry.isTatbeeq) continue;
          if (filter === 'absent' && entry.status !== 'absent') continue;
          if (
            filter === 'late' &&
            !(entry.lateMinutes && entry.lateMinutes > 0) &&
            !entry.isCarDelay
          )
            continue;
          if (
            filter === 'permissions' &&
            !(entry.permissionType && entry.permissionHours && entry.permissionHours > 0)
          ) {
            continue;
          }
          if (filter === 'overtime' && !(entry.overtimeHours > 0)) continue;
          if (filter === 'attachments' && !entry.hasAttachment) continue;

          const statusLabel = DAY_STATUS_META[entry.status].label;
          const shiftLabel = SHIFT_PERIOD_LABELS[entry.shift] ?? '';
          const permLabel = entry.permissionType
            ? PERMISSION_TYPE_LABELS[entry.permissionType]
            : '';
          const dateLabel = formatDayDateAr(entry.dateIso);
          const searchable = [
            entry.dateIso,
            dateLabel,
            statusLabel,
            shiftLabel,
            entry.isTatbeeq ? 'تطبيق شفت مزدوج' : '',
            entry.isCarDelay ? 'تأخير سيارة تاخير سياره باص اتوبيس' : '',
            permLabel,
            entry.note ?? '',
            entry.attachmentName ?? '',
          ]
            .join(' ')
            .toLowerCase();

          if (q && !searchable.includes(q)) continue;

          const parts: string[] = [statusLabel, `وردية ${shiftLabel}`];
          if (entry.isTatbeeq) {
            parts.push('تطبيق (يوم عادي)');
          }
          if (entry.isCarDelay) {
            parts.push(
              entry.carDelayMinutes && entry.carDelayMinutes > 0
                ? `تأخير سيارة (${entry.carDelayMinutes} د)`
                : 'تأخير سيارة'
            );
          }
          if (entry.overtimeHours > 0) {
            parts.push(`+${formatCleanNum(entry.overtimeHours)} س إضافي`);
          }
          if (entry.lateMinutes && entry.lateMinutes > 0) {
            parts.push(`تأخير ${entry.lateMinutes} د`);
          }
          if (entry.permissionType && entry.permissionHours && entry.permissionHours > 0) {
            parts.push(`${permLabel} (${formatCleanNum(entry.permissionHours)} س)`);
          }
          if (entry.note) parts.push(entry.note);

          items.push({
            kind: 'day',
            id: `day_${entry.dateIso}`,
            dateIso: entry.dateIso,
            entry,
            headline: dateLabel,
            subline: parts.join(' · '),
          });
        }
      }
    }

    // 2. Search all transactions across all months
    const includeTx = filter === 'all' || filter === 'advances';
    if (includeTx) {
      for (const tx of state.transactions) {
        if (filter === 'advances' && tx.type !== 'advance') continue;
        const meta = TRANSACTION_META[tx.type];
        const dateLabel = formatDayDateAr(tx.dateIso);
        const searchable = [
          tx.title,
          tx.note ?? '',
          meta.label,
          tx.dateIso,
          dateLabel,
          String(tx.amount),
        ]
          .join(' ')
          .toLowerCase();

        if (q && !searchable.includes(q)) continue;

        items.push({
          kind: 'tx',
          id: `tx_${tx.id}`,
          dateIso: tx.dateIso,
          tx,
          headline: tx.title,
          subline: `${meta.label} · ${dateLabel}${tx.note ? ` · ${tx.note}` : ''}`,
        });
      }
    }

    return items.sort((a, b) => b.dateIso.localeCompare(a.dateIso)).slice(0, 60);
  }, [open, query, filter, state.months, state.transactions]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="بحث شامل في كل الشهور"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-2xl bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 max-h-[88vh] flex flex-col overflow-hidden shadow-xl"
      >
        {/* Search Input Header */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ابحث في كل الشهور عن ملاحظة، سلفة، غياب، إذن، تاريخ..."
                className="w-full min-h-[44px] ps-10 pe-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
              />
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق البحث"
              className="w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Quick Filter Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`min-h-[34px] px-3 rounded-xl text-xs font-bold whitespace-nowrap transition-colors shrink-0 ${
                  filter === f.id
                    ? 'bg-emerald-700 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Results List */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
          {results.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              لا توجد نتائج مطابقة في كل الشهور المسجّلة.
            </div>
          ) : (
            results.map((item) => {
              if (item.kind === 'day') {
                const meta = DAY_STATUS_META[item.entry.status];
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectDay(item.dateIso);
                      onClose();
                    }}
                    className="w-full px-4 py-3 text-start hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center justify-between gap-3 transition-colors"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <CalendarDays className={`w-4 h-4 shrink-0 mt-0.5 ${meta.text}`} />
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                          <span className="truncate">{item.headline}</span>
                          {item.entry.hasAttachment && (
                            <Paperclip className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                          )}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {item.subline}
                        </div>
                      </div>
                    </div>
                    <span className={`text-[11px] font-bold whitespace-nowrap shrink-0 ${meta.text}`}>
                      {meta.shortLabel}
                    </span>
                  </button>
                );
              }

              const txMeta = TRANSACTION_META[item.tx.type];
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectTransactionMonth(item.tx.monthKey);
                    onClose();
                  }}
                  className="w-full px-4 py-3 text-start hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <ReceiptText className={`w-4 h-4 shrink-0 mt-0.5 ${txMeta.text}`} />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                        {item.headline}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {item.subline}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`text-sm font-mono font-bold tabular-nums whitespace-nowrap shrink-0 ${txMeta.text}`}
                  >
                    {txMeta.sign}
                    {m(item.tx.amount, state.settings.currency)}
                  </span>
                </button>
              );
            })
          )}
        </div>

        {/* Footer Count */}
        <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
          <span>اضغط على أي نتيجة لفتح اليوم أو الشهر مباشرة</span>
          <span className="font-mono font-bold tabular-nums">{results.length} نتيجة</span>
        </div>
      </div>
    </div>
  );
};
