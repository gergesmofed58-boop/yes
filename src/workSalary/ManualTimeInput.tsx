import React, { useEffect, useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { minutesToHHMM, parseTimeToMinutes } from './reminderUtils';
import { normalizeNumericText } from './ManualNumberInput';

interface ManualTimeInputProps {
  id?: string;
  /** Standard 24-hour "HH:MM" string */
  value: string;
  onChangeValue: (nextHHMM: string) => void;
  /** Minutes added/subtracted on + / - tap (default 1 minute) */
  stepMinutes?: number;
  ariaLabel?: string;
  containerClassName?: string;
}

function splitTo12Hour(hhmm: string): { hour12: number; minute: number; period: 'am' | 'pm' } {
  const total = parseTimeToMinutes(hhmm || '08:00');
  const h24 = Math.floor(total / 60) % 24;
  const minute = total % 60;
  const period: 'am' | 'pm' = h24 >= 12 ? 'pm' : 'am';
  const hour12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return { hour12, minute, period };
}

function combineToHHMM(hour12: number, minute: number, period: 'am' | 'pm'): string {
  const safeMin = Math.max(0, Math.min(59, Math.round(minute)));
  let h24 = Math.max(1, Math.min(12, Math.round(hour12))) % 12;
  if (period === 'pm') h24 += 12;
  return `${String(h24).padStart(2, '0')}:${String(safeMin).padStart(2, '0')}`;
}

/**
 * 100% manual phone-ready Arabic time input (HH : MM + ص/م + 1-minute +/- stepper).
 * Steps by 1 minute on tap, supports press-and-hold on touchscreens, and allows direct typing.
 */
export const ManualTimeInput: React.FC<ManualTimeInputProps> = ({
  id,
  value,
  onChangeValue,
  stepMinutes = 1,
  ariaLabel,
  containerClassName = '',
}) => {
  const parsed = splitTo12Hour(value);
  const [hourDraft, setHourDraft] = useState(String(parsed.hour12));
  const [minDraft, setMinDraft] = useState(String(parsed.minute).padStart(2, '0'));
  const focusedRef = useRef(false);
  const latestTotalMinsRef = useRef(parseTimeToMinutes(value || '08:00'));
  latestTotalMinsRef.current = parseTimeToMinutes(value || '08:00');

  const holdTimeoutRef = useRef<number | null>(null);
  const holdIntervalRef = useRef<number | null>(null);

  const stopHold = () => {
    if (holdTimeoutRef.current !== null) {
      window.clearTimeout(holdTimeoutRef.current);
      holdTimeoutRef.current = null;
    }
    if (holdIntervalRef.current !== null) {
      window.clearInterval(holdIntervalRef.current);
      holdIntervalRef.current = null;
    }
  };

  useEffect(() => () => stopHold(), []);

  useEffect(() => {
    if (!focusedRef.current) {
      const next = splitTo12Hour(value);
      setHourDraft(String(next.hour12));
      setMinDraft(String(next.minute).padStart(2, '0'));
    }
  }, [value]);

  const commitDrafts = (hText: string, mText: string, periodOverride?: 'am' | 'pm') => {
    const current = splitTo12Hour(value);
    const activePeriod = periodOverride ?? current.period;

    const cleanH = normalizeNumericText(hText, true);
    const cleanM = normalizeNumericText(mText, true);

    let rawH = cleanH === '' ? current.hour12 : parseInt(cleanH, 10);
    let rawM = cleanM === '' ? 0 : parseInt(cleanM, 10);
    if (!Number.isFinite(rawH)) rawH = current.hour12;
    if (!Number.isFinite(rawM)) rawM = 0;

    rawM = Math.max(0, Math.min(59, rawM));

    // Allow users who naturally type 24-hour values like "17" or "0"
    let finalPeriod = activePeriod;
    let finalH12 = rawH;
    if (rawH === 0) {
      finalH12 = 12;
      finalPeriod = 'am';
    } else if (rawH >= 13 && rawH <= 23) {
      finalH12 = rawH - 12;
      finalPeriod = 'pm';
    } else if (rawH > 23) {
      finalH12 = 12;
    }

    const hhmm = combineToHHMM(finalH12, rawM, finalPeriod);
    latestTotalMinsRef.current = parseTimeToMinutes(hhmm);
    onChangeValue(hhmm);
    const synced = splitTo12Hour(hhmm);
    setHourDraft(String(synced.hour12));
    setMinDraft(String(synced.minute).padStart(2, '0'));
  };

  const handleStep = (deltaMinutes: number) => {
    const nextTotal = ((latestTotalMinsRef.current + deltaMinutes) % 1440 + 1440) % 1440;
    latestTotalMinsRef.current = nextTotal;
    const nextHHMM = minutesToHHMM(nextTotal);
    onChangeValue(nextHHMM);
    const synced = splitTo12Hour(nextHHMM);
    setHourDraft(String(synced.hour12));
    setMinDraft(String(synced.minute).padStart(2, '0'));
  };

  const startHoldStep = (deltaMinutes: number) => {
    stopHold();
    handleStep(deltaMinutes);
    holdTimeoutRef.current = window.setTimeout(() => {
      holdIntervalRef.current = window.setInterval(() => {
        handleStep(deltaMinutes);
      }, 65);
    }, 360);
  };

  const handleTogglePeriod = () => {
    const nextPeriod = parsed.period === 'am' ? 'pm' : 'am';
    commitDrafts(hourDraft, minDraft, nextPeriod);
  };

  return (
    <div
      className={`flex items-stretch overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-600/20 transition-colors ${containerClassName}`}
    >
      {/* Manual HH : MM + AM/PM */}
      <div className="flex-1 min-w-0 flex items-center justify-center gap-1 px-2 min-h-[42px]">
        <div dir="ltr" className="flex items-center gap-0.5">
          <input
            id={id}
            type="text"
            inputMode="numeric"
            maxLength={2}
            autoComplete="off"
            value={hourDraft}
            onFocus={(e) => {
              focusedRef.current = true;
              e.target.select();
            }}
            onChange={(e) => {
              const cleaned = normalizeNumericText(e.target.value, true).slice(0, 2);
              setHourDraft(cleaned);
            }}
            onBlur={() => {
              focusedRef.current = false;
              commitDrafts(hourDraft, minDraft);
            }}
            aria-label={ariaLabel ? `ساعة ${ariaLabel}` : 'الساعة'}
            className="w-8 py-1 rounded-md text-center bg-transparent text-sm font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:bg-white dark:focus:bg-slate-900"
          />
          <span className="font-mono font-bold text-slate-400 select-none">:</span>
          <input
            type="text"
            inputMode="numeric"
            maxLength={2}
            autoComplete="off"
            value={minDraft}
            onFocus={(e) => {
              focusedRef.current = true;
              e.target.select();
            }}
            onChange={(e) => {
              const cleaned = normalizeNumericText(e.target.value, true).slice(0, 2);
              setMinDraft(cleaned);
            }}
            onBlur={() => {
              focusedRef.current = false;
              commitDrafts(hourDraft, minDraft);
            }}
            aria-label={ariaLabel ? `دقائق ${ariaLabel}` : 'الدقائق'}
            className="w-8 py-1 rounded-md text-center bg-transparent text-sm font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:bg-white dark:focus:bg-slate-900"
          />
        </div>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleTogglePeriod}
          aria-label="تبديل صباحاً / مساءً"
          className="px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/70 text-xs font-bold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950 transition-colors shrink-0 touch-manipulation"
        >
          {parsed.period === 'am' ? 'ص' : 'م'}
        </button>
      </div>

      {/* Side + / - 1-Minute Stepper with Touch Hold-to-Repeat */}
      <div className="flex items-stretch shrink-0 border-s border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            startHoldStep(stepMinutes);
          }}
          onPointerUp={stopHold}
          onPointerLeave={stopHold}
          onPointerCancel={stopHold}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleStep(stepMinutes);
            }
          }}
          aria-label={ariaLabel ? `زيادة ${ariaLabel} دقيقة` : 'زيادة الوقت دقيقة'}
          title={`+${stepMinutes} دقيقة`}
          className="w-9 min-h-[42px] touch-manipulation select-none flex items-center justify-center text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 active:bg-emerald-100 dark:active:bg-emerald-950 transition-colors"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
        </button>
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            startHoldStep(-stepMinutes);
          }}
          onPointerUp={stopHold}
          onPointerLeave={stopHold}
          onPointerCancel={stopHold}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleStep(-stepMinutes);
            }
          }}
          aria-label={ariaLabel ? `إنقاص ${ariaLabel} دقيقة` : 'إنقاص الوقت دقيقة'}
          title={`-${stepMinutes} دقيقة`}
          className="w-9 min-h-[42px] touch-manipulation select-none flex items-center justify-center border-s border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 active:bg-rose-100 dark:active:bg-rose-950 transition-colors"
        >
          <Minus className="w-4 h-4 stroke-[2.5]" />
        </button>
      </div>
    </div>
  );
};
