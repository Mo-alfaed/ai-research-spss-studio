import React, { useState } from 'react';
import { BookOpen, Copy, FileText, Loader2, Printer, Sparkles } from 'lucide-react';
import {
  AuditLogEntry,
  AuditResultRow,
  DataColumn,
  DataRow,
  OutputLang,
  PinnedAnalysisResult,
  ReliabilitySummary,
  ResearchProjectMeta,
} from '../types/research';
import {
  buildDatasetStatsContext,
  buildOfflineApaReport,
  exportMethodologyDocx,
  exportReportToDocx,
} from '../utils/datasetHelpers';

interface ApaReporterTabProps {
  columns: DataColumn[];
  rows: DataRow[];
  auditResults: AuditResultRow[];
  reliability: ReliabilitySummary | null;
  pinnedAnalyses: PinnedAnalysisResult[];
  projectMeta: ResearchProjectMeta;
  auditLog: AuditLogEntry[];
  objectives: string;
  uiLang?: OutputLang;
  outputLang: OutputLang;
  onPrintPdf: (reportText: string) => void;
  onNotify: (msg: string, type?: 'info' | 'success' | 'warning' | 'error') => void;
}

export const ApaReporterTab: React.FC<ApaReporterTabProps> = ({
  columns,
  rows,
  auditResults,
  reliability,
  pinnedAnalyses,
  projectMeta,
  auditLog,
  objectives,
  uiLang,
  outputLang,
  onPrintPdf,
  onNotify,
}) => {
  const isAR = (uiLang ?? outputLang) === 'AR';
  const isOutputAR = outputLang === 'AR';
  const [title, setTitle] = useState(isOutputAR ? 'الفصل الرابع: النتائج' : 'Chapter 4: Results');
  const [extraStats, setExtraStats] = useState('');
  const [reportText, setReportText] = useState('');
  const [isDrafting, setIsDrafting] = useState(false);

  const handleDraftAI = async () => {
    setIsDrafting(true);
    try {
      const ctx = buildDatasetStatsContext(
        columns,
        rows,
        auditResults,
        reliability,
        pinnedAnalyses,
        projectMeta
      );
      const resp = await fetch('/api/gemini/apa-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          statsSummary: ctx.summaryText,
          objectives: objectives || projectMeta.researchQuestions,
          extraStats,
          outputLang,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Failed to draft APA 7th report.');
      setReportText(data.report || '');
      onNotify(
        isAR
          ? 'تم إعداد مسودة الفصل الرابع (APA 7) عبر الذكاء الاصطناعي.'
          : 'Drafted Chapter 4: Results (APA 7th) via Gemini AI.',
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Report generation failed.', 'error');
    } finally {
      setIsDrafting(false);
    }
  };

  const handleDraftOffline = () => {
    if (!rows.length && !pinnedAnalyses.length) {
      onNotify(
        isAR
          ? 'حمّل بيانات أو ثبت نتائج تحليل أولاً لإنشاء جداول APA الوصفية.'
          : 'Load a dataset or pin analyses first to generate APA tables.',
        'warning'
      );
      return;
    }
    const text = buildOfflineApaReport(
      title,
      extraStats,
      outputLang,
      columns,
      rows,
      auditResults,
      reliability,
      pinnedAnalyses,
      projectMeta
    );
    setReportText(text);
    onNotify(
      isAR ? 'تم توليد ملخص APA 7 الفوري شاملاً النتائج المثبتة.' : 'Generated instant APA 7th summary including pinned results.',
      'success'
    );
  };

  const handleExportDocx = async () => {
    if (!reportText.trim()) {
      onNotify(
        isAR
          ? 'اكتب مسودة التقرير أولاً قبل التصدير إلى Word.'
          : 'Draft the Chapter 4 report before exporting to Word.',
        'warning'
      );
      return;
    }
    try {
      await exportReportToDocx(reportText, outputLang, 'Results_Chapter');
      onNotify(
        isAR ? 'تم تصدير مستند Word (Results_Chapter.docx) بنجاح.' : 'Exported Results_Chapter.docx.',
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Word export failed.', 'error');
    }
  };

  const handleExportMethodologyDocx = async () => {
    try {
      await exportMethodologyDocx(projectMeta, auditLog, pinnedAnalyses, columns, rows, outputLang);
      onNotify(
        isAR ? 'تم تصدير تقرير المنهجية (Analysis_Methodology.docx).' : 'Exported Analysis_Methodology.docx.',
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Methodology export failed.', 'error');
    }
  };

  const handleExportPdf = () => {
    const content =
      reportText.trim() ||
      buildOfflineApaReport(
        title,
        extraStats,
        outputLang,
        columns,
        rows,
        auditResults,
        reliability,
        pinnedAnalyses,
        projectMeta
      );
    if (!content.trim()) return;
    onPrintPdf(content);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-400">
            <BookOpen className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-[#f0f6fc]">
              {isAR ? 'منشئ تقارير النتائج APA 7 (Word و PDF)' : 'APA 7th Results & Deliverables Reporter'}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-[#8b949e]">
              {isAR
                ? 'أعد مسودة "الفصل الرابع: النتائج" بالعربية أو الإنجليزية مدمجة بالنتائج المثبتة، وصدّر مستندات Word و PDF.'
                : 'Draft publication-ready "Chapter 4: Results" in Arabic or English integrating pinned statistical tables, and export to Word or PDF.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isDrafting}
            onClick={handleDraftAI}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1f6feb] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1a5fd0] disabled:opacity-50 dark:hover:bg-[#388bfd] whitespace-nowrap cursor-pointer"
          >
            {isDrafting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            {isDrafting
              ? isAR
                ? 'جارٍ الصياغة...'
                : 'Drafting Chapter 4...'
              : isAR
                ? 'صياغة الفصل الرابع (AI)'
                : 'Draft Chapter 4 (AI)'}
          </button>
          <button
            type="button"
            onClick={handleDraftOffline}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#30363d] dark:bg-[#1c2128] dark:text-[#f0f6fc] dark:hover:bg-[#21262d] whitespace-nowrap cursor-pointer"
          >
            {isAR ? 'ملخص APA فوري' : 'Instant APA Summary'}
          </button>
          <button
            type="button"
            onClick={handleExportDocx}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1a7f37] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#156d2e] dark:bg-[#238636] dark:hover:bg-[#2ea043] whitespace-nowrap cursor-pointer"
          >
            <FileText className="h-4 w-4" />
            {isAR ? 'Results_Chapter.docx' : 'Export Word (.docx)'}
          </button>
          <button
            type="button"
            onClick={handleExportMethodologyDocx}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#30363d] dark:bg-[#1c2128] dark:text-[#f0f6fc] dark:hover:bg-[#21262d] whitespace-nowrap cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
            {isAR ? 'منهجية التحليل (.docx)' : 'Methodology (.docx)'}
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-500/35 dark:bg-rose-500/10 dark:text-rose-300 whitespace-nowrap cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            {isAR ? 'Results_Final.pdf' : 'Print / PDF'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-[#30363d] dark:bg-[#161b22] dark:shadow-none">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-[#21262d]">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-[#f0f6fc]">
              {isAR ? 'سياق التقرير والإحصاءات الإضافية' : 'Report Context & Additional Statistics'}
            </h2>
            <span className="font-mono text-xs text-sky-700 dark:text-[#79c0ff]">
              {isAR ? 'اللغة' : 'Output'} · {outputLang}
            </span>
          </div>

          <div className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-[#8b949e]">
                {isAR ? 'عنوان الفصل / القسم' : 'Chapter / Section Heading'}
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1f6feb] focus:outline-none dark:border-[#30363d] dark:bg-[#0d1117] dark:text-[#f0f6fc]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-[#8b949e]">
                {isAR
                  ? 'نتائج اختبارات استدلالية إضافية (اختياري)'
                  : 'Additional Inferential Test Outputs (Optional)'}
              </label>
              <textarea
                rows={8}
                value={extraStats}
                onChange={(e) => setExtraStats(e.target.value)}
                placeholder={
                  isAR
                    ? "اختياري: ألصق مخرجات SPSS الاستدلالية (مثال: Independent t(118) = 4.32, p < .001, Cohen's d = 0.79) لدمجها في التقرير."
                    : "Optional: Paste inferential SPSS values (e.g., Independent t(118) = 4.32, p < .001, Cohen's d = 0.79) to weave alongside live dataset descriptives, frequencies, and reliability."
                }
                className="w-full rounded-lg border border-slate-200 bg-white p-3 text-sm leading-relaxed text-slate-900 placeholder-slate-400 focus:border-[#1f6feb] focus:outline-none dark:border-[#30363d] dark:bg-[#0d1117] dark:text-[#f0f6fc] dark:placeholder-[#6e7681]"
              />
            </div>

            <p className="text-xs text-slate-500 dark:text-[#8b949e]">
              {isAR
                ? `تُدمج مؤشرات البيانات الحية (${rows.length} حالة، ${columns.length} متغير) ومعامل ألفا ونتائج الاعتدالية تلقائياً داخل التقرير.`
                : `Live dataset metrics (${rows.length} cases, ${columns.length} variables), Cronbach's Alpha, and Shapiro-Wilk audit outputs are automatically embedded in the prompt.`}
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-[#30363d] dark:bg-[#161b22] dark:shadow-none">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-[#21262d]">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-[#f0f6fc]">
              {isAR ? 'معاينة مسودة APA 7 (قابلة للتعديل)' : 'APA 7th Draft Preview (Editable)'}
            </h2>
            <button
              type="button"
              onClick={() => {
                if (!reportText) return;
                navigator.clipboard
                  .writeText(reportText)
                  .then(() => onNotify(isAR ? 'تم نسخ مسودة APA.' : 'APA draft copied.', 'success'));
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#30363d] dark:bg-[#1c2128] dark:text-[#f0f6fc] dark:hover:bg-[#21262d] cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5" />
              {isAR ? 'نسخ النص' : 'Copy Text'}
            </button>
          </div>

          <textarea
            rows={17}
            value={reportText}
            onChange={(e) => setReportText(e.target.value)}
            dir={isOutputAR ? 'rtl' : 'ltr'}
            placeholder={
              isAR
                ? 'اضغط "صياغة الفصل الرابع (AI)" أو "ملخص APA فوري" لإنشاء تقرير النتائج...'
                : "Click 'Draft Chapter 4 (AI)' or 'Instant APA Summary' to generate your APA 7th edition results section..."
            }
            className={`mt-3 w-full rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed text-slate-900 placeholder-slate-400 focus:border-[#1f6feb] focus:outline-none dark:border-[#30363d] dark:bg-[#090d13] dark:text-[#e6edf3] dark:placeholder-[#6e7681] ${
              isOutputAR ? 'font-ar text-right' : ''
            }`}
          />
        </div>
      </div>
    </div>
  );
};
