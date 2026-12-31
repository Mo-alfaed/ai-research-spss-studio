import React, { useRef, useState } from 'react';
import * as mammoth from 'mammoth';
import * as XLSX from 'xlsx';
import {
  Code2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Loader2,
  Lock,
  Send,
  Sparkles,
  Unlock,
  Upload,
  Workflow,
  X,
} from 'lucide-react';
import {
  GOOGLE_APPS_SCRIPT_CODE,
  OutputLang,
  ParsedFormQuestion,
  ParsedFormSchema,
} from '../types/research';
import { isSafeHttpUrl } from '../utils/securityVault';

interface GoogleFormTabProps {
  webhookUrl: string;
  appsScriptProjectUrl: string;
  canAccessPrivateLinks: boolean;
  ownerVaultUnlocked?: boolean;
  onUnlockOwnerVault?: (passcode: string) => Promise<boolean>;
  uiLang?: OutputLang;
  outputLang: OutputLang;
  onOpenAppsScript: () => void;
  onNotify: (msg: string, type?: 'info' | 'success' | 'warning' | 'error') => void;
}

export const GoogleFormTab: React.FC<GoogleFormTabProps> = ({
  webhookUrl,
  appsScriptProjectUrl,
  canAccessPrivateLinks,
  ownerVaultUnlocked = false,
  onUnlockOwnerVault,
  uiLang,
  outputLang,
  onOpenAppsScript,
  onNotify,
}) => {
  const isAR = (uiLang ?? outputLang) === 'AR';
  const vaultReady = canAccessPrivateLinks && ownerVaultUnlocked;
  const effectiveWebhook = vaultReady ? webhookUrl : '';
  const effectiveProjectUrl = vaultReady ? appsScriptProjectUrl : '';
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState('Academic Research Survey');
  const [description, setDescription] = useState(
    'Your responses are confidential and used solely for academic research.'
  );
  const [rawText, setRawText] = useState('');
  const [jsonText, setJsonText] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [isDeploying, setIsDeploying] = useState(false);
  const [urls, setUrls] = useState<{ editUrl: string; publishedUrl: string } | null>(null);
  const [showGasModal, setShowGasModal] = useState(false);
  const [vaultPasscode, setVaultPasscode] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [unlocking, setUnlocking] = useState(false);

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
        onNotify(isAR ? 'كلمة مرور المالك غير صحيحة.' : 'Invalid owner passcode.', 'error');
      }
    } finally {
      setUnlocking(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    try {
      if (ext === 'txt') {
        setRawText(await file.text());
      } else if (ext === 'docx') {
        const buf = await file.arrayBuffer();
        const res = await mammoth.extractRawText({ arrayBuffer: buf });
        setRawText(res.value);
      } else if (ext === 'xlsx' || ext === 'xls') {
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: 'array' });
        const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], {
          header: 1,
        });
        setRawText(
          rows
            .map((r) => r.filter(Boolean).join(' | '))
            .filter(Boolean)
            .join('\n')
        );
      } else {
        onNotify(
          isAR
            ? 'نوع الملف غير مدعوم. استخدم .docx أو .xlsx أو .txt.'
            : 'Unsupported file type. Use .docx, .xlsx, or .txt.',
          'error'
        );
        return;
      }
      onNotify(
        isAR ? `تم تحميل الاستبيان من ${file.name}.` : `Loaded questionnaire from ${file.name}.`,
        'success'
      );
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : isAR
            ? 'فشل قراءة ملف الاستبيان.'
            : 'Failed to read questionnaire file.',
        'error'
      );
    }
  };

  const handleParseWithAI = async () => {
    if (!rawText.trim()) {
      onNotify(
        isAR ? 'ألصق أو ارفع نص الاستبيان أولاً.' : 'Paste or upload questionnaire text first.',
        'warning'
      );
      return;
    }
    setIsParsing(true);
    try {
      const resp = await fetch('/api/gemini/parse-form', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, description, rawText }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Gemini AI parsing failed.');
      setJsonText(JSON.stringify(data, null, 2));
      onNotify(
        isAR
          ? `تم تحليل ${data.questions?.length ?? 0} سؤالاً منظماً بواسطة الذكاء الاصطناعي.`
          : `Parsed ${data.questions?.length ?? 0} structured questions via Gemini AI.`,
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Parsing error.', 'error');
    } finally {
      setIsParsing(false);
    }
  };

  const handleQuickLocalParse = () => {
    if (!rawText.trim()) {
      onNotify(isAR ? 'أدخل أسطر الاستبيان أولاً.' : 'Enter questionnaire lines first.', 'warning');
      return;
    }
    const lines = rawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const questions: ParsedFormQuestion[] = lines.map((line) => {
      const clean = line.replace(/^\d+[.)]\s*/, '');
      if (/(1\s*[-–to]+\s*5|strongly agree|likert|موافق بشدة)/i.test(clean)) {
        return {
          title: clean,
          type: 'LINEAR_SCALE',
          required: true,
          min: 1,
          max: 5,
          minLabel: isAR ? 'غير موافق بشدة' : 'Strongly Disagree',
          maxLabel: isAR ? 'موافق بشدة' : 'Strongly Agree',
        };
      }
      if (clean.includes(':') && clean.includes('/')) {
        const [q, opts] = clean.split(':');
        return {
          title: q.trim(),
          type: 'MULTIPLE_CHOICE',
          required: true,
          choices: opts
            .split('/')
            .map((o) => o.trim())
            .filter(Boolean),
        };
      }
      return { title: clean, type: 'TEXT', required: true };
    });
    const schema: ParsedFormSchema = { title, description, questions };
    setJsonText(JSON.stringify(schema, null, 2));
    onNotify(
      isAR ? `تم تحليل ${questions.length} سؤالاً محلياً.` : `Parsed ${questions.length} questions locally.`,
      'success'
    );
  };

  const handleDeployForm = async () => {
    if (!effectiveWebhook.trim()) {
      onNotify(
        isAR
          ? !canAccessPrivateLinks
            ? 'روابط التكامل محصورة على المالك فقط ولا تملك صلاحية النشر عبرها.'
            : !ownerVaultUnlocked
              ? 'افتح خزنة المالك أولاً لتفعيل رابط Webhook المشفر.'
              : 'اضبط رابط Google Apps Script Webhook في خزنة المالك أو مركز Apps Script أولاً.'
          : !canAccessPrivateLinks
            ? 'Webhook deployment uses Owner private links which are restricted.'
            : !ownerVaultUnlocked
              ? 'Unlock Owner Vault first to load your encrypted Webhook URL.'
              : 'Configure your Google Apps Script Webhook URL in Owner Vault first.',
        'error'
      );
      return;
    }
    let parsed: ParsedFormSchema;
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      onNotify(
        isAR ? 'صيغة JSON غير صالحة في المربع.' : 'Invalid JSON in the Parsed Form Schema box.',
        'error'
      );
      return;
    }

    setIsDeploying(true);
    try {
      const resp = await fetch('/api/webhook/google-form', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ webhookUrl: effectiveWebhook.trim(), payload: parsed }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Webhook deployment failed.');
      setUrls({
        editUrl: data.editUrl || '',
        publishedUrl: data.publishedUrl || '',
      });
      onNotify(
        isAR
          ? 'تم إنشاء نموذج Google! روابط التعديل والمشاركة جاهزة.'
          : 'Google Form created! Direct Edit and Respondent URLs are ready.',
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Deployment error.', 'error');
    } finally {
      setIsDeploying(false);
    }
  };

  const copyValue = (val: string, label: string) => {
    navigator.clipboard
      .writeText(val)
      .then(() => onNotify(isAR ? `تم نسخ ${label}.` : `${label} copied.`, 'success'));
  };

  const inputCls =
    'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder-slate-500';
  const btnSecondary =
    'inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-400">
            <FileText className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {isAR ? 'منشئ نماذج Google (من الاستبيان إلى نموذج)' : 'Google Form Builder (Questionnaire to Form)'}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {isAR
                ? 'ارفع ملف Word (.docx) أو Excel (.xlsx) أو نص (.txt) لتحويله إلى JSON منظم وإنشاء نموذج Google تلقائياً عبر Apps Script.'
                : 'Upload a Word (.docx), Excel (.xlsx), or Text (.txt) questionnaire, parse with Gemini AI into structured JSON, and publish via Google Apps Script Webhook.'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={onOpenAppsScript} className={btnSecondary}>
            <Workflow className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            {isAR ? 'مركز Apps Script' : 'Apps Script Hub'}
          </button>
          {vaultReady && isSafeHttpUrl(effectiveProjectUrl) && (
            <a
              href={effectiveProjectUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:border-blue-500/40 dark:bg-blue-500/15 dark:text-blue-300 dark:hover:bg-blue-500/25 whitespace-nowrap"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {isAR ? 'فتح محرر المشروع' : 'Open Project Editor'}
            </a>
          )}
          <button type="button" onClick={() => setShowGasModal(true)} className={btnSecondary}>
            <Code2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            {isAR ? 'عرض كود السكربت' : 'View Script Code'}
          </button>
        </div>
      </div>

      {/* Inline Owner Vault Unlock Strip when Owner hasn't unlocked yet */}
      {canAccessPrivateLinks && !ownerVaultUnlocked && onUnlockOwnerVault && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 dark:border-amber-500/30 dark:bg-amber-950/25">
          <div className="flex items-center gap-2.5 text-xs text-amber-900 dark:text-amber-200">
            <Lock className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              {isAR
                ? 'خزنة المالك مقفلة حالياً؛ افتحها لتفعيل رابط النشر التلقائي (Webhook) لإنشاء نماذج Google.'
                : 'Owner Vault is locked; unlock it to activate your encrypted Google Apps Script Webhook URL.'}
            </span>
          </div>
          <form onSubmit={handleInlineUnlock} className="flex items-center gap-2">
            <div className="relative">
              <input
                type={showPass ? 'text' : 'password'}
                value={vaultPasscode}
                onChange={(e) => setVaultPasscode(e.target.value)}
                placeholder={isAR ? 'كلمة مرور المالك' : 'Owner Passcode'}
                className="w-44 rounded-lg border border-amber-300 bg-white px-3 py-1.5 pe-8 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={() => setShowPass((s) => !s)}
                className="absolute end-2 top-1.5 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                {showPass ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
            <button
              type="submit"
              disabled={unlocking || !vaultPasscode}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
            >
              <Unlock className="h-3.5 w-3.5" />
              {isAR ? 'فتح الخزنة' : 'Unlock'}
            </button>
          </form>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {isAR ? '01. مصدر الاستبيان' : '01. Questionnaire Source'}
            </h2>
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".docx,.xlsx,.xls,.txt"
                className="hidden"
                onChange={handleFileUpload}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                {isAR ? 'رفع .docx / .xlsx / .txt' : 'Upload .docx / .xlsx / .txt'}
              </button>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">
                  {isAR ? 'عنوان نموذج Google' : 'Google Form Title'}
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">
                  {isAR ? 'وصف النموذج' : 'Form Description'}
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className={inputCls}
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">
                {isAR ? 'بنود الاستبيان الخام' : 'Raw Questionnaire Items'}
              </label>
              <textarea
                rows={10}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={
                  isAR
                    ? 'ألصق الأسئلة هنا، مثال:\n1. الجنس: ذكر / أنثى\n2. العمر (بالسنوات): [نص]\n3. أشعر بالثقة عند استخدام الأدوات الإحصائية (1 = غير موافق بشدة إلى 5 = موافق بشدة)'
                    : 'Paste questions here, e.g.:\n1. Gender: Male / Female\n2. Age (years): [Text]\n3. I feel confident using statistical tools (1 = Strongly Disagree to 5 = Strongly Agree)'
                }
                className={`${inputCls} p-3`}
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={isParsing}
                onClick={handleParseWithAI}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
              >
                {isParsing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                {isParsing
                  ? isAR
                    ? 'جارٍ تحليل الاستبيان...'
                    : 'Parsing Questionnaire...'
                  : isAR
                    ? 'تحليل بالذكاء الاصطناعي'
                    : 'Parse with Gemini AI'}
              </button>
              <button type="button" onClick={handleQuickLocalParse} className={btnSecondary}>
                {isAR ? 'تحليل محلي سريع' : 'Quick Local Parse'}
              </button>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {isAR ? '02. بنية JSON ونشر النموذج' : '02. Structured JSON & Form Deployment'}
            </h2>
            <button
              type="button"
              disabled={isDeploying || !jsonText.trim()}
              onClick={handleDeployForm}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-40 dark:bg-emerald-600 dark:hover:bg-emerald-500 cursor-pointer"
            >
              {isDeploying ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              {isDeploying
                ? isAR
                  ? 'جارٍ إنشاء النموذج...'
                  : 'Creating Form...'
                : isAR
                  ? 'إنشاء نموذج Google عبر Webhook'
                  : 'Create Google Form via Webhook'}
            </button>
          </div>

          <div className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">
                {isAR ? 'مخطط JSON المنظم (قابل للتعديل)' : 'Parsed Form JSON (Editable)'}
              </label>
              <textarea
                rows={12}
                dir="ltr"
                value={jsonText}
                onChange={(e) => setJsonText(e.target.value)}
                spellCheck={false}
                placeholder='{"title": "...", "questions": [...]}'
                className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-800 placeholder-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200 dark:placeholder-slate-500"
              />
            </div>

            {urls && (
              <div className="space-y-3 rounded-lg border border-emerald-300 bg-emerald-50 p-4 dark:border-emerald-500/40 dark:bg-emerald-950/20">
                <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                  {isAR ? 'تم إنشاء نموذج Google بنجاح' : 'Google Form Created Successfully'}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">
                    {isAR ? 'رابط التعديل المباشر' : 'Direct Edit URL'}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      dir="ltr"
                      value={urls.editUrl}
                      className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => copyValue(urls.editUrl, isAR ? 'رابط التعديل' : 'Edit URL')}
                      className={btnSecondary}
                    >
                      {isAR ? 'نسخ' : 'Copy'}
                    </button>
                    {urls.editUrl && (
                      <a
                        href={urls.editUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
                      >
                        {isAR ? 'فتح' : 'Open'}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">
                    {isAR ? 'رابط المشاركة للمستجيبين' : 'Shareable Respondent URL'}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      dir="ltr"
                      value={urls.publishedUrl}
                      className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        copyValue(urls.publishedUrl, isAR ? 'رابط المستجيبين' : 'Respondent URL')
                      }
                      className={btnSecondary}
                    >
                      {isAR ? 'نسخ' : 'Copy'}
                    </button>
                    {urls.publishedUrl && (
                      <a
                        href={urls.publishedUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                      >
                        {isAR ? 'فتح' : 'Open'}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {showGasModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 dark:bg-black/75">
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
              <strong className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {isAR ? 'كود استقبال Google Apps Script' : 'Google Apps Script Web App Receiver'}
              </strong>
              <button
                type="button"
                onClick={() => setShowGasModal(false)}
                className="rounded-lg border border-slate-200 bg-slate-50 p-1.5 text-slate-600 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:text-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 overflow-y-auto p-5">
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {isAR
                  ? '1. افتح script.google.com ثم الصق الكود أدناه. 2. اختر Deploy ← New deployment ← Web app (الوصول: Anyone). 3. ألصق رابط /exec الناتج في خزنة المالك أو مركز Apps Script.'
                  : '1. Open script.google.com and paste the script below. 2. Choose Deploy → New deployment → Web app (Execute as: Me, Who has access: Anyone). 3. Paste the deployment URL into Owner Vault.'}
              </p>
              <textarea
                readOnly
                dir="ltr"
                rows={15}
                value={GOOGLE_APPS_SCRIPT_CODE}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-800 focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    copyValue(GOOGLE_APPS_SCRIPT_CODE, isAR ? 'كود Apps Script' : 'Google Apps Script code')
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" />
                  {isAR ? 'نسخ السكربت' : 'Copy Script'}
                </button>
                {vaultReady && isSafeHttpUrl(effectiveProjectUrl) && (
                  <a
                    href={effectiveProjectUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    {isAR ? 'فتح مشروع Apps Script' : 'Open Apps Script Project'}
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
