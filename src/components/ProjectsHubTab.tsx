import React, { useRef, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  ClipboardList,
  Code2,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  Pin,
  Plus,
  Printer,
  Trash2,
  Upload,
} from 'lucide-react';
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
  buildOfflineApaReport,
  downloadBlob,
  exportAuditLogXlsx,
  exportDataCodingCleaningXlsx,
  exportDatasetFile,
  exportMethodologyDocx,
  exportReportToDocx,
} from '../utils/datasetHelpers';

interface ProjectsHubTabProps {
  projects: ResearchProjectMeta[];
  activeProject: ResearchProjectMeta;
  columns: DataColumn[];
  rows: DataRow[];
  auditResults: AuditResultRow[];
  reliability: ReliabilitySummary | null;
  auditLog: AuditLogEntry[];
  pinnedAnalyses: PinnedAnalysisResult[];
  uiLang?: OutputLang;
  outputLang: OutputLang;
  canEditData?: boolean;
  canExportData?: boolean;
  researcherName: string;
  onSelectProject: (id: string) => void;
  onCreateProject: (title: string, domain: string, studyDesign: string) => void;
  onDeleteProject: (id: string) => void;
  onUpdateProject: (patch: Partial<ResearchProjectMeta>) => void;
  onRemovePinnedAnalysis: (id: string) => void;
  onExportBackupJson: () => void;
  onRestoreBackupJson: (file: File) => void;
  onPrintResultsPdf: (reportText: string) => void;
  onOpenAnalysisLab: () => void;
  onOpenDataGrid: () => void;
  onNotify: (msg: string, type?: 'info' | 'success' | 'warning' | 'error') => void;
}

const DOMAIN_OPTIONS = [
  { value: 'Medical & Health Sciences', en: 'Medical & Health Sciences', ar: 'العلوم الطبية والصحية' },
  { value: 'Nursing & Clinical Care', en: 'Nursing & Clinical Care', ar: 'التمريض والرعاية السريرية' },
  { value: 'Public Health & Epidemiology', en: 'Public Health & Epidemiology', ar: 'الصحة العامة والوبائيات' },
  { value: 'Psychology & Behavioral Sciences', en: 'Psychology & Behavioral Sciences', ar: 'علم النفس والعلوم السلوكية' },
  { value: 'Education & Curriculum', en: 'Education & Curriculum', ar: 'التربية والمناهج التعليمية' },
  { value: 'Social & Economic Sciences', en: 'Social & Economic Sciences', ar: 'العلوم الاجتماعية والاقتصادية' },
];

const DESIGN_OPTIONS = [
  { value: 'Cross-Sectional Study', en: 'Cross-Sectional Study', ar: 'دراسة مقطعية (Cross-Sectional)' },
  { value: 'Quasi-Experimental Pre-Post', en: 'Quasi-Experimental Pre-Post', ar: 'شبه تجريبية (قبلي - بعدي)' },
  { value: 'Randomized Controlled Trial (RCT)', en: 'Randomized Controlled Trial (RCT)', ar: 'تجربة سريرية عشوائية (RCT)' },
  { value: 'Cohort / Longitudinal Study', en: 'Cohort / Longitudinal Study', ar: 'دراسة أترابية / طولية' },
  { value: 'Case-Control Study', en: 'Case-Control Study', ar: 'دراسة الحالات والشواهد' },
  { value: 'Descriptive Correlational Survey', en: 'Descriptive Correlational Survey', ar: 'مسحية وصفية ارتباطية' },
];

export const ProjectsHubTab: React.FC<ProjectsHubTabProps> = ({
  projects,
  activeProject,
  columns,
  rows,
  auditResults,
  reliability,
  auditLog,
  pinnedAnalyses,
  uiLang,
  outputLang,
  canEditData = true,
  canExportData = true,
  researcherName,
  onSelectProject,
  onCreateProject,
  onDeleteProject,
  onUpdateProject,
  onRemovePinnedAnalysis,
  onExportBackupJson,
  onRestoreBackupJson,
  onPrintResultsPdf,
  onOpenAnalysisLab,
  onOpenDataGrid,
  onNotify,
}) => {
  const isAR = (uiLang ?? outputLang) === 'AR';
  const isOutputAR = outputLang === 'AR';
  const backupInputRef = useRef<HTMLInputElement>(null);
  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDomain, setNewDomain] = useState(DOMAIN_OPTIONS[0].value);
  const [newDesign, setNewDesign] = useState(DESIGN_OPTIONS[0].value);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditData) {
      onNotify(isAR ? 'لا تملك صلاحية إنشاء مشاريع.' : 'Read-only access: cannot create projects.', 'error');
      return;
    }
    const clean = newTitle.trim();
    if (!clean) {
      onNotify(isAR ? 'أدخل عنوان المشروع الجديد.' : 'Enter a title for the new project.', 'warning');
      return;
    }
    onCreateProject(clean, newDomain, newDesign);
    setNewTitle('');
    setCreating(false);
  };

  const buildDeliverableReport = () =>
    buildOfflineApaReport(
      isOutputAR ? `الفصل الرابع: النتائج — ${activeProject.title}` : `Chapter 4: Results — ${activeProject.title}`,
      '',
      outputLang,
      columns,
      rows,
      auditResults,
      reliability,
      pinnedAnalyses,
      activeProject
    );

  const requireExport = () => {
    if (canExportData) return true;
    onNotify(
      isAR ? 'لا تملك صلاحية تصدير الملفات في هذا الحساب.' : 'Export permission is disabled for this role.',
      'error'
    );
    return false;
  };

  const handleExportResultsWord = async () => {
    if (!requireExport()) return;
    if (!rows.length && !pinnedAnalyses.length) {
      onNotify(
        isAR ? 'حمّل بيانات أو ثبت تحليلاً واحداً على الأقل قبل تصدير الفصل.' : 'Load a dataset or pin an analysis first.',
        'warning'
      );
      return;
    }
    await exportReportToDocx(buildDeliverableReport(), outputLang, 'Results_Chapter');
    onNotify(isAR ? 'تم تنزيل ملف Results_Chapter.docx.' : 'Exported Results_Chapter.docx.', 'success');
  };

  const handleExportMethodology = async () => {
    if (!requireExport()) return;
    await exportMethodologyDocx(activeProject, auditLog, pinnedAnalyses, columns, rows, outputLang);
    onNotify(isAR ? 'تم تنزيل ملف Analysis_Methodology.docx.' : 'Exported Analysis_Methodology.docx.', 'success');
  };

  const handleExportCleaningXlsx = () => {
    if (!requireExport()) return;
    if (!columns.length) {
      onNotify(isAR ? 'لا توجد متغيرات في مساحة العمل.' : 'No dataset variables loaded.', 'warning');
      return;
    }
    exportDataCodingCleaningXlsx(columns, rows, auditLog);
    onNotify(isAR ? 'تم تنزيل ملف Data_Coding_Cleaning.xlsx.' : 'Exported Data_Coding_Cleaning.xlsx.', 'success');
  };

  const handleExportAuditXlsx = () => {
    if (!requireExport()) return;
    exportAuditLogXlsx(activeProject, auditLog);
    onNotify(isAR ? 'تم تنزيل ملف Project_Audit_Log.xlsx.' : 'Exported Project_Audit_Log.xlsx.', 'success');
  };

  const handleExportSav = () => {
    if (!requireExport()) return;
    if (!rows.length || !columns.length) {
      onNotify(isAR ? 'حمّل بيانات قبل التصدير إلى SPSS.' : 'Load a dataset before exporting .sav.', 'warning');
      return;
    }
    exportDatasetFile('sav', columns, rows, 'Final_Analysis');
    onNotify(isAR ? 'تم تصدير Final_Analysis.sav.' : 'Exported Final_Analysis.sav.', 'success');
  };

  const handleExportSps = () => {
    if (!requireExport()) return;
    const numCols = columns.filter((c) => c.type === 'numeric' && c.name !== 'ID').map((c) => c.name);
    const strCols = columns.filter((c) => c.type === 'string').map((c) => c.name);
    const lines = [
      '* =========================================================================.',
      `* Alfaed State lab — Project Syntax: ${activeProject.title}`,
      `* Researcher: ${researcherName} | Dataset Version: v1.${activeProject.datasetVersion}`,
      '* =========================================================================.',
      '',
      'DATASET ACTIVATE DataSet1.',
      '',
    ];
    columns.forEach((c) => {
      if (c.label) lines.push(`VARIABLE LABELS ${c.name} '${c.label.replace(/'/g, "''")}'.`);
      if (c.measure) {
        const lvl = c.measure === 'scale' ? 'SCALE' : c.measure === 'ordinal' ? 'ORDINAL' : 'NOMINAL';
        lines.push(`VARIABLE LEVEL ${c.name} (${lvl}).`);
      }
    });
    lines.push('');
    if (strCols.length) {
      lines.push(`FREQUENCIES VARIABLES=${strCols.join(' ')}\n  /ORDER=ANALYSIS.\n`);
    }
    if (numCols.length) {
      lines.push(
        `DESCRIPTIVES VARIABLES=${numCols.join(' ')}\n  /STATISTICS=MEAN STDDEV MIN MAX.\n`
      );
      lines.push(
        `EXAMINE VARIABLES=${numCols.slice(0, 10).join(' ')}\n  /PLOT NPPLOT\n  /STATISTICS DESCRIPTIVES.\n`
      );
    }
    const stamp = new Date().toISOString().slice(0, 10);
    downloadBlob(new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' }), `Analysis_Syntax_${stamp}.sps`);
    onNotify(isAR ? 'تم تنزيل ملف Analysis_Syntax.sps.' : 'Exported Analysis_Syntax.sps.', 'success');
  };

  const handleExportPdf = () => {
    if (!requireExport()) return;
    if (!rows.length && !pinnedAnalyses.length) {
      onNotify(
        isAR ? 'حمّل بيانات أو ثبت نتائج قبل طباعة التقرير النهائي.' : 'Load dataset or pin analyses before exporting PDF.',
        'warning'
      );
      return;
    }
    onPrintResultsPdf(buildDeliverableReport());
  };

  const inputCls =
    'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-[#1f6feb] focus:outline-none dark:border-[#30363d] dark:bg-[#0d1117] dark:text-[#f0f6fc] dark:placeholder-[#6e7681]';
  const labelCls = 'mb-1 block text-xs font-semibold text-slate-600 dark:text-[#8b949e]';

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-600 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-400">
            <FolderKanban className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-[#f0f6fc]">
              {isAR
                ? 'مركز المشاريع البحثية، سجل المراجعة والتسليم'
                : 'Research Project Hub, Audit Log & Deliverables'}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-[#8b949e]">
              {isAR
                ? 'إدارة المشاريع الأكاديمية والطبية، توثيق الأهداف والفرضيات، تتبع نسخ البيانات، وتصدير حزمة التسليم النهائية (7 ملفات).'
                : 'Manage academic & medical research projects, document objectives and hypotheses, track dataset versions, and export the complete 7-file deliverables bundle.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={backupInputRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) onRestoreBackupJson(f);
            }}
          />
          <button
            type="button"
            onClick={() => {
              if (!canEditData) {
                onNotify(
                  isAR ? 'لا تملك صلاحية إنشاء مشاريع.' : 'Read-only access: cannot create projects.',
                  'error'
                );
                return;
              }
              setCreating((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1f6feb] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1a5fd0] cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            {isAR ? 'مشروع جديد' : 'New Project'}
          </button>
          <button
            type="button"
            onClick={() => {
              if (requireExport()) onExportBackupJson();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#30363d] dark:bg-[#1c2128] dark:text-[#f0f6fc] dark:hover:bg-[#21262d] cursor-pointer whitespace-nowrap"
          >
            <Archive className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            {isAR ? 'نسخ احتياطي (.json)' : 'Backup (.json)'}
          </button>
          <button
            type="button"
            onClick={() => {
              if (!canEditData) {
                onNotify(
                  isAR ? 'لا تملك صلاحية استعادة المشاريع.' : 'Read-only access: cannot restore projects.',
                  'error'
                );
                return;
              }
              backupInputRef.current?.click();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#30363d] dark:bg-[#1c2128] dark:text-[#f0f6fc] dark:hover:bg-[#21262d] cursor-pointer whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
            {isAR ? 'استعادة نسخة' : 'Restore (.json)'}
          </button>
        </div>
      </div>

      {/* Create Project Panel */}
      {creating && (
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 dark:border-indigo-500/35 dark:bg-indigo-500/10"
        >
          <div className="mb-3 text-sm font-semibold text-slate-900 dark:text-[#f0f6fc]">
            {isAR ? 'إنشاء مشروع بحثي جديد' : 'Create New Research Project'}
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div>
              <label className={labelCls}>{isAR ? 'عنوان الدراسة' : 'Project Title'}</label>
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder={isAR ? 'مثال: أثر التدخل السريري على مرضى السكري' : 'e.g., Clinical Outcomes in Diabetes Care'}
                className={inputCls}
                autoFocus
              />
            </div>
            <div>
              <label className={labelCls}>{isAR ? 'التخصص البحثي' : 'Research Domain'}</label>
              <select value={newDomain} onChange={(e) => setNewDomain(e.target.value)} className={inputCls}>
                {DOMAIN_OPTIONS.map((d) => (
                  <option key={d.value} value={d.value}>
                    {isAR ? d.ar : d.en}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>{isAR ? 'تصميم الدراسة' : 'Study Design'}</label>
              <select value={newDesign} onChange={(e) => setNewDesign(e.target.value)} className={inputCls}>
                {DESIGN_OPTIONS.map((d) => (
                  <option key={d.value} value={d.value}>
                    {isAR ? d.ar : d.en}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <button
              type="submit"
              className="rounded-lg bg-[#1a7f37] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#156d2e] dark:bg-[#238636] cursor-pointer"
            >
              {isAR ? 'حفظ وتفعيل المشروع' : 'Create & Activate Project'}
            </button>
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 dark:border-[#30363d] dark:bg-[#1c2128] dark:text-[#8b949e] cursor-pointer"
            >
              {isAR ? 'إلغاء' : 'Cancel'}
            </button>
          </div>
        </form>
      )}

      {/* Project Selector Strip + Quick KPI */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-[#30363d] dark:bg-[#161b22] dark:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-[#8b949e]">
              {isAR ? 'المشروع النشط:' : 'Active Project:'}
            </span>
            <select
              value={activeProject.id}
              onChange={(e) => onSelectProject(e.target.value)}
              className="min-w-[240px] rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-semibold text-slate-900 focus:border-[#1f6feb] focus:outline-none dark:border-[#30363d] dark:bg-[#0d1117] dark:text-[#f0f6fc]"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} (v1.{p.datasetVersion})
                </option>
              ))}
            </select>
            {projects.length > 1 && (
              <button
                type="button"
                onClick={() => onDeleteProject(activeProject.id)}
                title={isAR ? 'حذف المشروع الحالي' : 'Delete current project'}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-[#f85149]/35 dark:bg-[#f85149]/10 dark:text-[#ff7b72] cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {isAR ? 'حذف' : 'Delete'}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 font-mono font-semibold text-indigo-700 dark:border-indigo-500/35 dark:bg-indigo-500/15 dark:text-indigo-300">
              {isAR ? 'نسخة البيانات:' : 'Dataset'} v1.{activeProject.datasetVersion}
            </span>
            <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-slate-700 dark:border-[#30363d] dark:bg-[#0d1117] dark:text-[#8b949e]">
              {isAR ? 'السجلات:' : 'Audit Entries:'} {auditLog.length}
            </span>
            <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-mono text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300">
              {isAR ? 'الاختبارات المثبتة:' : 'Pinned Results:'} {pinnedAnalyses.length}
            </span>
          </div>
        </div>
      </div>

      {/* Main Split: Project Profile Form & 7-File Deliverables Bundle */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Project Details & Research Framework */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-[#30363d] dark:bg-[#161b22] dark:shadow-none lg:col-span-7 space-y-3.5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-[#21262d]">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-[#f0f6fc]">
              {isAR ? 'البيانات المرجعية ومنهجية البحث' : 'Study Metadata, Objectives & Hypotheses'}
            </h2>
            <span className="font-mono text-[11px] text-slate-400 dark:text-[#6e7681]">
              {isAR ? 'حفظ تلقائي محلياً' : 'Auto-saved locally'}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className={labelCls}>{isAR ? 'عنوان المشروع البحثي' : 'Project Title'}</label>
              <input
                type="text"
                value={activeProject.title}
                onChange={(e) => onUpdateProject({ title: e.target.value })}
                className={inputCls}
              />
            </div>

            <div>
              <label className={labelCls}>{isAR ? 'التخصص / المجال' : 'Discipline / Domain'}</label>
              <select
                value={activeProject.domain}
                onChange={(e) => onUpdateProject({ domain: e.target.value })}
                className={inputCls}
              >
                {DOMAIN_OPTIONS.map((d) => (
                  <option key={d.value} value={d.value}>
                    {isAR ? d.ar : d.en}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={labelCls}>{isAR ? 'تصميم الدراسة' : 'Study Design'}</label>
              <select
                value={activeProject.studyDesign}
                onChange={(e) => onUpdateProject({ studyDesign: e.target.value })}
                className={inputCls}
              >
                {DESIGN_OPTIONS.map((d) => (
                  <option key={d.value} value={d.value}>
                    {isAR ? d.ar : d.en}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className={labelCls}>
              {isAR ? 'أهداف وأسئلة البحث' : 'Research Objectives & Questions'}
            </label>
            <textarea
              rows={3}
              value={activeProject.researchQuestions}
              onChange={(e) => onUpdateProject({ researchQuestions: e.target.value })}
              placeholder={
                isAR
                  ? '1. تقييم مستويات القلق والرضا بين المجموعتين...\n2. فحص العلاقة الارتباطية بين العمر ومستوى الاستجابة...'
                  : '1. Evaluate baseline and post-intervention differences...\n2. Examine correlations between predictors and clinical outcomes...'
              }
              className={inputCls}
            />
          </div>

          <div>
            <label className={labelCls}>{isAR ? 'الفرضيات البحثية' : 'Study Hypotheses'}</label>
            <textarea
              rows={2}
              value={activeProject.hypotheses}
              onChange={(e) => onUpdateProject({ hypotheses: e.target.value })}
              placeholder={
                isAR
                  ? 'H1: توجد فروق ذات دلالة إحصائية عند مستوى (α = 0.05) بين المجموعة التجريبية والضابطة...'
                  : 'H1: Statistically significant difference exists between groups at α = 0.05...'
              }
              className={inputCls}
            />
          </div>

          <div>
            <label className={labelCls}>
              {isAR ? 'ملاحظات المنهجية ومعايير الاستبعاد' : 'Methodology & Exclusion Criteria Notes'}
            </label>
            <textarea
              rows={2}
              value={activeProject.methodologyNotes}
              onChange={(e) => onUpdateProject({ methodologyNotes: e.target.value })}
              placeholder={
                isAR
                  ? 'مثال: استبعاد الحالات غير المكتملة أكثر من 20% وتطبيق اختبارات الاعتدالية قبل التحليل الاستدلالي.'
                  : 'e.g., Cases missing >20% responses excluded; normality verified with Shapiro-Wilk and K-S.'
              }
              className={inputCls}
            />
          </div>
        </div>

        {/* 7-File Deliverables Bundle Center */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-[#30363d] dark:bg-[#161b22] dark:shadow-none lg:col-span-5 flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-[#21262d]">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-[#f0f6fc]">
                {isAR ? 'حزمة التسليم النهائية (7 ملفات)' : 'Final Deliverables Bundle (7 Files)'}
              </h2>
              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                {isAR ? 'جاهز للتصدير' : 'Ready to Export'}
              </span>
            </div>

            <div className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
              <button
                type="button"
                onClick={handleExportResultsWord}
                className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-start transition-colors hover:border-sky-300 hover:bg-sky-50/60 dark:border-[#30363d] dark:bg-[#0d1117] dark:hover:border-sky-500/40 cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <FileText className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-[#f0f6fc]">
                      Results_Chapter.docx
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-[#8b949e]">
                      {isAR ? 'فصل النتائج والجداول وفق APA 7' : 'APA 7th Results Chapter & Tables'}
                    </div>
                  </div>
                </div>
                <Download className="h-3.5 w-3.5 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={handleExportMethodology}
                className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-start transition-colors hover:border-indigo-300 hover:bg-indigo-50/60 dark:border-[#30363d] dark:bg-[#0d1117] dark:hover:border-indigo-500/40 cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <FileText className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-[#f0f6fc]">
                      Analysis_Methodology.docx
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-[#8b949e]">
                      {isAR ? 'المنهجية، القاموس وسجل الاختبارات' : 'Methodology, Dictionary & Tests'}
                    </div>
                  </div>
                </div>
                <Download className="h-3.5 w-3.5 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={handleExportCleaningXlsx}
                className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-start transition-colors hover:border-emerald-300 hover:bg-emerald-50/60 dark:border-[#30363d] dark:bg-[#0d1117] dark:hover:border-emerald-500/40 cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <FileSpreadsheet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-[#f0f6fc]">
                      Data_Coding_Cleaning.xlsx
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-[#8b949e]">
                      {isAR ? 'البيانات النظيفة + قاموس المتغيرات + الملخص' : 'Cleaned Data + Dictionary + Audit'}
                    </div>
                  </div>
                </div>
                <Download className="h-3.5 w-3.5 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={handleExportAuditXlsx}
                className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-start transition-colors hover:border-amber-300 hover:bg-amber-50/60 dark:border-[#30363d] dark:bg-[#0d1117] dark:hover:border-amber-500/40 cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <ClipboardList className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-[#f0f6fc]">
                      Project_Audit_Log.xlsx
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-[#8b949e]">
                      {isAR ? 'سجل التتبع الزمني وتغييرات النسخ' : 'Full Audit Trail & Version History'}
                    </div>
                  </div>
                </div>
                <Download className="h-3.5 w-3.5 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={handleExportSav}
                className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-start transition-colors hover:border-cyan-300 hover:bg-cyan-50/60 dark:border-[#30363d] dark:bg-[#0d1117] dark:hover:border-cyan-500/40 cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <Database className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-[#f0f6fc]">
                      Final_Analysis.sav
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-[#8b949e]">
                      {isAR ? 'ملف بيانات SPSS النظامي (.sav)' : 'Binary SPSS System File (.sav)'}
                    </div>
                  </div>
                </div>
                <Download className="h-3.5 w-3.5 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={handleExportSps}
                className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-start transition-colors hover:border-violet-300 hover:bg-violet-50/60 dark:border-[#30363d] dark:bg-[#0d1117] dark:hover:border-violet-500/40 cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <Code2 className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-[#f0f6fc]">
                      Analysis_Syntax.sps
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-[#8b949e]">
                      {isAR ? 'ملف أوامر SPSS قابل لإعادة التشغيل' : 'Reproducible SPSS Syntax Script'}
                    </div>
                  </div>
                </div>
                <Download className="h-3.5 w-3.5 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={handleExportPdf}
                className="flex items-center justify-between rounded-lg border border-rose-200 bg-rose-50/60 px-3.5 py-2.5 text-start transition-colors hover:bg-rose-100/70 dark:border-rose-500/35 dark:bg-rose-500/10 dark:hover:bg-rose-500/20 cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <Printer className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-[#f0f6fc]">
                      Results_Final.pdf
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-[#8b949e]">
                      {isAR ? 'طباعة وحفظ PDF منسق بالعربية/الإنجليزية' : 'Print / Save Formatted Academic PDF'}
                    </div>
                  </div>
                </div>
                <Download className="h-3.5 w-3.5 text-rose-500" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3 dark:border-[#21262d]">
            <button
              type="button"
              onClick={onOpenDataGrid}
              className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#30363d] dark:bg-[#1c2128] dark:text-[#f0f6fc] cursor-pointer"
            >
              {isAR ? 'فتح جدول البيانات' : 'Open Data Grid'}
            </button>
            <button
              type="button"
              onClick={onOpenAnalysisLab}
              className="flex-1 rounded-lg bg-[#1f6feb] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1a5fd0] cursor-pointer"
            >
              {isAR ? 'مختبر التحليل الإحصائي' : 'Open Analysis Lab'}
            </button>
          </div>
        </div>
      </div>

      {/* Pinned Analyses & Audit Log */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Pinned Inferential Results */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-[#30363d] dark:bg-[#161b22] dark:shadow-none lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-[#21262d]">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-[#f0f6fc]">
              <Pin className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              {isAR ? 'الاختبارات المثبتة في التقرير' : 'Pinned Statistical Results'}
            </h2>
            <span className="font-mono text-xs text-slate-500 dark:text-[#8b949e]">
              {pinnedAnalyses.length}
            </span>
          </div>

          {!pinnedAnalyses.length ? (
            <div className="py-8 text-center text-xs text-slate-500 dark:text-[#8b949e]">
              {isAR
                ? 'قم بتشغيل أي اختبار في "مختبر التحليل الإحصائي" واضغط تثبيت ليظهر هنا وفي ملفات التسليم.'
                : 'Run any test in Statistical Analysis Lab and click Pin to embed results here and in final deliverables.'}
            </div>
          ) : (
            <div className="mt-3 max-h-[300px] space-y-2.5 overflow-y-auto">
              {pinnedAnalyses.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-[#30363d] dark:bg-[#0d1117]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-[#f0f6fc]">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                        {item.title}
                      </div>
                      <div className="mt-0.5 text-[11px] font-mono text-slate-500 dark:text-[#8b949e]">
                        {item.testFamily} · {item.datasetVersion}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemovePinnedAnalysis(item.id)}
                      className="text-slate-400 hover:text-rose-600 dark:text-[#6e7681] dark:hover:text-[#ff7b72] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-700 dark:text-[#c9d1d9]">
                    {item.summaryText}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Audit Trail */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-[#30363d] dark:bg-[#161b22] dark:shadow-none lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-[#21262d]">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-[#f0f6fc]">
              <ClipboardList className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              {isAR ? 'سجل المراجعة والعمليات الإحصائية' : 'Dataset Audit & Process Trail'}
            </h2>
            <span className="font-mono text-xs text-slate-500 dark:text-[#8b949e]">
              {isAR ? 'الأحدث أولاً' : 'Latest First'}
            </span>
          </div>

          <div className="mt-3 max-h-[300px] overflow-auto rounded-lg border border-slate-200 bg-white dark:border-[#30363d] dark:bg-[#0d1117]">
            <table className="w-full border-collapse text-start text-xs">
              <thead className="sticky top-0 bg-slate-100 dark:bg-[#1c2128]">
                <tr>
                  <th className="border-b border-slate-200 px-3 py-2 text-start font-semibold text-slate-800 dark:border-[#30363d] dark:text-[#f0f6fc]">
                    {isAR ? 'الوقت' : 'Time'}
                  </th>
                  <th className="border-b border-slate-200 px-3 py-2 text-start font-semibold text-slate-800 dark:border-[#30363d] dark:text-[#f0f6fc]">
                    {isAR ? 'النسخة' : 'Ver'}
                  </th>
                  <th className="border-b border-slate-200 px-3 py-2 text-start font-semibold text-slate-800 dark:border-[#30363d] dark:text-[#f0f6fc]">
                    {isAR ? 'الإجراء' : 'Action'}
                  </th>
                  <th className="border-b border-slate-200 px-3 py-2 text-start font-semibold text-slate-800 dark:border-[#30363d] dark:text-[#f0f6fc]">
                    {isAR ? 'التفاصيل' : 'Details'}
                  </th>
                  <th className="border-b border-slate-200 px-3 py-2 text-end font-semibold text-slate-800 dark:border-[#30363d] dark:text-[#f0f6fc]">
                    N
                  </th>
                </tr>
              </thead>
              <tbody>
                {!auditLog.length ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500 dark:text-[#8b949e]">
                      {isAR
                        ? 'سيتم تسجيل كل استيراد أو تنظيف أو استبعاد أو تحليل إحصائي تلقائياً هنا.'
                        : 'Every data import, cleaning, exclusion, recoding, and test execution is logged here automatically.'}
                    </td>
                  </tr>
                ) : (
                  auditLog.map((entry) => (
                    <tr
                      key={entry.id}
                      className="border-b border-slate-100 hover:bg-slate-50 dark:border-[#21262d] dark:hover:bg-[#161b22]"
                    >
                      <td dir="ltr" className="px-3 py-2 font-mono text-[11px] text-slate-500 whitespace-nowrap dark:text-[#8b949e]">
                        {entry.timestamp.slice(0, 16).replace('T', ' ')}
                      </td>
                      <td dir="ltr" className="px-3 py-2 font-mono text-[11px] font-semibold text-indigo-700 dark:text-indigo-400">
                        {entry.datasetVersion}
                      </td>
                      <td className="px-3 py-2 font-semibold text-slate-900 whitespace-nowrap dark:text-[#f0f6fc]">
                        {entry.action}
                      </td>
                      <td className="px-3 py-2 text-slate-600 dark:text-[#8b949e]">
                        {entry.details}
                      </td>
                      <td className="px-3 py-2 text-end font-mono tabular-nums text-slate-700 dark:text-[#f0f6fc]">
                        {entry.rowsCount}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
