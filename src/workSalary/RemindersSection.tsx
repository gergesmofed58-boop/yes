import React, { useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  Music,
  Play,
  Plus,
  RotateCcw,
  Square,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  CALENDAR_HEADERS_SAT_FIRST,
  CustomReminder,
  ForgotCheckoutMode,
  WorkReminderSettings,
} from './types';
import {
  clearCustomToneFile,
  formatTimeAr12h,
  getForgotCheckoutExtraMinutes,
  getNextReminderSummary,
  minutesToHHMM,
  parseTimeToMinutes,
  playReminderSound,
  requestPhoneNotificationPermission,
  saveCustomToneFile,
  stopReminderAudio,
} from './reminderUtils';
import { formatHoursToHrMinAr } from './calculations';
import { ManualNumberInput } from './ManualNumberInput';
import { ManualTimeInput } from './ManualTimeInput';
import { ManualDurationInput } from './ManualDurationInput';

interface RemindersSectionProps {
  reminders: WorkReminderSettings;
  onUpdateReminders: (next: WorkReminderSettings) => void;
  onTestReminder: () => void;
}

const BEFORE_PRESETS = [0, 15, 30, 45, 60];

export const RemindersSection: React.FC<RemindersSectionProps> = ({
  reminders,
  onUpdateReminders,
  onTestReminder,
}) => {
  const [customTime, setCustomTime] = useState('07:15');
  const [customLabel, setCustomLabel] = useState('');
  const [toneStatus, setToneStatus] = useState<string | null>(null);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const toneInputRef = useRef<HTMLInputElement | null>(null);
  const [notifPerm, setNotifPerm] = useState<string>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });

  const handleSelectToneFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      setToneStatus('حجم الملف كبير جداً — اختر ملف صوت أقل من 15 ميجا.');
      return;
    }
    try {
      await saveCustomToneFile(file);
      patch({ customToneName: file.name, soundEnabled: true });
      setToneStatus(`تم حفظ النغمة «${file.name}» بنجاح!`);
      window.setTimeout(() => setToneStatus(null), 3000);
    } catch {
      setToneStatus('تعذّر حفظ ملف الصوت على المتصفح. جرّب ملف MP3 أو WAV.');
    }
  };

  const handleTogglePreviewTone = async () => {
    if (isPreviewPlaying) {
      stopReminderAudio();
      setIsPreviewPlaying(false);
      return;
    }
    setIsPreviewPlaying(true);
    await playReminderSound(Boolean(reminders.customToneName), () => {
      setIsPreviewPlaying(false);
    });
  };

  const handleResetTone = async () => {
    await clearCustomToneFile();
    setIsPreviewPlaying(false);
    patch({ customToneName: undefined });
    setToneStatus('تم الرجوع للنغمة الافتراضية.');
    window.setTimeout(() => setToneStatus(null), 2500);
  };

  const patch = (partial: Partial<WorkReminderSettings>) => {
    onUpdateReminders({ ...reminders, ...partial });
  };

  const toggleDay = (jsDay: number) => {
    const exists = reminders.activeDays.includes(jsDay);
    const nextDays = exists
      ? reminders.activeDays.filter((d) => d !== jsDay)
      : [...reminders.activeDays, jsDay];
    patch({ activeDays: nextDays });
  };

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customTime) return;
    const newItem: CustomReminder = {
      id: `rem_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      time: customTime,
      label: customLabel.trim() || 'تنبيه موعد عمل',
      enabled: true,
    };
    patch({ customReminders: [...reminders.customReminders, newItem] });
    setCustomLabel('');
  };

  const toggleCustom = (id: string) => {
    patch({
      customReminders: reminders.customReminders.map((r) =>
        r.id === id ? { ...r, enabled: !r.enabled } : r
      ),
    });
  };

  const deleteCustom = (id: string) => {
    patch({
      customReminders: reminders.customReminders.filter((r) => r.id !== id),
    });
  };

  const handleRequestNotif = async () => {
    const res = await requestPhoneNotificationPermission();
    setNotifPerm(res);
  };

  const calculatedStartAlertHHMM = minutesToHHMM(
    parseTimeToMinutes(reminders.workStartTime) - Math.max(0, reminders.remindBeforeMinutes || 0)
  );

  return (
    <section
      id="work-reminders-section"
      className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6 space-y-5"
    >
      {/* Header + Master Switch */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <Bell className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
              منبّه مواعيد العمل التلقائي (أيام الأسبوع + نغمة من الهاتف)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {getNextReminderSummary(reminders)}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => patch({ enabled: !reminders.enabled })}
          className={`min-h-[42px] px-4 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
            reminders.enabled
              ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
          }`}
        >
          {reminders.enabled ? 'التنبيهات مفعّلة (اضغط للإيقاف)' : 'التنبيهات متوقفة (اضغط للتفعيل)'}
        </button>
      </div>

      {/* Start & End Work Time Manual Inputs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
        {/* Work Start Card */}
        <div className="rounded-xl bg-slate-50/70 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100 cursor-pointer">
              <input
                type="checkbox"
                checked={reminders.remindStartEnabled}
                onChange={(e) => patch({ remindStartEnabled: e.target.checked })}
                className="w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
              />
              <span>ميعاد بداية العمل</span>
            </label>
            <span className="text-xs font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
              التنبيه: {formatTimeAr12h(calculatedStartAlertHHMM)}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label
                htmlFor="rem-start-time"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-400"
              >
                ساعة بداية الشغل (يدوي)
              </label>
              <ManualTimeInput
                id="rem-start-time"
                value={reminders.workStartTime}
                stepMinutes={1}
                ariaLabel="ساعة بداية الشغل"
                onChangeValue={(nextHHMM) => patch({ workStartTime: nextHHMM })}
                containerClassName="bg-white dark:bg-slate-900"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="rem-before-mins"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-400"
              >
                نبّهني قبلها بكام دقيقة
              </label>
              <ManualNumberInput
                id="rem-before-mins"
                showStepper
                integer
                min={0}
                max={240}
                step={1}
                value={reminders.remindBeforeMinutes}
                onChangeValue={(v) => patch({ remindBeforeMinutes: v })}
                placeholder="30"
                ariaLabel="دقائق التذكير قبل العمل"
                containerClassName="bg-white dark:bg-slate-900"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {BEFORE_PRESETS.map((mins) => {
              const active = reminders.remindBeforeMinutes === mins;
              return (
                <button
                  key={mins}
                  type="button"
                  onClick={() => patch({ remindBeforeMinutes: mins })}
                  className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-bold tabular-nums transition-colors ${
                    active
                      ? 'bg-emerald-700 border-emerald-700 text-white'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {mins === 0 ? 'في الميعاد' : `قبل ${mins} د`}
                </button>
              );
            })}
          </div>
        </div>

        {/* Work End Card */}
        <div className="rounded-xl bg-slate-50/70 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 p-4 space-y-3 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100 cursor-pointer">
                <input
                  type="checkbox"
                  checked={reminders.remindEndEnabled}
                  onChange={(e) => patch({ remindEndEnabled: e.target.checked })}
                  className="w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                />
                <span>ميعاد نهاية العمل (تذكير بتسجيل اليوم)</span>
              </label>
              <span className="text-xs font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {formatTimeAr12h(reminders.workEndTime)}
              </span>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="rem-end-time"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-400"
              >
                ساعة الانصراف (يدوي)
              </label>
              <ManualTimeInput
                id="rem-end-time"
                value={reminders.workEndTime}
                stepMinutes={1}
                ariaLabel="ساعة الانصراف"
                onChangeValue={(nextHHMM) => patch({ workEndTime: nextHHMM })}
                containerClassName="bg-white dark:bg-slate-900"
              />
            </div>
          </div>

          <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-900/60 cursor-pointer">
            <input
              type="checkbox"
              checked={reminders.remindOvertimeStartEnabled !== false}
              onChange={(e) => patch({ remindOvertimeStartEnabled: e.target.checked })}
              className="w-4 h-4 mt-0.5 rounded border-amber-400 text-amber-600 focus:ring-amber-500 shrink-0"
            />
            <span className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
              <strong className="text-amber-800 dark:text-amber-300">
                إشعار على الهاتف إن ساعات العمل خلصت واللي بعد كدا إضافي
              </strong>{' '}
              — يبعتلك إشعار تلقائي في ميعاد الانصراف الرسمي أو أول ما تكمل ساعاتك اليومية من وقت بصمة
              الدخول.
            </span>
          </label>

          {/* Smart Forgotten Check-Out Alert — 100% User Configurable */}
          <div className="p-3 rounded-xl bg-orange-50/70 dark:bg-orange-950/20 border border-orange-200/80 dark:border-orange-900/60 space-y-2.5">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={reminders.remindForgotCheckoutEnabled !== false}
                onChange={(e) => patch({ remindForgotCheckoutEnabled: e.target.checked })}
                className="w-4 h-4 mt-0.5 rounded border-orange-400 text-orange-600 focus:ring-orange-500 shrink-0"
              />
              <span className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                <strong className="text-orange-800 dark:text-orange-300">
                  تنبيه ذكي لو نسيت تقفل الوردية (حدد ميعاده بنفسك)
                </strong>{' '}
                — اختار ينبّهك بعد مدة محددة بالدقيقة بعد نهاية الشغل، أو في ساعة محددة من اختيارك
                لو الوردية لسه مفتوحة.
              </span>
            </label>

            {reminders.remindForgotCheckoutEnabled !== false &&
              (() => {
                const forgotMode: ForgotCheckoutMode =
                  reminders.forgotCheckoutMode === 'fixed_time' ? 'fixed_time' : 'after_shift';
                const extraMins = getForgotCheckoutExtraMinutes(reminders);
                const extraHoursVal = Math.round((extraMins / 60) * 10000) / 10000;
                const fixedTimeVal = reminders.forgotCheckoutFixedTime || '22:00';
                const estTriggerAfterEndHHMM = minutesToHHMM(
                  parseTimeToMinutes(reminders.workEndTime) + extraMins
                );

                return (
                  <div className="space-y-2.5 ps-0 sm:ps-6">
                    {/* Mode Selector */}
                    <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-white/90 dark:bg-slate-900 border border-orange-200/80 dark:border-orange-800/70">
                      <button
                        type="button"
                        onClick={() => patch({ forgotCheckoutMode: 'after_shift' })}
                        className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-bold transition-colors ${
                          forgotMode === 'after_shift'
                            ? 'bg-orange-600 text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        بعد نهاية الشغل بمدة
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          patch({
                            forgotCheckoutMode: 'fixed_time',
                            forgotCheckoutFixedTime: fixedTimeVal,
                          })
                        }
                        className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-bold transition-colors ${
                          forgotMode === 'fixed_time'
                            ? 'bg-orange-600 text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        في ساعة محددة أختارها
                      </button>
                    </div>

                    {forgotMode === 'after_shift' ? (
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                            نبّهني بعد نهاية ساعات العمل بـ (س : د):
                          </span>
                          <ManualDurationInput
                            hoursValue={extraHoursVal}
                            stepMinutes={1}
                            minMinutes={5}
                            maxMinutes={16 * 60}
                            ariaLabel="مدة التنبيه الذكي بعد الشغل"
                            onChangeHours={(nextHrs) => {
                              const nextMins = Math.max(5, Math.min(16 * 60, Math.round(nextHrs * 60)));
                              patch({
                                forgotCheckoutAfterMinutes: nextMins,
                                forgotCheckoutAfterHours: Math.round((nextMins / 60) * 100) / 100,
                              });
                            }}
                            containerClassName="w-44 bg-white dark:bg-slate-900"
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {[30, 60, 120, 180, 240].map((presetMins) => {
                            const active = extraMins === presetMins;
                            return (
                              <button
                                key={presetMins}
                                type="button"
                                onClick={() =>
                                  patch({
                                    forgotCheckoutAfterMinutes: presetMins,
                                    forgotCheckoutAfterHours: presetMins / 60,
                                  })
                                }
                                className={`min-h-[30px] px-2.5 rounded-lg border text-[11px] font-bold tabular-nums transition-colors ${
                                  active
                                    ? 'bg-orange-600 border-orange-600 text-white'
                                    : 'bg-white dark:bg-slate-900 border-orange-200 dark:border-orange-800 text-slate-700 dark:text-slate-300 hover:border-orange-400'
                                }`}
                              >
                                {presetMins < 60
                                  ? `${presetMins} دقيقة`
                                  : `${presetMins / 60} ${presetMins === 60 ? 'ساعة' : 'ساعات'}`}
                              </button>
                            );
                          })}
                        </div>

                        <p className="text-[11px] font-semibold text-orange-800 dark:text-orange-300 tabular-nums">
                          التنبيه الحالي: بعد نهاية ساعاتك بـ{' '}
                          <span className="font-mono">{formatHoursToHrMinAr(extraHoursVal)}</span>{' '}
                          (مثلاً لو خروجك {formatTimeAr12h(reminders.workEndTime)} هينبّهك الساعة{' '}
                          <span className="font-mono">{formatTimeAr12h(estTriggerAfterEndHHMM)}</span>)
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                            ساعة التنبيه لو نسيت تقفل الوردية:
                          </span>
                          <ManualTimeInput
                            value={fixedTimeVal}
                            stepMinutes={1}
                            ariaLabel="ساعة التنبيه الذكي لو نسيت تقفل الوردية"
                            onChangeValue={(nextHHMM) =>
                              patch({ forgotCheckoutFixedTime: nextHHMM })
                            }
                            containerClassName="w-52 bg-white dark:bg-slate-900"
                          />
                        </div>
                        <p className="text-[11px] font-semibold text-orange-800 dark:text-orange-300 tabular-nums">
                          لو الوردية لسه مفتوحة لحد الساعة{' '}
                          <span className="font-mono">{formatTimeAr12h(fixedTimeVal)}</span> هيبعتلك
                          التنبيه الذكي تلقائياً وتقدر تعدّل خروجك يدوياً.
                        </p>
                      </div>
                    )}
                  </div>
                );
              })()}
          </div>
        </div>
      </div>

      {/* Active Work Days Manual Picker + Quick Count Presets */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
            أيام العمل في الأسبوع اللي يرن فيها المنبّه تلقائياً ({reminders.activeDays.length} أيام محددة)
          </label>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { label: '5 أيام (أحد–خميس)', days: [0, 1, 2, 3, 4] },
                { label: '6 أيام (سبت–خميس)', days: [6, 0, 1, 2, 3, 4] },
                { label: '7 أيام (كل الأسبوع)', days: [6, 0, 1, 2, 3, 4, 5] },
              ] as Array<{ label: string; days: number[] }>
            ).map((preset) => {
              const isSelected =
                preset.days.length === reminders.activeDays.length &&
                preset.days.every((d) => reminders.activeDays.includes(d));
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => patch({ activeDays: preset.days })}
                  className={`min-h-[30px] px-2.5 rounded-lg border text-[11px] font-bold transition-colors ${
                    isSelected
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-800 dark:text-emerald-200'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-400'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>
        <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
          {CALENDAR_HEADERS_SAT_FIRST.map((day) => {
            const active = reminders.activeDays.includes(day.jsDay);
            return (
              <button
                key={day.jsDay}
                type="button"
                onClick={() => toggleDay(day.jsDay)}
                className={`min-h-[42px] px-2 rounded-xl border text-xs font-bold transition-colors ${
                  active
                    ? 'bg-emerald-700 border-emerald-700 text-white'
                    : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                }`}
              >
                {day.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Additional Custom Manual Reminders */}
      <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            تنبيهات يدوية إضافية ({reminders.customReminders.length})
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            أضف أي ميعاد إضافي يهمك (مثلاً: ميعاد المواصلات، استراحة، تسليم الوردية)
          </p>
        </div>

        <form onSubmit={handleAddCustom} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-4">
            <ManualTimeInput
              value={customTime}
              stepMinutes={1}
              ariaLabel="وقت التنبيه الإضافي"
              onChangeValue={setCustomTime}
            />
          </div>
          <input
            type="text"
            value={customLabel}
            onChange={(e) => setCustomLabel(e.target.value)}
            placeholder="عنوان التنبيه (مثلاً: ميعاد أتوبيس الشغل)..."
            className="sm:col-span-5 min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
          />
          <button
            type="submit"
            className="sm:col-span-3 min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة تنبيه</span>
          </button>
        </form>

        {reminders.customReminders.length > 0 && (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            {reminders.customReminders.map((item) => (
              <div
                key={item.id}
                className="px-3.5 py-2.5 bg-slate-50/50 dark:bg-slate-950/40 flex items-center justify-between gap-3"
              >
                <label className="flex items-center gap-2.5 min-w-0 cursor-pointer flex-1">
                  <input
                    type="checkbox"
                    checked={item.enabled}
                    onChange={() => toggleCustom(item.id)}
                    className="w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600 shrink-0"
                  />
                  <span className="font-mono text-xs font-bold text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                    {formatTimeAr12h(item.time)}
                  </span>
                  <span
                    className={`text-sm font-semibold truncate ${
                      item.enabled
                        ? 'text-slate-900 dark:text-slate-100'
                        : 'text-slate-400 line-through'
                    }`}
                  >
                    {item.label}
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() => deleteCustom(item.id)}
                  aria-label={`حذف تنبيه ${item.label}`}
                  className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600 flex items-center justify-center shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Custom Phone Audio Ringtone Picker */}
      <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Music className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
                نغمة التنبيه (اختر ملف صوت من هاتفك)
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {reminders.customToneName
                  ? `النغمة المختارة: ${reminders.customToneName}`
                  : 'النغمة الحالية: النغمة الافتراضية المدمجة'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => toneInputRef.current?.click()}
              className="min-h-[40px] px-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-xs font-bold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100/70 flex items-center gap-1.5 whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>اختيار نغمة من الهاتف</span>
            </button>
            <input
              ref={toneInputRef}
              type="file"
              accept="audio/*,.mp3,.wav,.m4a,.ogg,.aac"
              onChange={handleSelectToneFile}
              className="hidden"
            />

            <button
              type="button"
              onClick={handleTogglePreviewTone}
              className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap"
            >
              {isPreviewPlaying ? (
                <>
                  <Square className="w-3.5 h-3.5 text-rose-600" />
                  <span>إيقاف</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                  <span>تشغيل النغمة</span>
                </>
              )}
            </button>

            {reminders.customToneName && (
              <button
                type="button"
                onClick={handleResetTone}
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-rose-600 flex items-center gap-1 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>الافتراضية</span>
              </button>
            )}
          </div>
        </div>

        {toneStatus && (
          <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            {toneStatus}
          </p>
        )}
      </div>

      {/* Sound, Browser Notification Permission & Live Test */}
      <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => patch({ soundEnabled: !reminders.soundEnabled })}
            className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap"
          >
            {reminders.soundEnabled ? (
              <Volume2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            ) : (
              <VolumeX className="w-4 h-4 text-slate-400" />
            )}
            <span>{reminders.soundEnabled ? 'نغمة التنبيه: شغّالة' : 'نغمة التنبيه: صامت'}</span>
          </button>

          {notifPerm !== 'unsupported' && notifPerm !== 'granted' && (
            <button
              type="button"
              onClick={handleRequestNotif}
              className="min-h-[40px] px-3.5 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-xs font-bold text-emerald-800 dark:text-emerald-200 flex items-center gap-1.5 whitespace-nowrap"
            >
              <BellRing className="w-4 h-4" />
              <span>
                {notifPerm === 'denied'
                  ? 'الإشعارات محظورة من المتصفح'
                  : 'تفعيل إشعارات الجهاز'}
              </span>
            </button>
          )}

          {notifPerm === 'granted' && (
            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 px-1">
              إشعارات الجهاز مفعّلة
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onTestReminder}
          className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 whitespace-nowrap"
        >
          <BellRing className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
          <span>تجربة التنبيه الآن</span>
        </button>
      </div>
    </section>
  );
};
