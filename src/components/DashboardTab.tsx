import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  CheckSquare,
  Code2,
  Database,
  FolderKanban,
  Layers,
  Lock,
  Pin,
  ShieldCheck,
  Sparkles,
  Table2,
  Users,
  Wand2,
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
  TabId,
  UserPermissions,
  UserRole,
} from '../types/research';
import { calcMeanSD, formatPValue, shapiroWilkTest } from '../utils/statsMath';
import { UserAvatar } from './UserAvatar';

interface DashboardTabProps {
  uiLang: OutputLang;
  outputLang: OutputLang;
  activeProject: ResearchProjectMeta;
  projects?: ResearchProjectMeta[];
  columns: DataColumn[];
  rows: DataRow[];
  auditResults: AuditResultRow[];
  reliability: ReliabilitySummary | null;
  auditLog: AuditLogEntry[];
  pinnedAnalyses: PinnedAnalysisResult[];
  researcherName: string;
  avatar?: string;
  avatarColor?: string;
  userRole: UserRole;
  permissions: UserPermissions;
  onNavigateTab: (tab: TabId) => void;
  onSelectProject?: (id: string) => void;
  onLoadSample: () => void;
}

export const DashboardTab: React.FC<DashboardTabProps> = ({
  uiLang,
  outputLang,
  activeProject,
  projects,
  columns,
  rows,
  auditResults,
  reliability,
  auditLog,
  pinnedAnalyses,
  researcherName,
  avatar,
  avatarColor,
  userRole,
  permissions,
  onNavigateTab,
  onSelectProject,
  onLoadSample,
}) => {
  const isAR = uiLang === 'AR';
  const ArrowIcon = isAR ? ArrowLeft : ArrowRight;

  const numericCols = useMemo(
    () => columns.filter((c) => c.type === 'numeric' && c.name !== 'ID'),
    [columns]
  );
  const categoricalCols = useMemo(
    () => columns.filter((c) => c.type === 'string' && c.name !== 'ID'),
    [columns]
  );

  const [selectedVar, setSelectedVar] = useState<string>('');
  const [hoveredBin, setHoveredBin] = useState<number | null>(null);

  const activeNumericVar = useMemo(() => {
    if (selectedVar && numericCols.some((c) => c.name === selectedVar)) return selectedVar;
    return numericCols[0]?.name || '';
  }, [selectedVar, numericCols]);

  const completenessPct = useMemo(() => {
    const total = rows.length * columns.length;
    if (!total) return 0;
    let filled = 0;
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      for (let c = 0; c < columns.length; c++) {
        const val = row[columns[c].name];
        if (val !== null && val !== undefined && String(val).trim() !== '') filled++;
      }
    }
    return Number(((filled / total) * 100).toFixed(1));
  }, [rows, columns]);

  const normalityBreakdown = useMemo(() => {
    const parametric = auditResults.filter((a) => a.classification === 'Parametric (Normal)').length;
    const nonParametric = auditResults.filter(
      (a) => a.classification === 'Non-Parametric (Non-Normal)'
    ).length;
    const auditedNames = new Set(auditResults.map((a) => a.name));
    const unauditedNumeric = numericCols.filter((c) => !auditedNames.has(c.name)).length;
    return { parametric, nonParametric, unauditedNumeric };
  }, [auditResults, numericCols]);

  // Interactive distribution explorer data for selected numeric variable
  const distribution = useMemo(() => {
    if (!activeNumericVar || !rows.length) return null;
    const vals: number[] = [];
    for (const r of rows) {
      const v = r[activeNumericVar];
      if (v !== '' && v !== null && v !== undefined && !isNaN(Number(v))) {
        vals.push(Number(v));
      }
    }
    if (vals.length < 2) return null;
    const stats = calcMeanSD(vals);
    const sw = shapiroWilkTest(vals);
    const min = stats.min;
    const max = stats.max;
    const span = max - min || 1;
    const binCount = Math.min(10, Math.max(5, Math.ceil(Math.sqrt(vals.length))));
    const binWidth = span / binCount;
    const bins = Array.from({ length: binCount }, (_, idx) => ({
      idx,
      from: min + idx * binWidth,
      to: min + (idx + 1) * binWidth,
      count: 0,
    }));
    for (const x of vals) {
      const rawIdx = Math.floor((x - min) / binWidth);
      const bIdx = Math.min(binCount - 1, Math.max(0, rawIdx));
      bins[bIdx].count++;
    }
    const maxCount = Math.max(1, ...bins.map((b) => b.count));
    return {
      varName: activeNumericVar,
      n: vals.length,
      stats,
      sw,
      bins,
      maxCount,
    };
  }, [activeNumericVar, rows]);

  const pipelineSteps: {
    step: string;
    tab: TabId;
    title: string;
    meta: string;
    done: boolean;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      step: '01',
      tab: 'projects',
      title: isAR ? 'تصميم الدراسة' : 'Study Setup',
      meta: activeProject.studyDesign,
      done: Boolean(activeProject.title.trim()),
      icon: FolderKanban,
    },
    {
      step: '02',
      tab: 'grid',
      title: isAR ? 'جدول البيانات' : 'Data Grid',
      meta: rows.length
        ? `${rows.length} × ${columns.length}`
        : isAR
          ? 'بانتظار الاستيراد'
          : 'Awaiting import',
      done: rows.length > 0,
      icon: Table2,
    },
    {
      step: '03',
      tab: 'audit',
      title: isAR ? 'التدقيق والاعتدالية' : 'Audit & Normality',
      meta: auditResults.length
        ? isAR
          ? `${auditResults.length} متغير مفحوص`
          : `${auditResults.length} audited`
        : isAR
          ? 'غير مفحوص بعد'
          : 'Pending audit',
      done: auditResults.length > 0,
      icon: CheckSquare,
    },
    {
      step: '04',
      tab: 'analysis',
      title: isAR ? 'الثبات والتحليل' : 'Reliability & Tests',
      meta:
        reliability || pinnedAnalyses.length
          ? `${reliability ? `α=${reliability.alpha.toFixed(2)} · ` : ''}${pinnedAnalyses.length} ${isAR ? 'مثبتة' : 'pinned'}`
          : isAR
            ? 'جاهز للتشغيل'
            : 'Ready to run',
      done: Boolean(reliability) || pinnedAnalyses.length > 0,
      icon: Activity,
    },
    {
      step: '05',
      tab: 'apa',
      title: isAR ? 'SPSS و APA 7' : 'SPSS & APA 7th',
      meta: isAR
        ? `المخرجات: ${outputLang === 'AR' ? 'العربية' : 'EN'}`
        : `Outputs: ${outputLang}`,
      done: pinnedAnalyses.length > 0,
      icon: BookOpen,
    },
  ];

  const completedStages = pipelineSteps.filter((s) => s.done).length;

  return (
    <div className="space-y-5">
      {/* Executive Welcome & Context Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex items-start gap-3.5">
          <UserAvatar
            name={researcherName}
            avatar={avatar}
            avatarColor={avatarColor}
            role={userRole}
            size="lg"
            showOwnerBadge
          />
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-blue-700 dark:text-blue-400">
              <Layers className="h-3.5 w-3.5" />
              <span>
                {isAR ? 'لوحة القيادة الإحصائية التفاعلية' : 'INTERACTIVE STATISTICAL WORKBENCH'}
              </span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                {isAR ? 'الواجهة:' : 'UI:'} {uiLang} · {isAR ? 'المخرجات:' : 'Outputs:'} {outputLang}
              </span>
            </div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50 sm:text-2xl">
              {isAR ? `مرحباً، ${researcherName}` : `Welcome, ${researcherName}`}
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              {projects && projects.length > 1 && onSelectProject ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span>{isAR ? 'المشروع النشط:' : 'Active Project:'}</span>
                  <select
                    value={activeProject.id}
                    onChange={(e) => onSelectProject(e.target.value)}
                    aria-label={isAR ? 'تبديل المشروع النشط' : 'Switch active project'}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-semibold text-slate-800 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title} ({p.domain})
                      </option>
                    ))}
                  </select>
                  <span className="font-mono text-[11px] text-slate-400">
                    v1.{activeProject.datasetVersion}
                  </span>
                </div>
              ) : (
                <span>
                  {isAR
                    ? `المشروع النشط: ${activeProject.title} (${activeProject.domain}) — نسخة البيانات v1.${activeProject.datasetVersion}`
                    : `Active Project: ${activeProject.title} (${activeProject.domain}) — Dataset v1.${activeProject.datasetVersion}`}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!rows.length && permissions.canEditData && (
            <button
              type="button"
              onClick={onLoadSample}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {isAR ? 'تحميل دراسة تجريبية (N=120)' : 'Load Demo Study (N=120)'}
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigateTab('audit')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
          >
            <Wand2 className="h-3.5 w-3.5" />
            {isAR ? 'التحسين والتدقيق التلقائي' : 'Smart Auto-Optimize'}
          </button>
          {(permissions.canManageUsers || userRole === 'owner') && (
            <button
              type="button"
              onClick={() => onNavigateTab('admin')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 cursor-pointer"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              {isAR ? 'إدارة البرنامج والمستخدمين' : 'Program Manager'}
            </button>
          )}
        </div>
      </div>

      {/* Interactive 5-Stage Pipeline Stepper */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {isAR ? 'مسار العمل البحثي التفاعلي (5 مراحل)' : 'Interactive Research Pipeline (5 Stages)'}
          </h2>
          <span className="font-mono text-xs font-semibold tabular-nums text-blue-700 dark:text-blue-400">
            {completedStages} / 5 {isAR ? 'مكتمل' : 'Completed'}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          {pipelineSteps.map((st) => {
            const Icon = st.icon;
            return (
              <button
                key={st.step}
                type="button"
                onClick={() => onNavigateTab(st.tab)}
                className={`group flex flex-col justify-between rounded-lg border p-3 text-start transition-colors cursor-pointer ${
                  st.done
                    ? 'border-emerald-200 bg-emerald-50/45 hover:border-emerald-300 dark:border-emerald-500/30 dark:bg-emerald-950/20 dark:hover:border-emerald-500/50'
                    : 'border-slate-200 bg-slate-50/70 hover:border-blue-300 hover:bg-blue-50/40 dark:border-slate-800 dark:bg-slate-900/60 dark:hover:border-blue-500/40'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`flex h-7 w-7 items-center justify-center rounded-md ${
                      st.done
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 text-slate-600 group-hover:bg-blue-700 group-hover:text-white dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {st.done ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Icon className="h-3.5 w-3.5" />}
                  </span>
                  <span className="font-mono text-[11px] font-bold text-slate-400 dark:text-slate-500">
                    {st.step}
                  </span>
                </div>
                <div className="mt-2.5">
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {st.title}
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                    {st.meta}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{isAR ? 'حجم العينة والاكتمال' : 'Sample Cases & Completeness'}</span>
            <Database className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
              {rows.length.toLocaleString()}
            </span>
            <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              {completenessPct}% {isAR ? 'مكتمل' : 'complete'}
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-full bg-blue-600 transition-all duration-300"
              style={{ width: `${Math.min(100, completenessPct)}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{isAR ? 'هيكل المتغيرات' : 'Variables Structure'}</span>
            <Table2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
              {columns.length}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {isAR
                ? `${numericCols.length} كمي · ${categoricalCols.length} فئوي`
                : `${numericCols.length} numeric · ${categoricalCols.length} categorical`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('grid')}
            className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline dark:text-blue-400 cursor-pointer"
          >
            <span>{isAR ? 'إدارة قاموس المتغيرات' : 'Open Variable Dictionary'}</span>
            <ArrowIcon className="h-3 w-3" />
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{isAR ? 'اختبار الاعتدالية (Shapiro-Wilk)' : 'Normality Split (Shapiro-Wilk)'}</span>
            <CheckSquare className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-3 font-mono tabular-nums">
            <span className="text-2xl font-bold text-emerald-700 dark:text-emerald-400">
              {normalityBreakdown.parametric}
              <span className="ms-1 text-[11px] font-sans font-medium text-slate-500">
                {isAR ? 'معلمي' : 'Param'}
              </span>
            </span>
            <span className="text-lg font-bold text-amber-600 dark:text-amber-400">
              {normalityBreakdown.nonParametric}
              <span className="ms-1 text-[11px] font-sans font-medium text-slate-500">
                {isAR ? 'لامعلمي' : 'Non-P'}
              </span>
            </span>
          </div>
          <div className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
            {normalityBreakdown.unauditedNumeric > 0
              ? isAR
                ? `${normalityBreakdown.unauditedNumeric} متغيرات بانتظار الفحص`
                : `${normalityBreakdown.unauditedNumeric} numeric vars awaiting audit`
              : isAR
                ? 'تم تصنيف جميع المتغيرات الرقمية'
                : 'All numeric variables classified'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{isAR ? 'الثبات والنتائج المثبتة' : 'Reliability & Pinned Tests'}</span>
            <BarChart3 className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-3 font-mono tabular-nums">
            <span className="text-2xl font-bold text-slate-900 dark:text-slate-50">
              {reliability ? `α=${reliability.alpha.toFixed(2)}` : 'α=—'}
            </span>
            <span className="text-xs font-semibold text-blue-700 dark:text-blue-400">
              {pinnedAnalyses.length} {isAR ? 'مثبت' : 'pinned'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('reliability')}
            className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline dark:text-blue-400 cursor-pointer"
          >
            <span>{isAR ? 'فحص الاتساق الداخلي' : 'Run Reliability Analysis'}</span>
            <ArrowIcon className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Main Split: Interactive Distribution Explorer + Quick Actions / Variable Composition */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Interactive Variable Distribution Explorer */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {isAR ? 'مستكشف التوزيع التفاعلي للمتغيرات' : 'Interactive Variable Distribution Explorer'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isAR
                  ? 'اختر أي متغير رقمي لمعاينة المدرج التكراري واختبار الاعتدالية لحظياً.'
                  : 'Select any numeric variable to inspect live histogram bins and Shapiro-Wilk normality.'}
              </p>
            </div>

            {numericCols.length > 0 && (
              <select
                dir="ltr"
                value={activeNumericVar}
                onChange={(e) => {
                  setSelectedVar(e.target.value);
                  setHoveredBin(null);
                }}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-xs font-semibold text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                {numericCols.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          {!distribution ? (
            <div className="flex flex-col items-center justify-center gap-3 py-14 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                <BarChart3 className="h-6 w-6" />
              </div>
              <div className="max-w-sm space-y-1">
                <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  {isAR ? 'لا توجد بيانات محملة بعد' : 'No Dataset Loaded Yet'}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isAR
                    ? 'استورد ملف Excel / CSV / SPSS أو حمّل الدراسة التجريبية (N=120) لتفعيل الرسوم التفاعلية.'
                    : 'Import an Excel, CSV, or SPSS (.sav) file or load the demo N=120 study to explore live distributions.'}
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                {permissions.canEditData && (
                  <button
                    type="button"
                    onClick={onLoadSample}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {isAR ? 'تحميل دراسة تجريبية (N=120)' : 'Load Demo Study'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNavigateTab('grid')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                >
                  <Table2 className="h-3.5 w-3.5" />
                  {isAR ? 'استيراد من جدول البيانات' : 'Import in Data Grid'}
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              {/* Interactive SVG Histogram */}
              <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span dir="ltr" className="font-mono font-bold text-slate-800 dark:text-slate-200">
                    {distribution.varName} (n = {distribution.n})
                  </span>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {hoveredBin !== null && distribution.bins[hoveredBin]
                      ? `[${distribution.bins[hoveredBin].from.toFixed(1)}, ${distribution.bins[hoveredBin].to.toFixed(1)}] → ${distribution.bins[hoveredBin].count} (${((distribution.bins[hoveredBin].count / distribution.n) * 100).toFixed(1)}%)`
                      : isAR
                        ? 'مرّر فوق الأعمدة لعرض التفاصيل'
                        : 'Hover bars for frequency breakdown'}
                  </span>
                </div>

                <svg
                  viewBox="0 0 500 170"
                  className="h-44 w-full overflow-visible"
                  role="img"
                  aria-label={`Histogram for ${distribution.varName}`}
                >
                  {[0.25, 0.5, 0.75, 1].map((g) => {
                    const y = 140 - g * 120;
                    return (
                      <line
                        key={g}
                        x1="10"
                        x2="490"
                        y1={y}
                        y2={y}
                        stroke="currentColor"
                        strokeOpacity="0.08"
                        strokeDasharray="3 3"
                      />
                    );
                  })}
                  {distribution.bins.map((b, i) => {
                    const slotW = 480 / distribution.bins.length;
                    const barW = Math.max(10, slotW - 8);
                    const x = 10 + i * slotW + (slotW - barW) / 2;
                    const barH = (b.count / distribution.maxCount) * 116;
                    const y = 140 - barH;
                    const active = hoveredBin === i;
                    return (
                      <g
                        key={b.idx}
                        onMouseEnter={() => setHoveredBin(i)}
                        onMouseLeave={() => setHoveredBin(null)}
                        className="cursor-pointer"
                      >
                        <rect
                          x={x}
                          y={Math.max(16, y)}
                          width={barW}
                          height={Math.max(2, barH)}
                          rx="4"
                          className={`transition-colors ${
                            active
                              ? 'fill-blue-600 dark:fill-blue-400'
                              : 'fill-blue-700/80 dark:fill-blue-500/75'
                          }`}
                        />
                        <text
                          x={x + barW / 2}
                          y={Math.max(12, y - 4)}
                          textAnchor="middle"
                          className="fill-slate-600 font-mono text-[10px] dark:fill-slate-400"
                        >
                          {b.count > 0 ? b.count : ''}
                        </text>
                        <text
                          x={x + barW / 2}
                          y="157"
                          textAnchor="middle"
                          className="fill-slate-400 font-mono text-[9px] dark:fill-slate-500"
                        >
                          {b.from.toFixed(0)}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              {/* Live Stats Summary Strip */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Mean ± SD</div>
                  <div dir="ltr" className="font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {distribution.stats.mean.toFixed(2)} ± {distribution.stats.sd.toFixed(2)}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Median (IQR)</div>
                  <div dir="ltr" className="font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {distribution.stats.median.toFixed(2)} ({distribution.stats.iqr.toFixed(2)})
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Min – Max</div>
                  <div dir="ltr" className="font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {distribution.stats.min.toFixed(1)} – {distribution.stats.max.toFixed(1)}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Shapiro-Wilk</div>
                  <div
                    dir="ltr"
                    className={`font-mono text-xs font-bold tabular-nums ${
                      Number.isFinite(distribution.sw.p) && distribution.sw.p >= 0.05
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {Number.isFinite(distribution.sw.W)
                      ? `W=${distribution.sw.W.toFixed(3)} (${formatPValue(distribution.sw.p)})`
                      : 'N < 3'}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Quick Launch & Security / Role Status */}
        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {isAR ? 'إجراءات سريعة ومختصرة' : 'Quick Studio Actions'}
              </h2>
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                {userRole.toUpperCase()}
              </span>
            </div>

            <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => onNavigateTab('analysis')}
                className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-start transition-colors hover:border-blue-300 hover:bg-blue-50/60 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-500/40 cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <Activity className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    {isAR ? 'محرك التحليل' : 'Analysis Engine'}
                  </span>
                </div>
                <ArrowIcon className="h-3.5 w-3.5 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={() => onNavigateTab('spss')}
                className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-start transition-colors hover:border-blue-300 hover:bg-blue-50/60 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-500/40 cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <Code2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    {isAR ? 'أوامر SPSS' : 'SPSS Syntax'}
                  </span>
                </div>
                <ArrowIcon className="h-3.5 w-3.5 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={() => onNavigateTab('projects')}
                className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-start transition-colors hover:border-blue-300 hover:bg-blue-50/60 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-500/40 cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <FolderKanban className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    {isAR ? 'حزمة التسليم (7)' : '7-File Bundle'}
                  </span>
                </div>
                <ArrowIcon className="h-3.5 w-3.5 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={() => onNavigateTab('simulator')}
                className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-start transition-colors hover:border-blue-300 hover:bg-blue-50/60 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-500/40 cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <Sparkles className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    {isAR ? 'محاكي البيانات' : 'Data Simulator'}
                  </span>
                </div>
                <ArrowIcon className="h-3.5 w-3.5 text-slate-400" />
              </button>
            </div>

            {(permissions.canManageUsers || userRole === 'owner') && (
              <button
                type="button"
                onClick={() => onNavigateTab('admin')}
                className="mt-3 flex w-full items-center justify-between rounded-lg border border-blue-200 bg-blue-50/60 px-3.5 py-2.5 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-100/70 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300 cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Users className="h-4 w-4" />
                  {userRole === 'owner'
                    ? isAR
                      ? 'إدارة المستخدمين وخزنة الروابط المشفرة للمالك'
                      : 'User Control & Owner Encrypted Vault'
                    : isAR
                      ? 'إدارة المستخدمين والصلاحيات'
                      : 'User Management & Permissions'}
                </span>
                <Lock className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Recent Activity & Pinned Highlights */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                <Pin className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                {isAR ? 'آخر الأنشطة والنتائج المثبتة' : 'Recent Activity & Pinned Tests'}
              </h2>
              <button
                type="button"
                onClick={() => onNavigateTab('projects')}
                className="text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400 cursor-pointer"
              >
                {isAR ? 'عرض الكل' : 'View All'}
              </button>
            </div>

            {!auditLog.length && !pinnedAnalyses.length ? (
              <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                {isAR
                  ? 'ستظهر هنا آخر عمليات التنظيف والتحليلات الإحصائية المثبتة تلقائياً.'
                  : 'Recent dataset edits, audits, and pinned statistical tests will appear here.'}
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {pinnedAnalyses.slice(0, 2).map((p) => (
                  <div
                    key={p.id}
                    className="rounded-lg border border-emerald-200/80 bg-emerald-50/40 px-3 py-2 dark:border-emerald-500/25 dark:bg-emerald-950/20"
                  >
                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      {p.title}
                    </div>
                    <div className="mt-0.5 line-clamp-1 text-[11px] text-slate-600 dark:text-slate-400">
                      {p.summaryText}
                    </div>
                  </div>
                ))}
                {auditLog.slice(0, 3).map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900/60"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-slate-800 dark:text-slate-200">
                        {entry.action}
                      </div>
                      <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {entry.details}
                      </div>
                    </div>
                    <span dir="ltr" className="shrink-0 font-mono text-[10px] text-slate-400">
                      {entry.datasetVersion}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
