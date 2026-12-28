import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Github,
  Loader2,
  RefreshCw,
  RotateCw,
  Save,
  X,
} from 'lucide-react';
import {
  APP_VERSION,
  OutputLang,
  StudioSettings,
  UpdaterStatusPayload,
} from '../types/research';

interface UpdateModalProps {
  open: boolean;
  settings: StudioSettings;
  outputLang: OutputLang;
  status: UpdaterStatusPayload;
  currentVersion: string;
  onClose: () => void;
  onSaveRepo: (repo: string) => void;
  onCheckNow: (repo: string) => void;
  onDownloadUpdate: () => void;
  onInstallUpdate: () => void;
}

export const UpdateModal: React.FC<UpdateModalProps> = ({
  open,
  settings,
  outputLang,
  status,
  currentVersion,
  onClose,
  onSaveRepo,
  onCheckNow,
  onDownloadUpdate,
  onInstallUpdate,
}) => {
  const isAR = outputLang === 'AR';
  const isDesktop = Boolean(window.studioUpdater?.isDesktop);
  const [repoDraft, setRepoDraft] = useState(settings.githubRepo || '');

  useEffect(() => {
    setRepoDraft(settings.githubRepo || '');
  }, [settings.githubRepo, open]);

  if (!open) return null;

  const isChecking = status.state === 'checking';
  const isDownloading = status.state === 'downloading';

  const handleSaveAndCheck = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = repoDraft
      .trim()
      .replace(/^https?:\/\/github\.com\//i, '')
      .replace(/\/+$/, '');
    setRepoDraft(cleaned);
    onSaveRepo(cleaned);
    onCheckNow(cleaned);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 dark:bg-black/75">
      <div
        dir={isAR ? 'rtl' : 'ltr'}
        className={`w-full max-w-lg overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-[#30363d] dark:bg-[#161b22] ${
          isAR ? 'font-ar' : ''
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-[#30363d]">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">
              <Github className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-[#f0f6fc]">
                {isAR ? 'التحديث المباشر — GitHub Releases' : 'Software Updates — GitHub Releases'}
              </h2>
              <p className="font-mono text-[11px] text-slate-500 dark:text-[#8b949e]">
                {isAR ? 'الإصدار الحالي:' : 'Current version:'} v{currentVersion || APP_VERSION}
                {' · '}
                {isDesktop
                  ? isAR
                    ? 'نسخة سطح المكتب'
                    : 'Desktop App'
                  : isAR
                    ? 'عرض المتصفح'
                    : 'Web Preview'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isAR ? 'إغلاق' : 'Close'}
            className="rounded-lg border border-slate-200 bg-slate-50 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:border-[#30363d] dark:bg-[#1c2128] dark:text-[#8b949e] dark:hover:text-[#f0f6fc] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 p-5">
          <form onSubmit={handleSaveAndCheck} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-[#8b949e]">
                {isAR
                  ? 'مستودع GitHub (الصيغة: owner/repo)'
                  : 'GitHub Repository (format: owner/repo)'}
              </label>
              <input
                type="text"
                dir="ltr"
                value={repoDraft}
                onChange={(e) => setRepoDraft(e.target.value)}
                placeholder="Mo-alfaed/ai-research-spss-studio"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 placeholder-slate-400 focus:border-[#1f6feb] focus:outline-none dark:border-[#30363d] dark:bg-[#0d1117] dark:text-[#f0f6fc] dark:placeholder-[#6e7681]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={isChecking || isDownloading}
                className="inline-flex items-center gap-2 rounded-lg bg-[#1f6feb] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1a5fd0] disabled:opacity-50 dark:hover:bg-[#388bfd] cursor-pointer"
              >
                {isChecking ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                {isChecking
                  ? isAR
                    ? 'جارٍ فحص الإصدارات...'
                    : 'Checking Releases...'
                  : isAR
                    ? 'حفظ وفحص التحديثات'
                    : 'Save & Check Updates'}
              </button>
              <button
                type="button"
                onClick={() => onSaveRepo(repoDraft.trim())}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#30363d] dark:bg-[#1c2128] dark:text-[#f0f6fc] dark:hover:bg-[#21262d] cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                {isAR ? 'حفظ المستودع' : 'Save Repo'}
              </button>
            </div>
          </form>

          {/* Status Panel */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-[#30363d] dark:bg-[#0d1117]">
            {status.state === 'idle' && (
              <p className="text-xs text-slate-600 dark:text-[#8b949e]">
                {isAR
                  ? 'أدخل اسم مستودع GitHub الذي ترفع عليه إصداراتك ثم اضغط "حفظ وفحص التحديثات".'
                  : 'Enter the GitHub repository hosting your releases and click "Save & Check Updates".'}
              </p>
            )}

            {status.state === 'checking' && (
              <div className="flex items-center gap-2.5 text-xs font-medium text-sky-700 dark:text-sky-400">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>
                  {isAR ? 'جارٍ الاتصال بـ GitHub Releases...' : 'Checking GitHub Releases...'}
                </span>
              </div>
            )}

            {status.state === 'not-available' && (
              <div className="flex items-center gap-2.5 text-xs font-semibold text-emerald-700 dark:text-[#56d364]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>
                  {isAR
                    ? `أنت تستخدم أحدث إصدار حالياً (v${status.version || currentVersion}).`
                    : `You are up to date (v${status.version || currentVersion}).`}
                </span>
              </div>
            )}

            {status.state === 'available' && (
              <div className="space-y-3">
                <div className="text-xs font-bold text-blue-700 dark:text-[#79c0ff]">
                  {isAR
                    ? `يتوفر إصدار جديد: v${status.version}`
                    : `New update available: v${status.version}`}
                </div>
                {status.releaseNotes && (
                  <p className="max-h-24 overflow-y-auto whitespace-pre-line text-xs text-slate-600 dark:text-[#8b949e]">
                    {status.releaseNotes}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  {isDesktop && !status.downloadUrl && (
                    <button
                      type="button"
                      onClick={onDownloadUpdate}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#1a7f37] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#156d2e] cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {isAR ? 'تنزيل التحديث الآن' : 'Download Update'}
                    </button>
                  )}
                  {status.downloadUrl && (
                    <a
                      href={status.downloadUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#1a7f37] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#156d2e]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {isAR ? 'تحميل المثبّت (.exe)' : 'Download Installer (.exe)'}
                    </a>
                  )}
                  {status.releaseUrl && (
                    <a
                      href={status.releaseUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#30363d] dark:bg-[#1c2128] dark:text-[#f0f6fc]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      {isAR ? 'صفحة الإصدار' : 'View Release'}
                    </a>
                  )}
                </div>
              </div>
            )}

            {status.state === 'downloading' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-sky-700 dark:text-sky-400">
                  <span>{isAR ? 'جارٍ تنزيل التحديث...' : 'Downloading update...'}</span>
                  <span className="font-mono tabular-nums">{status.percent ?? 0}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#21262d]">
                  <div
                    className="h-full bg-[#1f6feb] transition-all duration-150"
                    style={{ width: `${Math.min(100, Math.max(0, status.percent ?? 0))}%` }}
                  />
                </div>
              </div>
            )}

            {status.state === 'downloaded' && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-[#56d364]">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {isAR
                      ? `تم تنزيل الإصدار v${status.version} وهو جاهز للتثبيت.`
                      : `Version v${status.version} downloaded and ready to install.`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onInstallUpdate}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#1a7f37] px-4 py-2 text-xs font-semibold text-white hover:bg-[#156d2e] cursor-pointer"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  {isAR ? 'إعادة التشغيل والتثبيت' : 'Restart & Install Update'}
                </button>
              </div>
            )}

            {status.state === 'error' && (
              <p className="text-xs leading-relaxed text-rose-700 dark:text-[#ff7b72]">
                {status.message || (isAR ? 'تعذر فحص التحديثات.' : 'Failed to check for updates.')}
              </p>
            )}
          </div>

          <p className="text-[11px] leading-relaxed text-slate-500 dark:text-[#6e7681]">
            {isAR
              ? 'ملاحظة: التحديث التلقائي الصامت يعمل على نسخة التثبيت (NSIS Setup .exe) المربوطة بإصدارات GitHub Releases. يمكنك دائماً تغيير اسم المستودع في الإعدادات.'
              : 'Note: One-click in-app auto-install works on the installed Windows Setup (NSIS .exe) linked to GitHub Releases.'}
          </p>
        </div>
      </div>
    </div>
  );
};
