import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileCode2,
  Globe,
  Link2,
  Rocket,
  Save,
  ShieldAlert,
  TerminalSquare,
  Workflow,
} from 'lucide-react';
import {
  DEFAULT_APPS_SCRIPT_PROJECT_URL,
  GOOGLE_APPS_SCRIPT_CODE,
  OutputLang,
  StudioSettings,
} from '../types/research';

interface AppsScriptTabProps {
  settings: StudioSettings;
  outputLang: OutputLang;
  onSaveSettings: (next: StudioSettings) => void;
  onOpenFormBuilder: () => void;
  onNotify: (msg: string, type?: 'info' | 'success' | 'warning' | 'error') => void;
}

export const AppsScriptTab: React.FC<AppsScriptTabProps> = ({
  settings,
  outputLang,
  onSaveSettings,
  onOpenFormBuilder,
  onNotify,
}) => {
  const isAR = outputLang === 'AR';
  const [projectUrl, setProjectUrl] = useState(
    settings.appsScriptProjectUrl || DEFAULT_APPS_SCRIPT_PROJECT_URL
  );
  const [webhookUrl, setWebhookUrl] = useState(settings.webhookUrl || '');

  const isWebhookReady = /^https:\/\/script\.google(usercontent)?\.com\//i.test(
    settings.webhookUrl.trim()
  );

  const projectIdMatch = projectUrl.match(/\/projects\/([a-zA-Z0-9_-]+)/);
  const projectId = projectIdMatch ? projectIdMatch[1] : isAR ? 'مشروع مخصص' : 'Custom Project';

  const handleCopy = (value: string, label: string) => {
    navigator.clipboard.writeText(value).then(() => {
      onNotify(
        isAR ? `تم نسخ ${label} إلى الحافظة.` : `${label} copied to clipboard.`,
        'success'
      );
    });
  };

  const handleSaveUrls = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings({
      ...settings,
      appsScriptProjectUrl: projectUrl.trim() || DEFAULT_APPS_SCRIPT_PROJECT_URL,
      webhookUrl: webhookUrl.trim(),
    });
    onNotify(
      isAR ? 'تم حفظ روابط Google Apps Script.' : 'Google Apps Script links saved.',
      'success'
    );
  };

  const handleResetProjectUrl = () => {
    setProjectUrl(DEFAULT_APPS_SCRIPT_PROJECT_URL);
    onSaveSettings({
      ...settings,
      appsScriptProjectUrl: DEFAULT_APPS_SCRIPT_PROJECT_URL,
    });
    onNotify(
      isAR ? 'تمت استعادة رابط مشروع Apps Script الافتراضي.' : 'Restored default Apps Script project URL.',
      'info'
    );
  };

  const ArrowIcon = isAR ? ArrowLeft : ArrowRight;
  const inputCls =
    'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 placeholder-slate-400 focus:border-[#1f6feb] focus:outline-none dark:border-[#30363d] dark:bg-[#0d1117] dark:text-[#f0f6fc] dark:placeholder-[#6e7681]';
  const btnSecondary =
    'inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-[#30363d] dark:bg-[#1c2128] dark:text-[#f0f6fc] dark:hover:bg-[#21262d] whitespace-nowrap cursor-pointer';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-teal-200 bg-teal-50 text-teal-600 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-400">
            <Workflow className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-[#f0f6fc]">
              {isAR ? 'مركز الوصول إلى Google Apps Script' : 'Google Apps Script — Project Access Hub'}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-[#8b949e]">
              {isAR
                ? 'صفحة وصول سريعة ومباشرة إلى مشروع Google Apps Script لربط منشئ نماذج Google ونشر رابط الـ Web App.'
                : 'Direct access page for your Google Apps Script project to deploy and link the Google Forms Web App webhook.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={onOpenFormBuilder} className={btnSecondary}>
            {isAR ? 'منشئ نماذج Google' : 'Google Form Builder'}
            <ArrowIcon className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
          </button>
          <a
            href={projectUrl || DEFAULT_APPS_SCRIPT_PROJECT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-lg bg-[#1a7f37] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#156d2e] dark:bg-[#238636] dark:hover:bg-[#2ea043] whitespace-nowrap"
          >
            <ExternalLink className="h-4 w-4" />
            {isAR ? 'فتح محرر Apps Script' : 'Open Apps Script Editor'}
          </a>
        </div>
      </div>

      {/* Primary Launch Card */}
      <div className="rounded-xl border border-teal-200 bg-gradient-to-br from-white via-white to-teal-50/70 p-5 shadow-xs dark:border-[#30363d] dark:from-[#161b22] dark:via-[#161b22] dark:to-[#0f1f1a] dark:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center gap-2 text-xs text-teal-700 dark:text-emerald-400">
              <Globe className="h-3.5 w-3.5" />
              <span className="font-semibold">script.google.com</span>
              <span className="text-slate-400 dark:text-[#6e7681]">·</span>
              <span dir="ltr" className="font-mono text-slate-600 truncate dark:text-[#8b949e]">
                ID: {projectId}
              </span>
            </div>
            <div
              dir="ltr"
              className="font-mono text-xs sm:text-sm text-slate-800 break-all dark:text-[#e6edf3]"
            >
              {projectUrl || DEFAULT_APPS_SCRIPT_PROJECT_URL}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                handleCopy(
                  projectUrl || DEFAULT_APPS_SCRIPT_PROJECT_URL,
                  isAR ? 'رابط المشروع' : 'Project URL'
                )
              }
              className={btnSecondary}
            >
              <Copy className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
              {isAR ? 'نسخ الرابط' : 'Copy Link'}
            </button>
            <a
              href={projectUrl || DEFAULT_APPS_SCRIPT_PROJECT_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1f6feb] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1a5fd0] dark:hover:bg-[#388bfd]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {isAR ? 'تشغيل المشروع' : 'Launch Project'}
            </a>
          </div>
        </div>

        <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-200">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <p className="leading-relaxed">
            {isAR
              ? 'تمنع سياسات أمان Google عرض محرر Apps Script داخل إطار مدمج (iframe)، لذلك يفتح الزر أعلاه مشروعك مباشرة في تبويب آمن أو في متصفح النظام الافتراضي (داخل نسخة Windows .exe).'
              : 'Google security policies block embedding script.google.com inside an iframe. Use the launch button above to open your authenticated project directly in a new tab (or in your default Windows browser when running the .exe).'}
          </p>
        </div>
      </div>

      {/* Deployment Steps Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-[#30363d] dark:bg-[#161b22] dark:shadow-none">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400">
              <ExternalLink className="h-4 w-4" />
            </span>
            <span className="text-sm font-semibold text-slate-900 dark:text-[#f0f6fc]">
              {isAR ? '01. فتح المحرر' : '01. Open Editor'}
            </span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-[#8b949e]">
            {isAR
              ? 'افتح مشروع Apps Script مباشرةً من الزر أعلاه.'
              : 'Open your linked Apps Script editor using the launch button.'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-[#30363d] dark:bg-[#161b22] dark:shadow-none">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400">
              <FileCode2 className="h-4 w-4" />
            </span>
            <span className="text-sm font-semibold text-slate-900 dark:text-[#f0f6fc]">
              {isAR ? '02. لصق الكود' : '02. Paste Code'}
            </span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-[#8b949e]">
            {isAR
              ? 'انسخ دالة doPost(e) أدناه وضعها داخل Code.gs ثم احفظ.'
              : 'Copy the doPost(e) receiver code below into Code.gs and save.'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-[#30363d] dark:bg-[#161b22] dark:shadow-none">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
              <Rocket className="h-4 w-4" />
            </span>
            <span className="text-sm font-semibold text-slate-900 dark:text-[#f0f6fc]">
              {isAR ? '03. نشر Web App' : '03. Deploy Web App'}
            </span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-[#8b949e]">
            {isAR
              ? 'اختر Deploy ثم Web app مع صلاحية الوصول Anyone.'
              : 'Click Deploy → New deployment → Web app (Access: Anyone).'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-[#30363d] dark:bg-[#161b22] dark:shadow-none">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
              <Link2 className="h-4 w-4" />
            </span>
            <span className="text-sm font-semibold text-slate-900 dark:text-[#f0f6fc]">
              {isAR ? '04. حفظ Webhook' : '04. Save Webhook'}
            </span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-[#8b949e]">
            {isAR
              ? 'الصق رابط النشر (/exec) في النموذج بالأسفل واضغط حفظ.'
              : 'Paste the generated /exec URL below and save it to your studio.'}
          </p>
        </div>
      </div>

      {/* Connection Settings + Receiver Code */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <form
          onSubmit={handleSaveUrls}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4 dark:border-[#30363d] dark:bg-[#161b22] dark:shadow-none"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-[#21262d]">
            <div className="flex items-center gap-2">
              <Link2 className="h-4 w-4 text-sky-600 dark:text-sky-400" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-[#f0f6fc]">
                {isAR ? 'روابط المشروع وWebhook' : 'Project & Webhook Links'}
              </h2>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                isWebhookReady
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {isWebhookReady
                ? isAR
                  ? 'تم ربط Webhook'
                  : 'Webhook configured'
                : isAR
                  ? 'بانتظار رابط Webhook'
                  : 'Webhook pending'}
            </span>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-600 dark:text-[#8b949e]">
                {isAR ? 'رابط محرر مشروع Apps Script' : 'Apps Script Project Editor URL'}
              </label>
              <button
                type="button"
                onClick={handleResetProjectUrl}
                className="text-xs font-medium text-sky-600 hover:text-sky-700 dark:text-sky-400 dark:hover:text-sky-300 cursor-pointer"
              >
                {isAR ? 'استعادة الافتراضي' : 'Restore default'}
              </button>
            </div>
            <input
              type="url"
              dir="ltr"
              value={projectUrl}
              onChange={(e) => setProjectUrl(e.target.value)}
              placeholder="https://script.google.com/home/projects/.../edit"
              className={inputCls}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-[#8b949e]">
              {isAR
                ? 'رابط Webhook المنشور (ينتهي بـ /exec)'
                : 'Deployed Web App Webhook URL (ends with /exec)'}
            </label>
            <input
              type="url"
              dir="ltr"
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder="https://script.google.com/macros/s/.../exec"
              className={inputCls}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-[#1a7f37] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#156d2e] dark:bg-[#238636] dark:hover:bg-[#2ea043] cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              {isAR ? 'حفظ الروابط' : 'Save Links'}
            </button>
            <button type="button" onClick={onOpenFormBuilder} className={btnSecondary}>
              {isAR ? 'الانتقال لمنشئ نماذج Google' : 'Go to Google Form Builder'}
              <ArrowIcon className="h-3.5 w-3.5" />
            </button>
          </div>
        </form>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-[#30363d] dark:bg-[#161b22] dark:shadow-none">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-[#21262d]">
            <div className="flex items-center gap-2">
              <TerminalSquare className="h-4 w-4 text-violet-600 dark:text-violet-400" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-[#f0f6fc]">
                {isAR ? 'كود الاستقبال (doPost لملف Code.gs)' : 'Receiver Script (doPost for Code.gs)'}
              </h2>
            </div>
            <button
              type="button"
              onClick={() =>
                handleCopy(GOOGLE_APPS_SCRIPT_CODE, isAR ? 'كود Apps Script' : 'Apps Script code')
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1f6feb] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#1a5fd0] dark:hover:bg-[#388bfd] cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5" />
              {isAR ? 'نسخ الكود' : 'Copy Code'}
            </button>
          </div>

          <textarea
            readOnly
            dir="ltr"
            rows={13}
            value={GOOGLE_APPS_SCRIPT_CODE}
            spellCheck={false}
            className="mt-3 w-full rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-800 focus:outline-none dark:border-[#30363d] dark:bg-[#090d13] dark:text-[#e6edf3]"
          />
        </div>
      </div>
    </div>
  );
};
