import React, { useMemo, useState } from 'react';
import { CalendarHeart, Plus, Trash2 } from 'lucide-react';
import {
  CustomHolidayItem,
  HOLIDAY_REGION_LABELS,
  HolidayRegion,
  SalarySettings,
  formatDayDateAr,
  getTodayIso,
} from './types';
import { getUpcomingHolidays } from './holidaysUtils';

interface HolidaysSettingsSectionProps {
  settings: SalarySettings;
  customHolidays: CustomHolidayItem[];
  onChangeRegion: (region: HolidayRegion) => void;
  onAddCustomHoliday: (dateIso: string, name: string) => void;
  onDeleteCustomHoliday: (id: string) => void;
}

const REGIONS: HolidayRegion[] = ['eg', 'sa', 'ae', 'kw', 'custom'];

export const HolidaysSettingsSection: React.FC<HolidaysSettingsSectionProps> = ({
  settings,
  customHolidays,
  onChangeRegion,
  onAddCustomHoliday,
  onDeleteCustomHoliday,
}) => {
  const region: HolidayRegion = settings.holidayRegion ?? 'eg';
  const todayIso = getTodayIso();
  const [nameDraft, setNameDraft] = useState('');
  const [dateDraft, setDateDraft] = useState(todayIso);

  const upcoming = useMemo(
    () => getUpcomingHolidays(todayIso, region, customHolidays, 5),
    [todayIso, region, customHolidays]
  );

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameDraft.trim() || !dateDraft) return;
    onAddCustomHoliday(dateDraft, nameDraft.trim());
    setNameDraft('');
  };

  return (
    <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <CalendarHeart className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
              تقويم العطلات والإجازات الرسمية
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              يعلّم أوتوماتيك على أيام الأعياد والمناسبات الرسمية في التقويم، ويقترح عليك تسجيلها
              بأجر اليوم المضاعف ({settings.extraDayMultiplier}x) لو نزلت فيها شغل
            </p>
          </div>
        </div>
      </div>

      {/* Country / Region Preset Selector */}
      <div className="space-y-1.5">
        <span className="block text-xs font-bold text-slate-700 dark:text-slate-300">
          دولة الإجازات الرسمية
        </span>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-950">
          {REGIONS.map((r) => {
            const active = region === r;
            return (
              <button
                key={r}
                type="button"
                onClick={() => onChangeRegion(r)}
                className={`min-h-[38px] px-2.5 rounded-lg text-xs font-bold transition-colors ${
                  active
                    ? 'bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {HOLIDAY_REGION_LABELS[r]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Upcoming Holidays Preview */}
      {upcoming.length > 0 && (
        <div className="rounded-xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200/70 dark:border-indigo-900/50 p-3.5 space-y-2">
          <span className="block text-xs font-bold text-indigo-900 dark:text-indigo-200">
            أقرب العطلات الرسمية القادمة
          </span>
          <div className="divide-y divide-indigo-100 dark:divide-indigo-900/40 text-xs">
            {upcoming.map((h) => (
              <div
                key={`${h.dateIso}_${h.name}`}
                className="py-1.5 flex items-center justify-between gap-2 tabular-nums"
              >
                <span className="font-bold text-slate-800 dark:text-slate-200 truncate">
                  {h.name}
                  {h.isCustom ? ' (مخصصة)' : ''}
                </span>
                <span className="text-slate-600 dark:text-slate-400 whitespace-nowrap shrink-0">
                  {formatDayDateAr(h.dateIso)} ·{' '}
                  <strong className="text-indigo-700 dark:text-indigo-300">
                    {h.daysUntil === 0
                      ? 'النهاردة!'
                      : h.daysUntil === 1
                      ? 'بكرة'
                      : `بعد ${h.daysUntil} يوم`}
                  </strong>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add Custom Holiday / Company Off Day */}
      <form onSubmit={handleAdd} className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
        <span className="block text-xs font-bold text-slate-700 dark:text-slate-300">
          إضافة عطلة رسمية أو إجازة خاصة بالشركة (اختياري)
        </span>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <input
            type="text"
            required
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            placeholder="مثلاً: ترحيل إجازة العيد / عيد الشركة..."
            className="sm:col-span-6 min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-slate-100"
          />
          <input
            type="date"
            required
            value={dateDraft}
            onChange={(e) => setDateDraft(e.target.value)}
            className="sm:col-span-3 min-h-[42px] px-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-slate-100"
          />
          <button
            type="submit"
            className="sm:col-span-3 min-h-[42px] px-3.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة عطلة</span>
          </button>
        </div>
      </form>

      {/* Custom Holidays List */}
      {customHolidays.length > 0 && (
        <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          {[...customHolidays]
            .sort((a, b) => a.dateIso.localeCompare(b.dateIso))
            .map((ch) => (
              <div
                key={ch.id}
                className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-bold text-slate-900 dark:text-slate-100">{ch.name}</span>
                  <span className="text-slate-500 dark:text-slate-400 ms-2 font-mono tabular-nums">
                    {formatDayDateAr(ch.dateIso)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteCustomHoliday(ch.id)}
                  aria-label={`حذف ${ch.name}`}
                  className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600 flex items-center justify-center shrink-0 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
        </div>
      )}
    </section>
  );
};
