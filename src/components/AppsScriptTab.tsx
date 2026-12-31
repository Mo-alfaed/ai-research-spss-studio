import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FileCode2,
  Globe,
  Link2,
  Lock,
  Rocket,
  Save,
  ShieldAlert,
  TerminalSquare,
  Unlock,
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
  onUnlockOwnerVault?: (passcode: string) => Promise<boolean>;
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
  onUnlockOwnerVault,
  onOpenAdminVault,
  onSaveSettings,
  onOpenFormBuilder,
  onNotify,
}) => {
  const isAR = (uiLang ?? outputLang) === 'AR';
  const [projectUrl, setProjectUrl] = useState(
    canAccessPrivateLinks && ownerVaultUnlocked ? ownerAppsScriptUrl : ''
  );
  const [webhookUrl, setWebhookUrl] = useState(
    canAccessPrivateLinks && ownerVaultUnlocked ? ownerWebhookUrl : ''
  );
  const [vaultPasscode, setVaultPasscode] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [unlocking, setUnlocking] = useState(false);

  useEffect(() => {
    if (canAccessPrivateLinks && ownerVaultUnlocked) {
      setProjectUrl(ownerAppsScriptUrl || '');
      setWebhookUrl(ownerWebhookUrl || '');
    } else {
      setProjectUrl('');
      setWebhookUrl('');
    }
  }, [canAccessPrivateLinks, ownerVaultUnlocked, ownerAppsScriptUrl, ownerWebhookUrl]);

  const effectiveProjectUrl =
    canAccessPrivateLinks && ownerVaultUnlocked ? projectUrl.trim() : '';
  const effectiveWebhookUrl =
    canAccessPrivateLinks && ownerVaultUnlocked ? webhookUrl.trim() : '';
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

  const handleInlineUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUnlockOwnerVault || !vaultPasscode) return;
    setUnlocking(true);
    try {
      const ok = await onUnlockOwnerVault(vaultPasscode);
      if (ok) {
        setVaultPasscode('');
        onNotify(
          isAR ? 'تم فتح خزنة المالك المشفرة بنجاح.' : 'Owner encrypted vault unlocked.',
          'success'
        );
      } else {
        onNotify(
          isAR ? 'كلمة مرور المالك غير صحيحة.' : 'Incorrect Owner passcode.',
          'error'
        );
      }
    } finally {
      setUnlocking(false);
    }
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
    if (!ownerVaultUnlocked) {
      onNotify(
        isAR
          ? 'افتح خزنة المالك المشفرة أولاً قبل حفظ أو تعديل الروابط.'
          : 'Unlock the Owner Encrypted Vault before saving private links.',
        'warning'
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
      isAR ? 'تم تشفير وحفظ روابط Apps Script.' : 'Google Apps Script links encrypted and saved.',
      'success'
    );
  };

  const ArrowIcon = isAR ? ArrowLeft : ArrowRight;
  const inputCls =
    'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder-slate-500';
  const btnSecondary =
    'inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-400">
            <Workflow className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {isAR ? 'مركز الوصول إلى Google Apps Script' : 'Google Apps Script — Project Access Hub'}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {isAR
                ? 'إدارة كود الاستقبال وربط منشئ نماذج Google مع حماية مشفرة للروابط الخاصة بالمالك.'
                : 'Manage receiver scripts and Google Forms Web App endpoints with encrypted Owner-only link isolation.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={onOpenFormBuilder} className={btnSecondary}>
            {isAR ? 'منشئ نماذج Google' : 'Google Form Builder'}
            <ArrowIcon className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
          </button>
          {canAccessPrivateLinks && ownerVaultUnlocked && hasSafeProjectUrl && (
            <a
              href={effectiveProjectUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 whitespace-nowrap"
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
      ) : !ownerVaultUnlocked ? (
        <div className="rounded-xl border border-blue-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400">
                <Lock className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {isAR ? 'خزنة المالك مقفلة — فك التشفير للوصول للروابط' : 'Owner Vault Locked — Decrypt to Access Private Links'}
                </h2>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  {isAR
                    ? 'تُحفظ الروابط الخاصة في الذاكرة المؤقتة فقط وتُقفل تلقائياً عند إعادة تحميل الصفحة للأمان.'
                    : 'Private links remain in active memory only and auto-lock on browser refresh for zero plaintext exposure.'}
                </p>
              </div>
            </div>

            {onUnlockOwnerVault && (
              <form onSubmit={handleInlineUnlock} className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    value={vaultPasscode}
                    onChange={(e) => setVaultPasscode(e.target.value)}
                    placeholder={isAR ? 'كلمة مرور المالك' : 'Owner Passcode'}
                    className="w-48 rounded-lg border border-slate-200 bg-white px-3 py-2 pe-9 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((s) => !s)}
                    className="absolute end-2.5 top-2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <button
                  type="submit"
                  disabled={unlocking || !vaultPasscode}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
                >
                  <Unlock className="h-3.5 w-3.5" />
                  {isAR ? 'فتح الخزنة' : 'Unlock Vault'}
                </button>
                {onOpenAdminVault && (
                  <button type="button" onClick={onOpenAdminVault} className={btnSecondary}>
                    {isAR ? 'إدارة الخزنة' : 'Manage Vault'}
                  </button>
                )}
              </form>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-emerald-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
                <Globe className="h-3.5 w-3.5" />
                <span className="font-semibold">script.google.com</span>
                <span className="text-slate-400 dark:text-slate-600">·</span>
                <span dir="ltr" className="truncate font-mono text-slate-600 dark:text-slate-400">
                  ID: {projectId}
                </span>
              </div>
              <div
                dir="ltr"
                className="break-all font-mono text-xs sm:text-sm text-slate-800 dark:text-slate-100"
              >
                {hasSafeProjectUrl
                  ? effectiveProjectUrl
                  : isAR
                    ? 'أدخل رابط مشروع Apps Script الخاص بك أدناه لحفظه في الخزنة المشفرة.'
                    : 'Enter your private Apps Script project URL below to encrypt & save it.'}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {hasSafeProjectUrl && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(effectiveProjectUrl, isAR ? 'رابط المشروع' : 'Project URL')
                    }
                    className={btnSecondary}
                  >
                    <Copy className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                    {isAR ? 'نسخ الرابط' : 'Copy Link'}
                  </button>
                  <a
                    href={effectiveProjectUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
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
                ? 'الخزنة مفتوحة الآن بتشفير AES-256-GCM للمالك فقط، ولا يتم تخزين أي رابط بشكل غير مشفر.'
                : 'AES-256-GCM Owner Vault is unlocked for this active session; no plaintext URLs are stored.'}
            </p>
          </div>
        </div>
      )}

      {/* Deployment Steps Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400">
              <ExternalLink className="h-4 w-4" />
            </span>
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {isAR ? '01. فتح المحرر' : '01. Open Editor'}
            </span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            {isAR
              ? 'افتح مشروع Apps Script من خزنة المالك الآمنة.'
              : 'Launch your authenticated Apps Script project from Owner Vault.'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-400">
              <FileCode2 className="h-4 w-4" />
            </span>
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {isAR ? '02. لصق الكود' : '02. Paste Code'}
            </span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            {isAR
              ? 'انسخ دالة doPost(e) أدناه وضعها داخل Code.gs ثم احفظ.'
              : 'Copy the doPost(e) receiver code below into Code.gs and save.'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
              <Rocket className="h-4 w-4" />
            </span>
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {isAR ? '03. نشر Web App' : '03. Deploy Web App'}
            </span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            {isAR
              ? 'اختر Deploy ثم Web app مع صلاحية الوصول Anyone.'
              : 'Click Deploy → New deployment → Web app (Access: Anyone).'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400">
              <Link2 className="h-4 w-4" />
            </span>
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {isAR ? '04. حفظ Webhook' : '04. Save Webhook'}
            </span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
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
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Link2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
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
                : !ownerVaultUnlocked
                  ? isAR
                    ? 'الخزنة مقفلة'
                    : 'Vault Locked'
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
          ) : !ownerVaultUnlocked ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
              {isAR
                ? 'افتح الخزنة المشفرة بالأعلى باستخدام كلمة مرور المالك لعرض أو تعديل الروابط بأمان دون مسح الروابط المحفوظة.'
                : 'Unlock the Encrypted Vault above using your Owner passcode to view or edit stored URLs safely.'}
            </div>
          ) : (
            <>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">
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
                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">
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
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" />
                  {isAR ? 'حفظ وتشفير الروابط' : 'Encrypt & Save Links'}
                </button>
                <button type="button" onClick={onOpenFormBuilder} className={btnSecondary}>
                  {isAR ? 'الانتقال لمنشئ نماذج Google' : 'Go to Google Form Builder'}
                  <ArrowIcon className="h-3.5 w-3.5" />
                </button>
              </div>
            </>
          )}
        </form>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <TerminalSquare className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {isAR ? 'كود الاستقبال (doPost لملف Code.gs)' : 'Receiver Script (doPost for Code.gs)'}
              </h2>
            </div>
            <button
              type="button"
              onClick={() =>
                handleCopy(GOOGLE_APPS_SCRIPT_CODE, isAR ? 'كود Apps Script' : 'Apps Script code')
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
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
            className="mt-3 w-full rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-800 focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200"
          />
        </div>
      </div>
    </div>
  );
};
