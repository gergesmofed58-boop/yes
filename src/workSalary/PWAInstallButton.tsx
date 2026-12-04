import React, { useState } from 'react';
import { CheckCircle2, Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from './usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'compact' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  const handleTrigger = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  if (variant === 'compact') {
    if (isInstalled) return null;

    return (
      <>
        <button
          type="button"
          onClick={handleTrigger}
          title="تثبيت حضوري على الموبايل (أوفلاين)"
          className="min-h-[36px] px-3 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100/80 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors"
        >
          <Smartphone className="w-3.5 h-3.5 shrink-0" />
          <span>تثبيت التطبيق</span>
        </button>

        {showGuide && (
          <InstallGuideModal isIOS={isIOS} onClose={() => setShowGuide(false)} />
        )}
      </>
    );
  }

  // Card variant for SettingsView
  return (
    <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <Smartphone className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
              تثبيت حضوري على شاشة الموبايل (أوفلاين 100%)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              نزّل التطبيق كأيقونة على تليفونك عشان يفتح في ثانية بدون متصفح وبدون إنترنت خالص
            </p>
          </div>
        </div>

        {isInstalled ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="w-4 h-4" />
            <span>مثبّت على جهازك ويعمل أوفلاين</span>
          </span>
        ) : (
          <button
            type="button"
            onClick={handleTrigger}
            className="min-h-[42px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>{isInstallable ? 'تثبيت حضوري الآن' : 'طريقة التثبيت على الموبايل'}</span>
          </button>
        )}
      </div>

      {showGuide && (
        <InstallGuideModal isIOS={isIOS} onClose={() => setShowGuide(false)} />
      )}
    </section>
  );
};

const InstallGuideModal: React.FC<{ isIOS: boolean; onClose: () => void }> = ({
  isIOS,
  onClose,
}) => (
  <div
    className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
    onClick={onClose}
  >
    <div
      role="dialog"
      aria-modal="true"
      aria-label="طريقة تثبيت حضوري على الموبايل"
      onClick={(e) => e.stopPropagation()}
      className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-xl"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Smartphone className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
          <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
            {isIOS ? 'تثبيت حضوري على آيفون / آيباد' : 'تثبيت حضوري على شاشة الموبايل'}
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق"
          className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {isIOS ? (
        <ol className="space-y-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          <li className="flex items-start gap-2">
            <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
              1
            </span>
            <span>
              اضغط على زر <strong>المشاركة (Share)</strong>{' '}
              <Share className="w-3.5 h-3.5 inline text-emerald-700 dark:text-emerald-400" /> في
              أسفل متصفح Safari.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
              2
            </span>
            <span>
              انزل شوية واختار <strong>إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong>.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
              3
            </span>
            <span>
              اضغط <strong>إضافة (Add)</strong> — وهتلاقي أيقونة <strong>حضوري</strong> شغالة
              أوفلاين على موبايلك!
            </span>
          </li>
        </ol>
      ) : (
        <ol className="space-y-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          <li className="flex items-start gap-2">
            <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
              1
            </span>
            <span>
              افتح قائمة المتصفح (الثلاث نقط <strong>⋮</strong> فوق في Chrome أو Edge).
            </span>
          </li>
          <li className="flex items-start gap-2">
            <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
              2
            </span>
            <span>
              اختار <strong>تثبيت التطبيق (Install App)</strong> أو{' '}
              <strong>الإضافة إلى الشاشة الرئيسية</strong>.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
              3
            </span>
            <span>
              هيظهر <strong>حضوري</strong> على شاشتك الرئيسية ويفتح فوراً بدون إنترنت!
            </span>
          </li>
        </ol>
      )}

      <button
        type="button"
        onClick={onClose}
        className="w-full min-h-[42px] rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold transition-colors"
      >
        فهمت
      </button>
    </div>
  </div>
);

export const OfflineIndicator: React.FC = () => {
  const { isOnline } = usePWAInstall();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="print:hidden fixed bottom-20 md:bottom-4 start-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>وضع أوفلاين — حضوري شغال وبياناتك محفوظة على جهازك</span>
    </div>
  );
};
