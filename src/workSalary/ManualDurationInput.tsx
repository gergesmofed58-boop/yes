import React, { useEffect, useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { normalizeNumericText } from './ManualNumberInput';

interface ManualDurationInputProps {
  id?: string;
  /** Duration in decimal hours (stored with lossless minute precision) */
  hoursValue: number;
  onChangeHours: (nextHours: number) => void;
  minMinutes?: number;
  maxMinutes?: number;
  /** Minutes added/subtracted on each + / - tap (default 1 minute) */
  stepMinutes?: number;
  ariaLabel?: string;
  containerClassName?: string;
}

function hoursToTotalMinutes(hours: number): number {
  if (!Number.isFinite(hours) || hours <= 0) return 0;
  return Math.max(0, Math.round(hours * 60));
}

function totalMinutesToHours(totalMinutes: number): number {
  return Math.round((Math.max(0, Math.round(totalMinutes)) / 60) * 10000) / 10000;
}

/**
 * 100% manual phone-ready duration counter (ساعات : دقائق):
 * - Steps by 1 minute on +/- tap (never jumps by 15 or 0.5)
 * - Supports press-and-hold smooth auto-repeat on touchscreens
 * - Lets user type exact hours and minutes manually with mobile numeric keypad
 */
export const ManualDurationInput: React.FC<ManualDurationInputProps> = ({
  id,
  hoursValue,
  onChangeHours,
  minMinutes = 0,
  maxMinutes = 24 * 60,
  stepMinutes = 1,
  ariaLabel,
  containerClassName = '',
}) => {
  const totalMins = Math.max(minMinutes, Math.min(maxMinutes, hoursToTotalMinutes(hoursValue)));
  const currentHours = Math.floor(totalMins / 60);
  const currentMins = totalMins % 60;

  const [hourDraft, setHourDraft] = useState(String(currentHours));
  const [minDraft, setMinDraft] = useState(String(currentMins).padStart(2, '0'));
  const focusedRef = useRef(false);
  const latestTotalRef = useRef(totalMins);
  latestTotalRef.current = totalMins;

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
      setHourDraft(String(currentHours));
      setMinDraft(String(currentMins).padStart(2, '0'));
    }
  }, [currentHours, currentMins]);

  const commitMinutes = (nextTotal: number) => {
    const clamped = Math.max(minMinutes, Math.min(maxMinutes, Math.round(nextTotal)));
    latestTotalRef.current = clamped;
    onChangeHours(totalMinutesToHours(clamped));
    setHourDraft(String(Math.floor(clamped / 60)));
    setMinDraft(String(clamped % 60).padStart(2, '0'));
  };

  const commitDrafts = (hText: string, mText: string) => {
    const cleanH = normalizeNumericText(hText, true);
    const cleanM = normalizeNumericText(mText, true);
    const parsedH = cleanH === '' ? 0 : Math.max(0, parseInt(cleanH, 10) || 0);
    const parsedM = cleanM === '' ? 0 : Math.max(0, parseInt(cleanM, 10) || 0);
    commitMinutes(parsedH * 60 + parsedM);
  };

  const startHoldStep = (delta: number) => {
    stopHold();
    commitMinutes(latestTotalRef.current + delta);
    holdTimeoutRef.current = window.setTimeout(() => {
      holdIntervalRef.current = window.setInterval(() => {
        commitMinutes(latestTotalRef.current + delta);
      }, 65);
    }, 360);
  };

  const atMin = totalMins <= minMinutes;
  const atMax = totalMins >= maxMinutes;

  return (
    <div
      className={`flex items-stretch overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-600/20 transition-colors ${containerClassName}`}
    >
      {/* Manual Hours : Minutes */}
      <div className="flex-1 min-w-0 flex items-center justify-center gap-1.5 px-2 min-h-[42px]">
        <div dir="ltr" className="flex items-center gap-1">
          <div className="flex items-center gap-0.5">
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
                const h = cleaned === '' ? 0 : parseInt(cleaned, 10) || 0;
                const m = minDraft === '' ? 0 : parseInt(normalizeNumericText(minDraft, true), 10) || 0;
                const next = Math.max(minMinutes, Math.min(maxMinutes, h * 60 + m));
                latestTotalRef.current = next;
                onChangeHours(totalMinutesToHours(next));
              }}
              onBlur={() => {
                focusedRef.current = false;
                commitDrafts(hourDraft, minDraft);
              }}
              aria-label={ariaLabel ? `ساعات ${ariaLabel}` : 'الساعات'}
              className="w-8 py-1 rounded-md text-center bg-transparent text-sm font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:bg-white dark:focus:bg-slate-900"
            />
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 select-none">
              س
            </span>
          </div>

          <span className="font-mono font-bold text-slate-400 select-none">:</span>

          <div className="flex items-center gap-0.5">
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
                const h = hourDraft === '' ? 0 : parseInt(normalizeNumericText(hourDraft, true), 10) || 0;
                const m = cleaned === '' ? 0 : parseInt(cleaned, 10) || 0;
                const next = Math.max(minMinutes, Math.min(maxMinutes, h * 60 + Math.min(59, m)));
                latestTotalRef.current = next;
                onChangeHours(totalMinutesToHours(next));
              }}
              onBlur={() => {
                focusedRef.current = false;
                commitDrafts(hourDraft, minDraft);
              }}
              aria-label={ariaLabel ? `دقائق ${ariaLabel}` : 'الدقائق'}
              className="w-8 py-1 rounded-md text-center bg-transparent text-sm font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:bg-white dark:focus:bg-slate-900"
            />
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 select-none">
              د
            </span>
          </div>
        </div>
      </div>

      {/* Side + / - 1-Minute Stepper with Touch Hold-to-Repeat */}
      <div className="flex items-stretch shrink-0 border-s border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
        <button
          type="button"
          disabled={atMax}
          onPointerDown={(e) => {
            e.preventDefault();
            if (!atMax) startHoldStep(stepMinutes);
          }}
          onPointerUp={stopHold}
          onPointerLeave={stopHold}
          onPointerCancel={stopHold}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              commitMinutes(latestTotalRef.current + stepMinutes);
            }
          }}
          aria-label={ariaLabel ? `زيادة ${ariaLabel} دقيقة` : 'زيادة دقيقة'}
          title={`+${stepMinutes} دقيقة`}
          className="w-10 min-h-[42px] touch-manipulation select-none flex items-center justify-center text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 active:bg-emerald-100 dark:active:bg-emerald-950 disabled:opacity-35 disabled:pointer-events-none transition-colors"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
        </button>
        <button
          type="button"
          disabled={atMin}
          onPointerDown={(e) => {
            e.preventDefault();
            if (!atMin) startHoldStep(-stepMinutes);
          }}
          onPointerUp={stopHold}
          onPointerLeave={stopHold}
          onPointerCancel={stopHold}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              commitMinutes(latestTotalRef.current - stepMinutes);
            }
          }}
          aria-label={ariaLabel ? `إنقاص ${ariaLabel} دقيقة` : 'إنقاص دقيقة'}
          title={`-${stepMinutes} دقيقة`}
          className="w-10 min-h-[42px] touch-manipulation select-none flex items-center justify-center border-s border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 active:bg-rose-100 dark:active:bg-rose-950 disabled:opacity-35 disabled:pointer-events-none transition-colors"
        >
          <Minus className="w-4 h-4 stroke-[2.5]" />
        </button>
      </div>
    </div>
  );
};
