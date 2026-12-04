import React, { useEffect, useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';

interface ManualNumberInputProps {
  id?: string;
  value: number;
  onChangeValue: (next: number) => void;
  min?: number;
  max?: number;
  /** Increment/decrement step when using the + / - buttons */
  step?: number;
  integer?: boolean;
  allowNegative?: boolean;
  /** When true, displays empty input instead of "0" when value is 0 */
  emptyWhenZero?: boolean;
  /** When true, renders + and - stepper buttons right beside the input box */
  showStepper?: boolean;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  /** Optional extra classes on the outer stepper container */
  containerClassName?: string;
}

const ARABIC_DIGIT_MAP: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
  '٫': '.',
  '،': '.',
  ',': '.',
};

export function normalizeNumericText(
  raw: string,
  integer: boolean,
  allowNegative = false
): string {
  let converted = '';
  for (const ch of raw) {
    converted += ARABIC_DIGIT_MAP[ch] ?? ch;
  }

  let out = '';
  let hasDot = false;
  for (let i = 0; i < converted.length; i += 1) {
    const ch = converted[i];
    if (allowNegative && ch === '-' && out.length === 0) {
      out += '-';
    } else if (ch >= '0' && ch <= '9') {
      out += ch;
    } else if (!integer && ch === '.' && !hasDot) {
      out += '.';
      hasDot = true;
    }
  }
  return out;
}

function formatExternalValue(value: number, emptyWhenZero: boolean): string {
  if (!Number.isFinite(value)) return '';
  if (emptyWhenZero && value === 0) return '';
  return String(value);
}

/**
 * Frictionless manual numeric input:
 * - Allows completely erasing the field without snapping back to 0 mid-typing
 * - Supports Arabic-Indic numerals on mobile keyboards automatically
 * - Clamps to min/max cleanly on blur instead of fighting the user while typing
 * - Optional tactile + / - stepper buttons on the side of the box
 */
export const ManualNumberInput: React.FC<ManualNumberInputProps> = ({
  id,
  value,
  onChangeValue,
  min = 0,
  max,
  step = 1,
  integer = false,
  allowNegative = false,
  emptyWhenZero = false,
  showStepper = false,
  placeholder = '0',
  ariaLabel,
  className = '',
  containerClassName = '',
}) => {
  const [draft, setDraft] = useState<string>(() =>
    formatExternalValue(value, emptyWhenZero)
  );
  const focusedRef = useRef(false);
  const latestNumRef = useRef(Number.isFinite(value) ? value : 0);
  latestNumRef.current = Number.isFinite(value) ? value : 0;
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
      setDraft(formatExternalValue(value, emptyWhenZero));
    }
  }, [value, emptyWhenZero]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const cleaned = normalizeNumericText(e.target.value, integer, allowNegative);
    setDraft(cleaned);

    if (cleaned === '' || cleaned === '.' || cleaned === '-' || cleaned === '-.') {
      if (min <= 0) {
        latestNumRef.current = 0;
        onChangeValue(0);
      }
      return;
    }

    const parsed = integer ? parseInt(cleaned, 10) : parseFloat(cleaned);
    if (!Number.isFinite(parsed)) return;

    const clampedMax = max !== undefined ? Math.min(max, parsed) : parsed;
    if (clampedMax >= min) {
      latestNumRef.current = clampedMax;
      onChangeValue(clampedMax);
    }
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    focusedRef.current = true;
    if (draft === '0') {
      e.target.select();
    }
  };

  const handleBlur = () => {
    focusedRef.current = false;
    const cleaned = normalizeNumericText(draft, integer, allowNegative);
    if (cleaned === '' || cleaned === '.' || cleaned === '-' || cleaned === '-.') {
      const fallback = min > 0 ? min : 0;
      latestNumRef.current = fallback;
      onChangeValue(fallback);
      setDraft(formatExternalValue(fallback, emptyWhenZero));
      return;
    }

    let parsed = integer ? parseInt(cleaned, 10) : parseFloat(cleaned);
    if (!Number.isFinite(parsed)) parsed = min > 0 ? min : 0;
    if (parsed < min) parsed = min;
    if (max !== undefined && parsed > max) parsed = max;

    latestNumRef.current = parsed;
    onChangeValue(parsed);
    setDraft(formatExternalValue(parsed, emptyWhenZero));
  };

  const applyStep = (delta: number) => {
    const base = Number.isFinite(latestNumRef.current) ? latestNumRef.current : 0;
    const stepDecimals = String(step).includes('.') ? String(step).split('.')[1].length : 0;
    const precision = integer ? 0 : Math.min(6, Math.max(2, stepDecimals + 1));
    let next = Number((base + delta).toFixed(precision));

    if (next < min) next = min;
    if (max !== undefined && next > max) next = max;
    if (integer) next = Math.round(next);

    latestNumRef.current = next;
    onChangeValue(next);
    setDraft(formatExternalValue(next, emptyWhenZero));
  };

  const startHoldStep = (delta: number) => {
    stopHold();
    applyStep(delta);
    holdTimeoutRef.current = window.setTimeout(() => {
      holdIntervalRef.current = window.setInterval(() => {
        applyStep(delta);
      }, 75);
    }, 360);
  };

  if (!showStepper) {
    return (
      <input
        id={id}
        type="text"
        inputMode={integer ? 'numeric' : 'decimal'}
        dir="ltr"
        autoComplete="off"
        value={draft}
        onChange={handleChange}
        onFocus={handleFocus}
        onBlur={handleBlur}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className={className}
      />
    );
  }

  const numericCurrent = Number.isFinite(value) ? value : 0;
  const atMin = numericCurrent <= min && draft !== '';
  const atMax = max !== undefined && numericCurrent >= max;

  return (
    <div
      className={`flex items-stretch overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-600/20 transition-colors ${containerClassName}`}
    >
      <input
        id={id}
        type="text"
        inputMode={integer ? 'numeric' : 'decimal'}
        dir="ltr"
        autoComplete="off"
        value={draft}
        onChange={handleChange}
        onFocus={handleFocus}
        onBlur={handleBlur}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className={`flex-1 min-w-0 min-h-[42px] px-3 bg-transparent text-sm font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none ${className}`}
      />
      <div className="flex items-stretch shrink-0 border-s border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
        <button
          type="button"
          disabled={atMax}
          onPointerDown={(e) => {
            e.preventDefault();
            if (!atMax) startHoldStep(step);
          }}
          onPointerUp={stopHold}
          onPointerLeave={stopHold}
          onPointerCancel={stopHold}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              applyStep(step);
            }
          }}
          aria-label={ariaLabel ? `زيادة ${ariaLabel}` : 'زيادة'}
          title={`+${step}`}
          className="w-10 min-h-[42px] touch-manipulation select-none flex items-center justify-center text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 active:bg-emerald-100 dark:active:bg-emerald-950 disabled:opacity-35 disabled:pointer-events-none transition-colors"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
        </button>
        <button
          type="button"
          disabled={atMin}
          onPointerDown={(e) => {
            e.preventDefault();
            if (!atMin) startHoldStep(-step);
          }}
          onPointerUp={stopHold}
          onPointerLeave={stopHold}
          onPointerCancel={stopHold}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              applyStep(-step);
            }
          }}
          aria-label={ariaLabel ? `إنقاص ${ariaLabel}` : 'إنقاص'}
          title={`-${step}`}
          className="w-10 min-h-[42px] touch-manipulation select-none flex items-center justify-center border-s border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 active:bg-rose-100 dark:active:bg-rose-950 disabled:opacity-35 disabled:pointer-events-none transition-colors"
        >
          <Minus className="w-4 h-4 stroke-[2.5]" />
        </button>
      </div>
    </div>
  );
};
