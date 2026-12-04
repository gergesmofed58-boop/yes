import React, { useState } from 'react';
import { Check, Copy, HelpCircle, KeyRound, RefreshCw, ShieldAlert } from 'lucide-react';
import {
  RecoveryConfig,
  SECURITY_QUESTION_PRESETS,
  generateAndSaveRecoveryCode,
  loadRecoveryConfig,
  saveSecurityQuestionAnswer,
} from './biometricAuth';
import { copyTextMobileSafe } from './mobileUtils';

interface RecoverySettingsPanelProps {
  freshRecoveryCode?: string | null;
  onClearFreshCode?: () => void;
  onNotify?: (msg: string) => void;
}

export const RecoverySettingsPanel: React.FC<RecoverySettingsPanelProps> = ({
  freshRecoveryCode,
  onClearFreshCode,
  onNotify,
}) => {
  const [config, setConfig] = useState<RecoveryConfig>(() => loadRecoveryConfig());
  const [questionPreset, setQuestionPreset] = useState<string>(
    () =>
      (config.securityQuestion &&
      SECURITY_QUESTION_PRESETS.includes(config.securityQuestion)
        ? config.securityQuestion
        : SECURITY_QUESTION_PRESETS[0])
  );
  const [customQuestion, setCustomQuestion] = useState<string>(
    () =>
      config.securityQuestion && !SECURITY_QUESTION_PRESETS.includes(config.securityQuestion)
        ? config.securityQuestion
        : ''
  );
  const [useCustom, setUseCustom] = useState<boolean>(
    () =>
      Boolean(
        config.securityQuestion && !SECURITY_QUESTION_PRESETS.includes(config.securityQuestion)
      )
  );
  const [answerDraft, setAnswerDraft] = useState('');
  const [localFreshCode, setLocalFreshCode] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const displayedCode = localFreshCode || freshRecoveryCode || null;

  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalQuestion = useCustom ? customQuestion.trim() : questionPreset;
    if (!finalQuestion || finalQuestion.length < 4) {
      setFeedback({ type: 'err', text: 'اكتب سؤال الأمان بوضوح أولاً.' });
      return;
    }
    if (answerDraft.trim().length < 2) {
      setFeedback({ type: 'err', text: 'اكتب إجابة سهلة التذكر (حرفين على الأقل).' });
      return;
    }
    const next = await saveSecurityQuestionAnswer(finalQuestion, answerDraft);
    setConfig(next);
    setAnswerDraft('');
    setFeedback({
      type: 'ok',
      text: 'تم حفظ سؤال الأمان بنجاح — تقدر تستخدمه لاسترجاع رقم PIN التطبيق لو نسيته.',
    });
    onNotify?.('تم حفظ سؤال الأمان لاسترجاع كلمات المرور.');
  };

  const handleGenerateNewCode = async () => {
    const { code, config: next } = await generateAndSaveRecoveryCode();
    setConfig(next);
    setLocalFreshCode(code);
    onClearFreshCode?.();
    setCopiedCode(false);
    setFeedback({
      type: 'ok',
      text: 'تم توليد كود استرجاع طوارئ جديد — انسخه واحفظه في مكان آمن على موبايلك.',
    });
  };

  const handleCopyCode = async () => {
    if (!displayedCode) return;
    const ok = await copyTextMobileSafe(
      `كود استرجاع كلمات المرور لتطبيق حضوري: ${displayedCode}`
    );
    if (ok) {
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2400);
    }
  };

  return (
    <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-start gap-2">
          <HelpCircle className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
              طرق استرجاع رقم PIN التطبيق لو نسيته
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              اضبط سؤال أمان واحفظ كود الاسترجاع الطارئ عشان تقدر ترجع PIN التطبيق
              أوفلاين بدون فقدان أي بيانات
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
          <span
            className={`px-2.5 py-1 rounded-lg border ${
              config.securityAnswerHash
                ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                : 'bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300'
            }`}
          >
            {config.securityAnswerHash ? 'سؤال الأمان مضبوط' : 'سؤال الأمان غير مضبوط'}
          </span>
          <span
            className={`px-2.5 py-1 rounded-lg border ${
              config.recoveryCodeHash || displayedCode
                ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            {config.recoveryCodeHash || displayedCode ? 'كود الطوارئ جاهز' : 'بدون كود طوارئ'}
          </span>
        </div>
      </div>

      {/* Fresh Emergency Recovery Code Display Banner */}
      {displayedCode && (
        <div className="rounded-xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-800 p-3.5 space-y-2.5">
          <div className="flex items-start gap-2 text-xs text-amber-950 dark:text-amber-100">
            <ShieldAlert className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">احفظ كود الاسترجاع الطارئ ده الآن في مكان آمن!</div>
              <p className="text-[11px] text-amber-800 dark:text-amber-200 mt-0.5">
                لو نسيت PIN التطبيق، الكود ده يفتحه فوراً بدون ما يمسح بياناتك
                (ابعته لنفسك على واتساب أو اكتبه في ورقة).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 rounded-xl border border-amber-200 dark:border-amber-800/80 px-3.5 py-2.5">
            <span
              dir="ltr"
              className="text-base sm:text-lg font-mono font-bold tracking-wider text-slate-900 dark:text-slate-100 select-all"
            >
              {displayedCode}
            </span>
            <button
              type="button"
              onClick={handleCopyCode}
              className="min-h-[38px] px-3.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedCode ? 'اتنسخ الكود!' : 'نسخ كود الاسترجاع'}</span>
            </button>
          </div>
        </div>
      )}

      {/* 1. Security Question Form */}
      <form
        onSubmit={handleSaveQuestion}
        className="rounded-xl bg-slate-50/80 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 p-3.5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
            1. سؤال الأمان الشخصي
          </span>
          <button
            type="button"
            onClick={() => setUseCustom((v) => !v)}
            className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
          >
            {useCustom ? 'اختيار من الأسئلة الجاهزة' : 'كتابة سؤال مخصص بنفسك'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {useCustom ? (
            <input
              type="text"
              value={customQuestion}
              onChange={(e) => {
                setCustomQuestion(e.target.value);
                setFeedback(null);
              }}
              placeholder="اكتب سؤالك المخصص هنا..."
              className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-slate-100"
            />
          ) : (
            <select
              value={questionPreset}
              onChange={(e) => {
                setQuestionPreset(e.target.value);
                setFeedback(null);
              }}
              aria-label="اختيار سؤال الأمان"
              className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100"
            >
              {SECURITY_QUESTION_PRESETS.map((q) => (
                <option key={q} value={q}>
                  {q}
                </option>
              ))}
            </select>
          )}

          <input
            type="text"
            value={answerDraft}
            onChange={(e) => {
              setAnswerDraft(e.target.value);
              setFeedback(null);
            }}
            placeholder={
              config.securityAnswerHash
                ? 'اكتب إجابة جديدة لتحديث سؤال الأمان...'
                : 'اكتب إجابة السؤال (سهلة عليك وحدك)...'
            }
            className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleGenerateNewCode}
            className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            {config.recoveryCodeHash ? (
              <RefreshCw className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
            ) : (
              <KeyRound className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
            )}
            <span>
              {config.recoveryCodeHash
                ? 'توليد كود استرجاع طوارئ جديد'
                : 'توليد كود استرجاع طوارئ (HDR)'}
            </span>
          </button>

          <button
            type="submit"
            className="min-h-[38px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{config.securityAnswerHash ? 'تحديث سؤال الأمان' : 'حفظ سؤال الأمان'}</span>
          </button>
        </div>

        {feedback && (
          <p
            className={`text-xs font-bold ${
              feedback.type === 'ok'
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {feedback.text}
          </p>
        )}
      </form>
    </div>
  );
};
