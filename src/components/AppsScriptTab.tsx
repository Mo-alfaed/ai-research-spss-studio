import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileCode2,
  Globe,
  Link2,
  Lock,
  Rocket,
  Save,
  ShieldAlert,
  TerminalSquare,
  Workflow,
} from 'lucide-react';
import {
  GOOGLE_APPS_SCRIPT_CODE,
  OWNER_EMAIL,
  OutputLang,
  StudioSettings,
} from '../types/research';
import { isSafeHttpUrl } from '../utils/securityVault';

interface AppsScriptTabProps {
  settings: StudioSettings;
  uiLang?: OutputLang;
  outputLang: OutputLang;
  canAccessPrivateLinks: boolean;
  ownerVaultUnlocked?: boolean;
  ownerAppsScriptUrl?: string;
  ownerWebhookUrl?: string;
  onOpenAdminVault?: () => void;
  onSaveSettings: (next: StudioSettings) => void;
  onOpenFormBuilder: () => void;
  onNotify: (msg: string, type?: 'info' | 'success' | 'warning' | 'error') => void;
}

export const AppsScriptTab: React.FC<AppsScriptTabProps> = ({
  settings,
  uiLang,
  outputLang,
  canAccessPrivateLinks,
  ownerVaultUnlocked = false,
  ownerAppsScriptUrl = '',
  ownerWebhookUrl = '',
  onOpenAdminVault,
  onSaveSettings,
  onOpenFormBuilder,
  onNotify,
}) => {
  const isAR = (uiLang ?? outputLang) === 'AR';
  const [projectUrl, setProjectUrl] = useState(
    canAccessPrivateLinks ? ownerAppsScriptUrl || settings.appsScriptProjectUrl : ''
  );
  const [webhookUrl, setWebhookUrl] = useState(
    canAccessPrivateLinks ? ownerWebhookUrl || settings.webhookUrl : ''
  );

  useEffect(() => {
    if (canAccessPrivateLinks) {
      setProjectUrl(ownerAppsScriptUrl || settings.appsScriptProjectUrl || '');
      setWebhookUrl(ownerWebhookUrl || settings.webhookUrl || '');
    } else {
      setProjectUrl('');
      setWebhookUrl('');
    }
  }, [
    canAccessPrivateLinks,
    ownerAppsScriptUrl,
    ownerWebhookUrl,
    settings.appsScriptProjectUrl,
    settings.webhookUrl,
  ]);

  const effectiveProjectUrl = canAccessPrivateLinks ? projectUrl.trim() : '';
  const effectiveWebhookUrl = canAccessPrivateLinks ? webhookUrl.trim() : '';
  const hasSafeProjectUrl = isSafeHttpUrl(effectiveProjectUrl);
  const isWebhookReady = /^https:\/\/script\.google(usercontent)?\.com\//i.test(effectiveWebhookUrl);

  const projectIdMatch = effectiveProjectUrl.match(/\/projects\/([a-zA-Z0-9_-]+)/);
  const projectId = projectIdMatch
    ? projectIdMatch[1]
    : isAR
      ? 'خزنة المالك'
      : 'Owner Vault';

  const handleCopy = (value: string, label: string) => {
    if (!value) return;
    navigator.clipboard.writeText(value).then(() => {
      onNotify(
        isAR ? `تم نسخ ${label} إلى الحافظة.` : `${label} copied to clipboard.`,
        'success'
      );
    });
  };

  const handleSaveUrls = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canAccessPrivateLinks) {
      onNotify(
        isAR
          ? 'تعديل الروابط الخاصة محصور على حساب المالك فقط.'
          : 'Private integration links are restricted to the Owner account.',
        'error'
      );
      return;
    }
    if (projectUrl.trim() && !isSafeHttpUrl(projectUrl)) {
      onNotify(
        isAR ? 'أدخل رابط مشروع HTTPS صالح.' : 'Enter a valid HTTPS project URL.',
        'warning'
      );
      return;
    }
    if (webhookUrl.trim() && !isSafeHttpUrl(webhookUrl)) {
      onNotify(
        isAR ? 'أدخل رابط Webhook HTTPS صالح.' : 'Enter a valid HTTPS Webhook URL.',
        'warning'
      );
      return;
    }
    onSaveSettings({
      ...settings,
      appsScriptProjectUrl: projectUrl.trim(),
      webhookUrl: webhookUrl.trim(),
    });
    onNotify(
      isAR ? 'تم حفظ روابط Apps Script.' : 'Google Apps Script links saved.',
      'success'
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
                ? 'إدارة كود الاستقبال وربط منشئ نماذج Google مع حماية مشفرة للروابط الخاصة بالمالك.'
                : 'Manage receiver scripts and Google Forms Web App endpoints with encrypted Owner-only link isolation.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={onOpenFormBuilder} className={btnSecondary}>
            {isAR ? 'منشئ نماذج Google' : 'Google Form Builder'}
            <ArrowIcon className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
          </button>
          {canAccessPrivateLinks && hasSafeProjectUrl && (
            <a
              href={effectiveProjectUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg bg-[#1a7f37] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#156d2e] dark:bg-[#238636] dark:hover:bg-[#2ea043] whitespace-nowrap"
            >
              <ExternalLink className="h-4 w-4" />
              {isAR ? 'فتح محرر Apps Script' : 'Open Apps Script Editor'}
            </a>
          )}
        </div>
      </div>

      {/* Private Link Security Card */}
      {!canAccessPrivateLinks ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-5 dark:border-amber-500/30 dark:bg-amber-950/20">
          <div className="flex items-start gap-3">
            <Lock className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-400" />
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-amber-900 dark:text-amber-200">
                {isAR
                  ? 'روابط المالك الخاصة محمية ومخفية عن المستخدمين'
                  : 'Owner Personal Links Are Protected & Hidden'}
              </h2>
              <p className="text-xs leading-relaxed text-amber-800 dark:text-amber-300/90">
                {isAR
                  ? `الروابط المرتبطة بحساب المالك الشخصي (${OWNER_EMAIL}) مشفرة ولا يمكن عرضها أو نسخها أو تشغيلها من أي حساب آخر. يمكنك نسخ كود Code.gs أدناه لاستخدامه في حسابك الخاص.`
                  : `Personal Apps Script and Webhook URLs belonging to ${OWNER_EMAIL} are encrypted and strictly inaccessible to other users or admins. You may still copy the Code.gs template below for your own project.`}
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-teal-200 bg-gradient-to-br from-white via-white to-teal-50/70 p-5 shadow-xs dark:border-[#30363d] dark:from-[#161b22] dark:via-[#161b22] dark:to-[#0f1f1a] dark:shadow-none">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-center gap-2 text-xs text-teal-700 dark:text-emerald-400">
                <Globe className="h-3.5 w-3.5" />
                <span className="font-semibold">script.google.com</span>
                <span className="text-slate-400 dark:text-[#6e7681]">·</span>
                <span dir="ltr" className="font-mono text-slate-600 truncate dark:text-[#8b949e]">
                  {ownerVaultUnlocked
                    ? `ID: ${projectId}`
                    : isAR
                      ? 'الخزنة مقفلة'
                      : 'Vault Locked'}
                </span>
              </div>
              <div
                dir="ltr"
                className="font-mono text-xs sm:text-sm text-slate-800 break-all dark:text-[#e6edf3]"
              >
                {hasSafeProjectUrl
                  ? effectiveProjectUrl
                  : isAR
                    ? 'افتح خزنة المالك أو أدخل رابط مشروعك الخاص أدناه.'
                    : 'Unlock your Owner Vault or enter your private project URL below.'}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!ownerVaultUnlocked && onOpenAdminVault && (
                <button type="button" onClick={onOpenAdminVault} className={btnSecondary}>
                  <Lock className="h-3.5 w-3.5 text-amber-600" />
                  {isAR ? 'فتح خزنة المالك' : 'Unlock Owner Vault'}
                </button>
              )}
              {hasSafeProjectUrl && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(effectiveProjectUrl, isAR ? 'رابط المشروع' : 'Project URL')
                    }
                    className={btnSecondary}
                  >
                    <Copy className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                    {isAR ? 'نسخ الرابط' : 'Copy Link'}
                  </button>
                  <a
                    href={effectiveProjectUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1f6feb] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1a5fd0] dark:hover:bg-[#388bfd]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    {isAR ? 'تشغيل المشروع' : 'Launch Project'}
                  </a>
                </>
              )}
            </div>
          </div>

          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-200">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <p className="leading-relaxed">
              {isAR
                ? 'لأقصى حماية، احفظ روابطك الشخصية داخل «خزنة المالك المشفرة» في مدير البرنامج حتى لا تظهر إلا بعد إدخال كلمة مرور المالك.'
                : 'For maximum privacy, store personal links inside the Owner Encrypted Vault in Program Manager so they decrypt only after Owner verification.'}
            </p>
          </div>
        </div>
      )}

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
              ? 'افتح مشروع Apps Script من خزنة المالك الآمنة.'
              : 'Launch your authenticated Apps Script project from Owner Vault.'}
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
              ? 'الصق رابط النشر (/exec) داخل الخزنة المشفرة أو الإعدادات.'
              : 'Paste the generated /exec URL inside your Encrypted Vault.'}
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
                {isAR ? 'روابط المشروع وWebhook (للمالك فقط)' : 'Owner Project & Webhook Links'}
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
              {!canAccessPrivateLinks
                ? isAR
                  ? 'محمي'
                  : 'Restricted'
                : isWebhookReady
                  ? isAR
                    ? 'تم ربط Webhook'
                    : 'Webhook configured'
                  : isAR
                    ? 'بانتظار رابط Webhook'
                    : 'Webhook pending'}
            </span>
          </div>

          {!canAccessPrivateLinks ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
              {isAR
                ? 'تم تعطيل عرض وتعديل الروابط الخاصة لهذا الحساب لحماية حساب المالك.'
                : 'Viewing and editing personal links is disabled for non-owner accounts.'}
            </div>
          ) : (
            <>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-[#8b949e]">
                  {isAR ? 'رابط محرر مشروع Apps Script' : 'Apps Script Project Editor URL'}
                </label>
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
            </>
          )}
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
