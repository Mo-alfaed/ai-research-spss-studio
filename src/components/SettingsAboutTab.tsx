import React, { useEffect, useState } from 'react';
import {
  ExternalLink,
  Github,
  Globe,
  Lock,
  LogOut,
  Palette,
  RefreshCw,
  RotateCcw,
  Save,
  Settings,
  ShieldCheck,
  Smartphone,
  UserCheck,
  Workflow,
} from 'lucide-react';
import {
  APP_VERSION,
  BRAND_NAME_AR,
  BRAND_NAME_EN,
  DEFAULT_GITHUB_REPO,
  OutputLang,
  ResearcherAccount,
  StudioSettings,
  ThemeMode,
} from '../types/research';
import { isSafeHttpUrl } from '../utils/securityVault';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsAboutTabProps {
  settings: StudioSettings;
  currentVersion: string;
  activeAccount: ResearcherAccount | null;
  canAccessPrivateLinks: boolean;
  onSaveSettings: (next: StudioSettings) => void;
  onResetSettings: () => void;
  onSignOut: () => void;
  onOpenAppsScript: () => void;
  onOpenAdminVault?: () => void;
  onOpenUpdates: () => void;
  onNotify: (msg: string, type?: 'info' | 'success' | 'warning' | 'error') => void;
}

export const SettingsAboutTab: React.FC<SettingsAboutTabProps> = ({
  settings,
  currentVersion,
  activeAccount,
  canAccessPrivateLinks,
  onSaveSettings,
  onResetSettings,
  onSignOut,
  onOpenAppsScript,
  onOpenAdminVault,
  onOpenUpdates,
  onNotify,
}) => {
  const isAR = settings.uiLang === 'AR';
  const [draft, setDraft] = useState<StudioSettings>(settings);
  const [checkingUpdate, setCheckingUpdate] = useState(false);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings({
      ...draft,
      researcherName: draft.researcherName.trim() || 'Mohammed Al-Faed',
      webhookUrl: canAccessPrivateLinks ? draft.webhookUrl.trim() : settings.webhookUrl,
      appsScriptProjectUrl: canAccessPrivateLinks
        ? draft.appsScriptProjectUrl.trim()
        : settings.appsScriptProjectUrl,
      githubRepo: draft.githubRepo
        .trim()
        .replace(/^https?:\/\/github\.com\//i, '')
        .replace(/\/+$/, ''),
      updateUrl: draft.updateUrl.trim(),
    });
    onNotify(
      isAR ? 'تم حفظ الإعدادات محلياً.' : 'Preferences saved to local storage.',
      'success'
    );
  };

  const handleCheckUpdate = async () => {
    if (!draft.updateUrl.trim()) {
      onNotify(
        isAR ? 'أدخل رابط تحديث JSON أولاً.' : 'Enter a Remote Update JSON URL first.',
        'warning'
      );
      return;
    }
    setCheckingUpdate(true);
    try {
      const resp = await fetch('/api/check-update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ updateUrl: draft.updateUrl.trim() }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Update check failed.');
      onNotify(
        isAR
          ? `تم فحص ملف التحديث (${data.version || 'أحدث إصدار متاح'}).`
          : `Remote manifest checked (${data.version || 'latest available'}).`,
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update check failed.', 'error');
    } finally {
      setCheckingUpdate(false);
    }
  };

  const inputCls =
    'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder-slate-500';
  const labelCls = 'mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <Settings className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {isAR ? 'الإعدادات واللغة ونسخة الأندرويد' : 'Settings, Language & Android Build'}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {isAR
                ? 'اضبط لغة واجهة البرنامج بشكل مستقل عن لغة المخرجات الإحصائية، مع خيارات التحديث التلقائي ونسخة Android.'
                : 'Configure UI language independently from statistical output language, theme, GitHub auto-updates, and Android PWA/APK deployment.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-500/20 cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" />
          {isAR ? 'تسجيل الخروج / تبديل الحساب' : 'Sign Out / Switch Account'}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <form
          onSubmit={handleSave}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {isAR ? 'تفضيلات الباحث واللغة المنفصلة' : 'Profile & Dual-Language Preferences'}
              </h2>
            </div>
            {activeAccount && (
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                {activeAccount.email} ({activeAccount.role})
              </span>
            )}
          </div>

          <div>
            <label className={labelCls}>
              {isAR ? 'اسم الباحث النشط' : 'Active Researcher Name'}
            </label>
            <input
              type="text"
              value={draft.researcherName}
              onChange={(e) => setDraft({ ...draft, researcherName: e.target.value })}
              className={inputCls}
            />
          </div>

          {/* Separated UI Language vs Output Language */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400">
                <Globe className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                {isAR ? 'لغة واجهة البرنامج' : 'Interface (UI) Language'}
              </label>
              <select
                value={draft.uiLang}
                onChange={(e) => setDraft({ ...draft, uiLang: e.target.value as OutputLang })}
                className={inputCls}
              >
                <option value="EN">English (EN)</option>
                <option value="AR">العربية (Arabic)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400">
                <Globe className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                {isAR ? 'لغة المخرجات والتقارير' : 'Outputs & Reports Lang'}
              </label>
              <select
                value={draft.outputLang}
                onChange={(e) => setDraft({ ...draft, outputLang: e.target.value as OutputLang })}
                className={inputCls}
              >
                <option value="EN">English (EN)</option>
                <option value="AR">العربية (Arabic)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400">
                <Palette className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                {isAR ? 'مظهر التطبيق' : 'App Theme'}
              </label>
              <select
                value={draft.theme}
                onChange={(e) => setDraft({ ...draft, theme: e.target.value as ThemeMode })}
                className={inputCls}
              >
                <option value="light">{isAR ? 'فاتح (افتراضي)' : 'Light (Default)'}</option>
                <option value="dark">{isAR ? 'داكن' : 'Dark'}</option>
              </select>
            </div>
          </div>

          {/* Owner-Protected Private Integration Links */}
          {canAccessPrivateLinks ? (
            <div className="space-y-3 rounded-lg border border-emerald-200/80 bg-emerald-50/40 p-3.5 dark:border-emerald-500/25 dark:bg-emerald-950/15">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                  <Workflow className="h-3.5 w-3.5" />
                  <span>{isAR ? 'روابط التكامل الخاصة بالمالك' : 'Owner Private Integration URLs'}</span>
                </div>
                <div className="flex items-center gap-2">
                  {onOpenAdminVault && (
                    <button
                      type="button"
                      onClick={onOpenAdminVault}
                      className="text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400 cursor-pointer"
                    >
                      {isAR ? 'فتح الخزنة المشفرة' : 'Encrypted Vault'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onOpenAppsScript}
                    className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400 cursor-pointer"
                  >
                    {isAR ? 'مركز Apps Script' : 'Apps Script Hub'}
                  </button>
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    {isAR ? 'رابط مشروع Apps Script' : 'Apps Script Project URL'}
                  </label>
                  {isSafeHttpUrl(draft.appsScriptProjectUrl) && (
                    <a
                      href={draft.appsScriptProjectUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                    >
                      {isAR ? 'فتح' : 'Open'}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
                <input
                  type="url"
                  dir="ltr"
                  value={draft.appsScriptProjectUrl}
                  onChange={(e) => setDraft({ ...draft, appsScriptProjectUrl: e.target.value })}
                  placeholder="https://script.google.com/home/projects/.../edit"
                  className={`${inputCls} font-mono text-xs`}
                />
              </div>

              <div>
                <label className={labelCls}>
                  {isAR ? 'رابط Webhook (/exec)' : 'Apps Script Webhook (/exec)'}
                </label>
                <input
                  type="url"
                  dir="ltr"
                  value={draft.webhookUrl}
                  onChange={(e) => setDraft({ ...draft, webhookUrl: e.target.value })}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className={`${inputCls} font-mono text-xs`}
                />
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                {isAR
                  ? 'روابط Google Apps Script الخاصة بالحساب الشخصي محمية ومحصورة على المالك فقط ولا تظهر للمستخدمين الآخرين.'
                  : 'Personal Google Apps Script and Webhook links are locked to the Owner account only.'}
              </span>
            </div>
          )}

          {/* GitHub Auto-Update */}
          <div className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <Github className="h-3.5 w-3.5" />
                {isAR
                  ? 'مستودع التحديثات على GitHub (owner/repo)'
                  : 'GitHub Releases Repository (owner/repo)'}
              </label>
              <button
                type="button"
                onClick={onOpenUpdates}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" />
                {isAR ? 'فحص وتحديث' : 'Check & Update'}
              </button>
            </div>
            <input
              type="text"
              dir="ltr"
              value={draft.githubRepo}
              onChange={(e) => setDraft({ ...draft, githubRepo: e.target.value })}
              placeholder={DEFAULT_GITHUB_REPO}
              className={`${inputCls} font-mono text-xs`}
            />
            <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={draft.autoCheckUpdates}
                  onChange={(e) => setDraft({ ...draft, autoCheckUpdates: e.target.checked })}
                  className="h-4 w-4 rounded accent-blue-700"
                />
                <span>{isAR ? 'فحص تلقائي عند التشغيل' : 'Auto-check on launch'}</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={draft.autoDownloadUpdates}
                  onChange={(e) => setDraft({ ...draft, autoDownloadUpdates: e.target.checked })}
                  className="h-4 w-4 rounded accent-blue-700"
                />
                <span>{isAR ? 'تنزيل التحديثات تلقائياً' : 'Auto-download updates'}</span>
              </label>
            </div>
          </div>

          <div>
            <label className={labelCls}>
              {isAR ? 'رابط التحديث عبر JSON (اختياري)' : 'Optional Remote Update JSON URL'}
            </label>
            <div className="flex items-center gap-2">
              <input
                type="url"
                dir="ltr"
                value={draft.updateUrl}
                onChange={(e) => setDraft({ ...draft, updateUrl: e.target.value })}
                placeholder="https://example.com/studio-version.json"
                className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                disabled={checkingUpdate}
                onClick={handleCheckUpdate}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
                {isAR ? 'فحص JSON' : 'Check JSON'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2">
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
            >
              <Save className="h-4 w-4" />
              {isAR ? 'حفظ الإعدادات' : 'Save Settings'}
            </button>
            <button
              type="button"
              onClick={onResetSettings}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {isAR ? 'استعادة الافتراضي' : 'Reset Defaults'}
            </button>
          </div>
        </form>

        {/* About & Android / Desktop Packaging Column */}
        <div className="flex flex-col justify-between space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
              <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {isAR ? `حول ${BRAND_NAME_AR}` : `About ${BRAND_NAME_EN}`}
              </h2>
            </div>

            <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {isAR
                  ? `${BRAND_NAME_AR} (${BRAND_NAME_EN}) — الإصدار v${currentVersion || APP_VERSION}`
                  : `${BRAND_NAME_EN} — Academic Research & SPSS Studio v${currentVersion || APP_VERSION}`}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {isAR
                  ? 'بيئة بحثية وإحصائية محلية متكاملة تشمل لوحة القيادة التفاعلية، إدارة المستخدمين، خزنة المالك المشفرة، التدقيق التلقائي (Shapiro-Wilk و K-S)، الثبات (α و ω)، التحليل المحلي الكامل، أوامر SPSS، وحزمة التسليم النهائية.'
                  : 'Local-first statistical studio featuring an interactive dashboard, user & RBAC manager, AES-GCM owner vault, Shapiro-Wilk & K-S audit, Cronbach’s α & McDonald’s ω, offline inferential engine, SPSS syntax, and 7-file deliverables.'}
              </p>

              <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50/70 p-3.5 text-center dark:border-blue-500/30 dark:bg-blue-950/25">
                <p dir="rtl" className="font-ar text-sm font-bold text-blue-800 dark:text-blue-300">
                  تم تطوير الفكرة من قبل محمد الفائد بمساعدة الذكاء الاصطناعي
                </p>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  Developed by{' '}
                  <strong className="text-slate-900 dark:text-slate-100">Mohammed Al-Faed</strong> ·
                  For Personal Academic Use Only
                </p>
                <p dir="rtl" className="font-ar mt-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  البرنامج للاستخدام الشخصي فقط
                </p>
              </div>
            </div>
          </div>

          {/* Android App (PWA + Capacitor APK) Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {isAR ? 'نسخة الأندرويد وسطح المكتب (PWA / APK)' : 'Android & Desktop Deployment'}
                </h2>
              </div>
              <PWAInstallButton uiLang={settings.uiLang} />
            </div>

            <div className="mt-3 space-y-2.5 text-xs text-slate-600 dark:text-slate-400">
              <p className="leading-relaxed">
                {isAR
                  ? '1. التثبيت الفوري على Android: افتح الرابط من Chrome على هاتفك واضغط «تثبيت التطبيق» ليعمل كتطبيق مستقل وبدون إنترنت (PWA).'
                  : '1. Instant Android App (PWA): Open in Chrome on Android and tap Install to run offline as a standalone mobile app.'}
              </p>
              <p className="leading-relaxed">
                {isAR
                  ? '2. بناء ملف Android APK عبر Capacitor & Android Studio:'
                  : '2. Build native Android APK via Capacitor & Android Studio:'}
              </p>
              <pre
                dir="ltr"
                className="overflow-x-auto rounded-lg border border-slate-200 bg-slate-900 p-3 font-mono text-[11px] leading-relaxed text-slate-100 dark:border-slate-800"
              >{`npm install @capacitor/core @capacitor/cli @capacitor/android
npm run android:init
npm run android:sync
npx cap open android`}</pre>
              <div className="pt-1 text-[11px]">
                <strong className="text-slate-800 dark:text-slate-200">
                  {isAR ? 'نسخة Windows (.exe):' : 'Windows Desktop (.exe):'}
                </strong>{' '}
                <span dir="ltr" className="font-mono text-blue-700 dark:text-blue-400">
                  npm run dist:win
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
