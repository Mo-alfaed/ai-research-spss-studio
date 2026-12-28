import React, { useEffect, useState } from 'react';
import {
  ExternalLink,
  Github,
  Globe,
  Palette,
  RefreshCw,
  RotateCcw,
  Save,
  Settings,
  ShieldCheck,
  UserCheck,
  Workflow,
} from 'lucide-react';
import {
  APP_VERSION,
  DEFAULT_APPS_SCRIPT_PROJECT_URL,
  DEFAULT_GITHUB_REPO,
  OutputLang,
  StudioSettings,
  ThemeMode,
} from '../types/research';

interface SettingsAboutTabProps {
  settings: StudioSettings;
  currentVersion: string;
  onSaveSettings: (next: StudioSettings) => void;
  onResetSettings: () => void;
  onOpenAppsScript: () => void;
  onOpenUpdates: () => void;
  onNotify: (msg: string, type?: 'info' | 'success' | 'warning' | 'error') => void;
}

export const SettingsAboutTab: React.FC<SettingsAboutTabProps> = ({
  settings,
  currentVersion,
  onSaveSettings,
  onResetSettings,
  onOpenAppsScript,
  onOpenUpdates,
  onNotify,
}) => {
  const isAR = settings.outputLang === 'AR';
  const [draft, setDraft] = useState<StudioSettings>(settings);
  const [checkingUpdate, setCheckingUpdate] = useState(false);

  // Sync draft when toggled from top header bar
  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings({
      ...draft,
      researcherName: draft.researcherName.trim() || 'Mohammed Al-Faed',
      webhookUrl: draft.webhookUrl.trim(),
      appsScriptProjectUrl: draft.appsScriptProjectUrl.trim() || DEFAULT_APPS_SCRIPT_PROJECT_URL,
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
    'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-[#1f6feb] focus:outline-none dark:border-[#30363d] dark:bg-[#0d1117] dark:text-[#f0f6fc] dark:placeholder-[#6e7681]';
  const labelCls = 'mb-1 block text-xs font-semibold text-slate-600 dark:text-[#8b949e]';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-500/30 dark:bg-slate-500/15 dark:text-slate-300">
            <Settings className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-[#f0f6fc]">
              {isAR ? 'الإعدادات وحول البرنامج' : 'Settings & About'}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-[#8b949e]">
              {isAR
                ? 'اضبط بيانات الباحث، لغة الواجهة والمخرجات، مظهر الخلفية، وروابط Google Apps Script.'
                : 'Configure researcher profile, bilingual UI & output language, theme mode, Google Apps Script links, and desktop update endpoints.'}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <form
          onSubmit={handleSave}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4 dark:border-[#30363d] dark:bg-[#161b22] dark:shadow-none"
        >
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3 dark:border-[#21262d]">
            <UserCheck className="h-4 w-4 text-sky-600 dark:text-sky-400" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-[#f0f6fc]">
              {isAR ? 'تفضيلات الاستوديو' : 'Studio Preferences'}
            </h2>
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

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-[#8b949e]">
                <Globe className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                {isAR ? 'لغة الواجهة والمخرجات' : 'Interface & Output Language'}
              </label>
              <select
                value={draft.outputLang}
                onChange={(e) => setDraft({ ...draft, outputLang: e.target.value as OutputLang })}
                className={inputCls}
              >
                <option value="EN">English (EN)</option>
                <option value="AR">العربية (Arabic - AR)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-[#8b949e]">
                <Palette className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                {isAR ? 'مظهر التطبيق (الخلفية)' : 'App Theme (Background)'}
              </label>
              <select
                value={draft.theme}
                onChange={(e) => setDraft({ ...draft, theme: e.target.value as ThemeMode })}
                className={inputCls}
              >
                <option value="light">{isAR ? 'فاتح عادي (افتراضي)' : 'Light / Normal (Default)'}</option>
                <option value="dark">{isAR ? 'داكن' : 'Dark'}</option>
              </select>
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-[#8b949e]">
                <Workflow className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                {isAR ? 'رابط مشروع Google Apps Script' : 'Google Apps Script Project URL'}
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenAppsScript}
                  className="text-xs font-medium text-emerald-700 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300 cursor-pointer"
                >
                  {isAR ? 'فتح المركز' : 'Open Hub'}
                </button>
                <a
                  href={draft.appsScriptProjectUrl || DEFAULT_APPS_SCRIPT_PROJECT_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-sky-600 hover:text-sky-700 dark:text-sky-400 dark:hover:text-sky-300"
                >
                  {isAR ? 'تحرير' : 'Edit'}
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
            <input
              type="url"
              dir="ltr"
              value={draft.appsScriptProjectUrl}
              onChange={(e) => setDraft({ ...draft, appsScriptProjectUrl: e.target.value })}
              placeholder={DEFAULT_APPS_SCRIPT_PROJECT_URL}
              className={`${inputCls} font-mono text-xs`}
            />
          </div>

          <div>
            <label className={labelCls}>
              {isAR ? 'رابط Google Apps Script Webhook (/exec)' : 'Google Apps Script Web App Webhook URL'}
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

          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-[#8b949e]">
                <Github className="h-3.5 w-3.5 text-slate-700 dark:text-slate-300" />
                {isAR
                  ? 'مستودع التحديثات على GitHub (owner/repo)'
                  : 'GitHub Releases Repository (owner/repo)'}
              </label>
              <button
                type="button"
                onClick={onOpenUpdates}
                className="inline-flex items-center gap-1 text-xs font-medium text-sky-600 hover:text-sky-700 dark:text-sky-400 dark:hover:text-sky-300 cursor-pointer"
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
                className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 placeholder-slate-400 focus:border-[#1f6feb] focus:outline-none dark:border-[#30363d] dark:bg-[#0d1117] dark:text-[#f0f6fc] dark:placeholder-[#6e7681]"
              />
              <button
                type="button"
                disabled={checkingUpdate}
                onClick={handleCheckUpdate}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap dark:border-[#30363d] dark:bg-[#1c2128] dark:text-[#f0f6fc] dark:hover:bg-[#21262d] cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
                {isAR ? 'فحص JSON' : 'Check JSON'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2">
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-[#1a7f37] px-4 py-2 text-sm font-semibold text-white hover:bg-[#156d2e] dark:bg-[#238636] dark:hover:bg-[#2ea043] cursor-pointer"
            >
              <Save className="h-4 w-4" />
              {isAR ? 'حفظ الإعدادات' : 'Save Settings'}
            </button>
            <button
              type="button"
              onClick={() => {
                onResetSettings();
                setDraft({
                  researcherName: 'Mohammed Al-Faed',
                  outputLang: 'EN',
                  theme: 'light',
                  webhookUrl: '',
                  appsScriptProjectUrl: DEFAULT_APPS_SCRIPT_PROJECT_URL,
                  githubRepo: DEFAULT_GITHUB_REPO,
                  updateUrl: '',
                });
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-[#f85149]/40 dark:bg-[#f85149]/10 dark:text-[#ff7b72] dark:hover:bg-[#f85149]/20 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {isAR ? 'استعادة الافتراضي' : 'Reset Defaults'}
            </button>
          </div>
        </form>

        {/* About Card */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-[#30363d] dark:bg-[#161b22] dark:shadow-none">
          <div>
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3 dark:border-[#21262d]">
              <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-[#f0f6fc]">
                {isAR ? 'حول استوديو البحث وSPSS' : 'About AI Research & SPSS Studio'}
              </h2>
            </div>

            <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-5 dark:border-[#30363d] dark:bg-[#0d1117]">
              <h3 className="text-base font-bold text-slate-900 dark:text-[#f0f6fc]">
                {isAR ? 'استوديو البحث العلمي وSPSS' : 'AI Research & SPSS Studio'}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-[#8b949e]">
                {isAR
                  ? 'بيئة بحثية وإحصائية متكاملة تدعم تصميم الدراسة، حساب حجم العينة، محاكاة البيانات، أتمتة الاستبيانات، التدقيق الإحصائي، توليد أوامر SPSS، وصياغة تقارير النتائج وفق APA 7.'
                  : 'An end-to-end academic research and statistical analysis suite supporting study design, sample size calculation, data simulation, survey automation, statistical auditing, SPSS syntax generation, and APA 7th edition results reporting.'}
              </p>

              <div className="mt-5 rounded-lg border border-blue-200 bg-gradient-to-br from-blue-50 to-sky-50 p-4 text-center dark:border-[#1f6feb]/40 dark:from-[#1f6feb]/15 dark:to-cyan-500/10">
                <p dir="rtl" className="font-ar text-base font-bold text-blue-700 dark:text-[#79c0ff]">
                  تم تطوير الفكرة من قبل محمد الفائد بمساعدة الذكاء الاصطناعي
                </p>
                <p className="mt-1 text-xs text-slate-600 dark:text-[#8b949e]">
                  Created by{' '}
                  <strong className="text-slate-900 dark:text-[#f0f6fc]">Mohammed Al-Faed</strong> ·
                  For Personal Academic Use Only
                </p>
                <p dir="rtl" className="font-ar mt-1 text-xs font-semibold text-slate-600 dark:text-[#8b949e]">
                  البرنامج للاستخدام الشخصي فقط
                </p>
              </div>
            </div>
          </div>

          <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-600 dark:border-[#21262d] dark:text-[#8b949e]">
            <div>
              <strong className="text-slate-900 dark:text-[#f0f6fc]">
                {isAR ? 'الصيغ المدعومة:' : 'Supported Formats:'}
              </strong>{' '}
              Excel (.xlsx), CSV (.csv), SPSS System Files (.sav), SPSS Syntax (.sps), and Microsoft
              Word (.docx).
            </div>
            <div>
              <strong className="text-slate-900 dark:text-[#f0f6fc]">
                {isAR ? 'الإصدار الحالي:' : 'Current Version:'}
              </strong>{' '}
              <span dir="ltr" className="font-mono text-sky-700 dark:text-sky-400">
                v{currentVersion || APP_VERSION}
              </span>
            </div>
            <div>
              <strong className="text-slate-900 dark:text-[#f0f6fc]">
                {isAR ? 'حزمة سطح المكتب:' : 'Desktop Packaging:'}
              </strong>{' '}
              {isAR ? 'مجهّز لبناء نسخة Windows Electron عبر' : 'Configured for Windows Electron builds via'}{' '}
              <span dir="ltr" className="font-mono text-sky-700 dark:text-sky-400">
                npm run dist:win
              </span>
              .
            </div>
            <div>
              <strong className="text-slate-900 dark:text-[#f0f6fc]">
                {isAR ? 'الخصوصية المحلية:' : 'Local Privacy:'}
              </strong>{' '}
              {isAR
                ? 'تُحفظ البيانات وتفضيلات الباحث وروابط Webhook محلياً داخل جهازك؛ بينما تعمل طلبات الذكاء الاصطناعي عبر الخادم المحلي.'
                : 'Datasets, researcher preferences, and webhook URLs remain in your browser storage; AI requests run through server-side endpoints.'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
