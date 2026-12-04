import React, { useState } from 'react';
import { ArrowRight, Check, Delete, Fingerprint, HelpCircle, KeyRound, ShieldCheck } from 'lucide-react';
import hodoryLogo from '../assets/images/hodory_app_logo_1795935345056.jpg';
import {
  hasAnyRecoveryMethod,
  loadRecoveryConfig,
  loadVaultLockConfig,
  verifyDeviceBiometric,
  verifyRecoveryCode,
  verifySecurityAnswer,
} from './biometricAuth';

interface PinLockScreenProps {
  expectedPin: string;
  onUnlock: () => void;
  onResetPin?: (nextPin: string | null) => void;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'back'];

export const PinLockScreen: React.FC<PinLockScreenProps> = ({
  expectedPin,
  onUnlock,
  onResetPin,
}) => {
  const [entered, setEntered] = useState('');
  const [error, setError] = useState(false);
  const [bioError, setBioError] = useState<string | null>(null);
  const [bioBusy, setBioBusy] = useState(false);

  // Recovery flow states
  const [mode, setMode] = useState<'pin' | 'recover_verify' | 'recover_newpin'>('pin');
  const [answerDraft, setAnswerDraft] = useState('');
  const [codeDraft, setCodeDraft] = useState('');
  const [recoverError, setRecoverError] = useState<string | null>(null);
  const [newPinDraft, setNewPinDraft] = useState('');
  const [newPinError, setNewPinError] = useState<string | null>(null);

  const biometricConfig = loadVaultLockConfig();
  const recoveryConfig = loadRecoveryConfig();
  const hasRecovery = hasAnyRecoveryMethod(recoveryConfig);

  const handleBiometricUnlock = async (forRecovery = false) => {
    if (bioBusy) return;
    setBioBusy(true);
    setBioError(null);
    setRecoverError(null);
    const res = await verifyDeviceBiometric(biometricConfig);
    setBioBusy(false);
    if (res.ok) {
      if (forRecovery) {
        setMode('recover_newpin');
      } else {
        onUnlock();
      }
    } else {
      const msg = res.error || 'تعذّر التحقق بالبصمة — أدخل الرقم السري.';
      if (forRecovery) setRecoverError(msg);
      else setBioError(msg);
    }
  };

  const handleDigit = (digit: string) => {
    if (entered.length >= 4) return;
    const next = entered + digit;
    setEntered(next);
    setError(false);

    if (next.length === 4) {
      if (next === expectedPin) {
        onUnlock();
      } else {
        setError(true);
        window.setTimeout(() => {
          setEntered('');
        }, 380);
      }
    }
  };

  const handleBackspace = () => {
    setEntered((prev) => prev.slice(0, -1));
    setError(false);
  };

  const handleVerifyAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecoverError(null);
    const ok = await verifySecurityAnswer(answerDraft, recoveryConfig);
    if (ok) {
      setAnswerDraft('');
      setMode('recover_newpin');
    } else {
      setRecoverError('إجابة سؤال الأمان غير مطابقة — تأكد من الإجابة وجرّب تاني.');
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecoverError(null);
    const ok = await verifyRecoveryCode(codeDraft, recoveryConfig);
    if (ok) {
      setCodeDraft('');
      setMode('recover_newpin');
    } else {
      setRecoverError('كود الاسترجاع غير صحيح — تأكد من الأرقام وجرّب تاني.');
    }
  };

  const handleSaveNewPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(newPinDraft)) {
      setNewPinError('اكتب رقم سري جديد من 4 أرقام بالضبط.');
      return;
    }
    if (onResetPin) {
      onResetPin(newPinDraft);
    } else {
      onUnlock();
    }
  };

  // RECOVERY STEP 2: SET NEW 4-DIGIT PIN
  if (mode === 'recover_newpin') {
    return (
      <div className="min-h-[100dvh] bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 flex items-center justify-center p-4 pt-safe pb-safe">
        <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5 text-center">
          <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 mx-auto flex items-center justify-center">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
              تم التحقق بنجاح!
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              اكتب رقم سري جديد (4 أرقام) للتطبيق أو اضغط إلغاء القفل للدخول مباشرة — كل بياناتك
              محفوظة بأمان.
            </p>
          </div>

          <form onSubmit={handleSaveNewPin} className="space-y-3 text-start">
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={newPinDraft}
              onChange={(e) => {
                setNewPinDraft(e.target.value.replace(/\D/g, '').slice(0, 4));
                setNewPinError(null);
              }}
              placeholder="رقم PIN جديد (4 أرقام)"
              className="w-full min-h-[46px] px-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-center text-base font-mono font-bold tracking-widest text-slate-900 dark:text-slate-100"
            />
            {newPinError && (
              <p className="text-xs font-bold text-rose-600 dark:text-rose-400 text-center">
                {newPinError}
              </p>
            )}
            <button
              type="submit"
              className="w-full min-h-[46px] px-4 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors"
            >
              <Check className="w-4 h-4" />
              <span>حفظ الرقم الجديد وفتح التطبيق</span>
            </button>
          </form>

          {onResetPin && (
            <button
              type="button"
              onClick={() => onResetPin(null)}
              className="w-full min-h-[42px] px-4 rounded-2xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              إلغاء القفل والدخول مباشرة
            </button>
          )}
        </div>
      </div>
    );
  }

  // RECOVERY STEP 1: VERIFY VIA BIOMETRIC / SECURITY QUESTION / EMERGENCY CODE
  if (mode === 'recover_verify') {
    return (
      <div className="min-h-[100dvh] bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 flex items-center justify-center p-4 pt-safe pb-safe">
        <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setMode('pin');
                setRecoverError(null);
              }}
              className="min-h-[36px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>رجوع</span>
            </button>
            <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
              استرجاع الرقم السري
            </span>
          </div>

          <div className="text-center space-y-1">
            <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">
              نسيت الرقم السري للتطبيق؟
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              اختر أي طريقة متاحة للتحقق وإعادة تعيين رقم سري جديد بدون فقدان بياناتك
            </p>
          </div>

          {/* Method 1: Biometric */}
          {biometricConfig.biometricEnabled && (
            <button
              type="button"
              disabled={bioBusy}
              onClick={() => handleBiometricUnlock(true)}
              className="w-full min-h-[46px] px-4 rounded-2xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors"
            >
              <Fingerprint className="w-4 h-4" />
              <span>
                {bioBusy ? 'جاري التحقق من البصمة...' : 'التحقق ببصمة الجهاز وتغيير الرقم السري'}
              </span>
            </button>
          )}

          {/* Method 2: Security Question */}
          {recoveryConfig.securityQuestion && recoveryConfig.securityAnswerHash && (
            <form
              onSubmit={handleVerifyAnswer}
              className="rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5"
            >
              <div className="flex items-start gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                <HelpCircle className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>سؤال الأمان: {recoveryConfig.securityQuestion}</span>
              </div>
              <input
                type="text"
                value={answerDraft}
                onChange={(e) => {
                  setAnswerDraft(e.target.value);
                  setRecoverError(null);
                }}
                placeholder="اكتب إجابة سؤال الأمان..."
                className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                className="w-full min-h-[40px] px-4 rounded-xl bg-slate-900 dark:bg-emerald-700 hover:bg-slate-800 dark:hover:bg-emerald-800 text-white text-xs font-bold transition-colors"
              >
                تحقق بالإجابة
              </button>
            </form>
          )}

          {/* Method 3: Emergency Recovery Code */}
          {recoveryConfig.recoveryCodeHash && (
            <form
              onSubmit={handleVerifyCode}
              className="rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5"
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                <KeyRound className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                <span>كود الاسترجاع الطارئ (HDR-XXXX-XXXX)</span>
              </div>
              <input
                type="text"
                dir="ltr"
                value={codeDraft}
                onChange={(e) => {
                  setCodeDraft(e.target.value);
                  setRecoverError(null);
                }}
                placeholder="HDR-1234-5678"
                className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-center font-mono font-bold text-sm text-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                className="w-full min-h-[40px] px-4 rounded-xl bg-slate-900 dark:bg-emerald-700 hover:bg-slate-800 dark:hover:bg-emerald-800 text-white text-xs font-bold transition-colors"
              >
                تحقق بكود الاسترجاع
              </button>
            </form>
          )}

          {/* Legacy fallback ONLY if PIN was created before recovery methods existed */}
          {!hasRecovery && !biometricConfig.biometricEnabled && (
            <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800 p-3.5 space-y-2.5 text-center">
              <p className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                لم يتم ضبط سؤال أمان أو كود استرجاع قبل تفعيل هذا الرقم السري. يمكنك إعادة تعيين
                الرقم السري الآن ثم ضبط سؤال الأمان من الإعدادات لحماية حسابك.
              </p>
              <button
                type="button"
                onClick={() => setMode('recover_newpin')}
                className="w-full min-h-[42px] px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors"
              >
                إعادة تعيين الرقم السري الآن
              </button>
            </div>
          )}

          {recoverError && (
            <p className="text-xs font-bold text-rose-600 dark:text-rose-400 text-center">
              {recoverError}
            </p>
          )}
        </div>
      </div>
    );
  }

  // STANDARD PIN ENTRY SCREEN
  return (
    <div className="min-h-[100dvh] bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 flex items-center justify-center p-4 pt-safe pb-safe">
      <div className="w-full max-w-xs rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-7 space-y-5 text-center">
        <div className="space-y-2">
          <img
            src={hodoryLogo}
            alt="حضوري"
            referrerPolicy="no-referrer"
            className="w-14 h-14 rounded-2xl object-cover shadow-sm mx-auto"
          />
          <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            حضوري
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            أدخل الرقم السري المكوّن من 4 أرقام لفتح التطبيق
          </p>
        </div>

        {/* 4-dot PIN indicator */}
        <div className="flex items-center justify-center gap-3.5 py-1" dir="ltr">
          {[0, 1, 2, 3].map((idx) => {
            const filled = idx < entered.length;
            return (
              <span
                key={idx}
                className={`w-3.5 h-3.5 rounded-full border-2 transition-colors ${
                  error
                    ? 'border-rose-500 bg-rose-500'
                    : filled
                    ? 'border-emerald-700 bg-emerald-700 dark:border-emerald-400 dark:bg-emerald-400'
                    : 'border-slate-300 dark:border-slate-700 bg-transparent'
                }`}
              />
            );
          })}
        </div>

        {error && (
          <p className="text-xs font-bold text-rose-600 dark:text-rose-400 -mt-2">
            الرقم السري غير صحيح — جرّب تاني
          </p>
        )}

        {/* Touch Keypad */}
        <div className="grid grid-cols-3 gap-2.5" dir="ltr">
          {KEYS.map((key, idx) => {
            if (key === '') {
              return <div key={`spacer-${idx}`} />;
            }
            if (key === 'back') {
              return (
                <button
                  key="back"
                  type="button"
                  onClick={handleBackspace}
                  aria-label="مسح رقم"
                  className="min-h-[54px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 transition-colors"
                >
                  <Delete className="w-5 h-5" />
                </button>
              );
            }
            return (
              <button
                key={key}
                type="button"
                onClick={() => handleDigit(key)}
                className="min-h-[54px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 active:scale-95 text-lg font-mono font-bold text-slate-900 dark:text-slate-100 transition-all"
              >
                {key}
              </button>
            );
          })}
        </div>

        {biometricConfig.biometricEnabled && (
          <div className="space-y-1.5">
            <button
              type="button"
              disabled={bioBusy}
              onClick={() => handleBiometricUnlock(false)}
              className="w-full min-h-[44px] px-4 rounded-2xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors"
            >
              <Fingerprint className="w-4 h-4" />
              <span>{bioBusy ? 'جاري التحقق...' : 'فتح ببصمة الجهاز'}</span>
            </button>
            {bioError && (
              <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                {bioError}
              </p>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            setMode('recover_verify');
            setRecoverError(null);
          }}
          className="text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline pt-1"
        >
          نسيت الرقم السري؟ استرجاعه الآن
        </button>
      </div>
    </div>
  );
};
