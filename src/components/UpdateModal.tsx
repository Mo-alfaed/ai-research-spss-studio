import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  Github,
  Loader2,
  RefreshCw,
  RotateCw,
  Save,
  Terminal,
  X,
} from 'lucide-react';
import {
  APP_VERSION,
  BRAND_NAME_AR,
  BRAND_NAME_EN,
  OutputLang,
  StudioSettings,
  UpdaterStatusPayload,
} from '../types/research';

interface UpdateModalProps {
  open: boolean;
  settings: StudioSettings;
  uiLang?: OutputLang;
  outputLang: OutputLang;
  status: UpdaterStatusPayload;
  currentVersion: string;
  onClose: () => void;
  onSaveRepo: (repo: string) => void;
  onUpdatePrefs: (patch: Partial<StudioSettings>) => void;
  onCheckNow: (repo: string) => void;
  onDownloadUpdate: () => void;
  onInstallUpdate: () => void;
}

export const UpdateModal: React.FC<UpdateModalProps> = ({
  open,
  settings,
  uiLang,
  outputLang,
  status,
  currentVersion,
  onClose,
  onSaveRepo,
  onUpdatePrefs,
  onCheckNow,
  onDownloadUpdate,
  onInstallUpdate,
}) => {
  const isAR = (uiLang ?? outputLang) === 'AR';
  const isDesktop = Boolean(window.studioUpdater?.isDesktop);
  const [repoDraft, setRepoDraft] = useState(settings.githubRepo || '');
  const [guideOpen, setGuideOpen] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);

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

  const nextTagHint = (() => {
    const parts = (currentVersion || APP_VERSION).split('.').map((n) => parseInt(n, 10) || 0);
    const patch = (parts[2] ?? 0) + 1;
    return `v${parts[0] ?? 1}.${parts[1] ?? 0}.${patch}`;
  })();

  const gitCommands = `git pull --rebase origin main
git add .
git commit -m "Release ${nextTagHint}"
git push origin main
git tag ${nextTagHint}
git push origin ${nextTagHint}`;

  const handleCopyCommands = () => {
    navigator.clipboard.writeText(gitCommands).then(() => {
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 2000);
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 dark:bg-black/75">
      <div
        dir={isAR ? 'rtl' : 'ltr'}
        className={`max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-[#111827] ${
          isAR ? 'font-ar' : ''
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400">
              <Github className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {isAR
                  ? `التحديث التلقائي — ${BRAND_NAME_AR}`
                  : `Auto-Update Center — ${BRAND_NAME_EN}`}
              </h2>
              <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                v{currentVersion || APP_VERSION}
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
            className="rounded-lg border border-slate-200 bg-slate-50 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:text-slate-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 p-5">
          <form onSubmit={handleSaveAndCheck} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">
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
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder-slate-500"
              />
            </div>

            <div className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-950/60">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={settings.autoCheckUpdates}
                  onChange={(e) => onUpdatePrefs({ autoCheckUpdates: e.target.checked })}
                  className="h-4 w-4 rounded accent-blue-700"
                />
                <span>
                  {isAR ? 'فحص تلقائي عند التشغيل' : 'Auto-check on startup'}
                </span>
              </label>

              <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={settings.autoDownloadUpdates}
                  onChange={(e) => onUpdatePrefs({ autoDownloadUpdates: e.target.checked })}
                  className="h-4 w-4 rounded accent-blue-700"
                />
                <span>
                  {isAR ? 'تنزيل التحديث تلقائياً' : 'Auto-download in background'}
                </span>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={isChecking || isDownloading}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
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
                    ? 'حفظ وفحص التحديثات الآن'
                    : 'Save & Check Now'}
              </button>
              <button
                type="button"
                onClick={() => onSaveRepo(repoDraft.trim())}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                {isAR ? 'حفظ المستودع' : 'Save Repo'}
              </button>
            </div>
          </form>

          {/* Status Panel */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/70">
            {status.state === 'idle' && (
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {isAR
                  ? 'أدخل اسم مستودع GitHub الذي ترفع عليه إصداراتك ثم اضغط "حفظ وفحص التحديثات الآن".'
                  : 'Enter the GitHub repository hosting your releases and click "Save & Check Now".'}
              </p>
            )}

            {status.state === 'checking' && (
              <div className="flex items-center gap-2.5 text-xs font-medium text-blue-700 dark:text-blue-400">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>
                  {isAR ? 'جارٍ الاتصال بـ GitHub Releases...' : 'Checking GitHub Releases...'}
                </span>
              </div>
            )}

            {status.state === 'not-available' && (
              <div className="flex items-center gap-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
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
                <div className="text-xs font-bold text-blue-700 dark:text-blue-400">
                  {isAR
                    ? `يتوفر إصدار جديد: v${status.version}`
                    : `New update available: v${status.version}`}
                </div>
                {status.releaseNotes && (
                  <p className="max-h-24 overflow-y-auto whitespace-pre-line text-xs text-slate-600 dark:text-slate-400">
                    {status.releaseNotes}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  {isDesktop && !status.downloadUrl && (
                    <button
                      type="button"
                      onClick={onDownloadUpdate}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 cursor-pointer"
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
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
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
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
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
                <div className="flex items-center justify-between text-xs font-semibold text-blue-700 dark:text-blue-400">
                  <span>{isAR ? 'جارٍ تنزيل التحديث...' : 'Downloading update...'}</span>
                  <span className="font-mono tabular-nums">{status.percent ?? 0}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className="h-full bg-blue-600 transition-all duration-150"
                    style={{ width: `${Math.min(100, Math.max(0, status.percent ?? 0))}%` }}
                  />
                </div>
              </div>
            )}

            {status.state === 'downloaded' && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-400">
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
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 cursor-pointer"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  {isAR ? 'إعادة التشغيل والتثبيت' : 'Restart & Install Update'}
                </button>
              </div>
            )}

            {status.state === 'error' && (
              <p className="text-xs leading-relaxed text-rose-700 dark:text-rose-400">
                {status.message || (isAR ? 'تعذر فحص التحديثات.' : 'Failed to check for updates.')}
              </p>
            )}
          </div>

          {/* Collapsible GitHub Release Guide */}
          <div className="rounded-lg border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setGuideOpen((o) => !o)}
              className="flex w-full items-center justify-between px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/60 cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Terminal className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                {isAR
                  ? 'أوامر رفع الملفات الأخيرة إلى GitHub وبناء التحديث تلقائياً'
                  : 'Git Commands to Push Updates & Trigger Auto-Release'}
              </span>
              <ChevronDown
                className={`h-4 w-4 transition-transform ${guideOpen ? 'rotate-180' : ''}`}
              />
            </button>

            {guideOpen && (
              <div className="space-y-2 border-t border-slate-200 p-3.5 dark:border-slate-800">
                <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                  {isAR
                    ? `بعد نسخ الملفات الجديدة إلى مجلد C:\\SPSS-Studio وتحديث رقم الإصدار في package.json (مثلاً ${nextTagHint.replace(/^v/, '')})، شغّل هذه الأوامر داخل المجلد:`
                    : `After copying updated files into C:\\SPSS-Studio and bumping version in package.json (e.g. ${nextTagHint.replace(/^v/, '')}), run:`}
                </p>
                <div className="relative">
                  <pre
                    dir="ltr"
                    className="overflow-x-auto rounded-lg border border-slate-200 bg-slate-900 p-3 font-mono text-[11px] leading-relaxed text-slate-100 dark:border-slate-800"
                  >
                    {gitCommands}
                  </pre>
                  <button
                    type="button"
                    onClick={handleCopyCommands}
                    className="absolute end-2 top-2 inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-[10px] font-semibold text-slate-200 hover:bg-slate-700 cursor-pointer"
                  >
                    {copiedCmd ? (
                      <Check className="h-3 w-3 text-emerald-400" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    {copiedCmd ? (isAR ? 'نُسخ' : 'Copied') : isAR ? 'نسخ' : 'Copy'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
