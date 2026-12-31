import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { OutputLang } from '../types/research';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ uiLang: OutputLang }> = ({ uiLang }) => {
  const isAR = uiLang === 'AR';
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled || window.studioUpdater?.isDesktop) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-700 px-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 whitespace-nowrap cursor-pointer"
      >
        <Smartphone className="h-3.5 w-3.5" />
        <span className="hidden md:inline">
          {isAR ? 'تثبيت كتطبيق' : 'Install App'}
        </span>
      </button>
    );
  }

  if (isIOS || isAndroid) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300 whitespace-nowrap cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          <span>{isAR ? 'تثبيت على الجوال' : 'Install Mobile'}</span>
        </button>

        {showGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 dark:bg-black/75">
            <div
              dir={isAR ? 'rtl' : 'ltr'}
              className={`w-full max-w-sm rounded-xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-[#111827] ${
                isAR ? 'font-ar' : ''
              }`}
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {isIOS
                    ? isAR
                      ? 'تثبيت على iPhone / iPad'
                      : 'Install on iPhone / iPad'
                    : isAR
                      ? 'تثبيت كتطبيق أندرويد'
                      : 'Install as Android App'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="rounded-lg p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {isIOS
                  ? isAR
                    ? '1. اضغط على زر المشاركة (Share) في شريط Safari.\n2. اختر «إضافة إلى الشاشة الرئيسية» (Add to Home Screen).'
                    : '1. Tap the Share button in Safari.\n2. Choose "Add to Home Screen".'
                  : isAR
                    ? '1. افتح قائمة المتصفح (⋮) في Chrome.\n2. اختر «تثبيت التطبيق» أو «الإضافة إلى الشاشة الرئيسية» ليعمل كتطبيق مستقل.'
                    : '1. Open the browser menu (⋮) in Chrome.\n2. Tap "Install app" or "Add to Home screen" to run standalone.'}
              </p>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="mt-4 w-full rounded-lg bg-blue-700 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
              >
                {isAR ? 'إغلاق' : 'Close'}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC<{ uiLang: OutputLang }> = ({ uiLang }) => {
  const isOnline = useOnlineStatus();
  const isAR = uiLang === 'AR';

  if (isOnline) return null;

  return (
    <div
      className={`fixed bottom-16 z-40 flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 shadow-sm dark:border-amber-500/40 dark:bg-amber-950/90 dark:text-amber-300 lg:bottom-4 ${
        isAR ? 'right-4' : 'left-4'
      }`}
    >
      <WifiOff className="h-3.5 w-3.5" />
      <span>
        {isAR
          ? 'الوضع المحلي (بدون إنترنت) — جميع الأدوات الإحصائية تعمل'
          : 'Offline Mode — Local statistical engine active'}
      </span>
    </div>
  );
};
