import React, { useEffect, useState } from 'react';
import { CheckCircle2, CheckSquare, CopyX, Sparkles, Wand2 } from 'lucide-react';
import { AuditResultRow, DataColumn, DataRow, OutputLang } from '../types/research';
import {
  calcMeanSD,
  calcMedian,
  calcQuantile,
  formatPValue,
  kolmogorovSmirnovTest,
  shapiroWilkTest,
} from '../utils/statsMath';

interface AuditCleaningTabProps {
  columns: DataColumn[];
  rows: DataRow[];
  auditResults: AuditResultRow[];
  uiLang?: OutputLang;
  outputLang: OutputLang;
  canEditData?: boolean;
  canRunAnalysis?: boolean;
  onApplyCleanedRows: (
    nextRows: DataRow[],
    auditResults: AuditResultRow[],
    auditDetails?: { action: string; details: string }
  ) => void;
  onSetAuditResults: (auditResults: AuditResultRow[]) => void;
  onLogAudit?: (module: string, action: string, details: string, bumpVersion?: boolean) => void;
  onNotify: (msg: string, type?: 'info' | 'success' | 'warning' | 'error') => void;
}

interface AutoOptimizeReport {
  duplicatesRemoved: number;
  imputedCells: number;
  winsorizedOutliers: number;
  parametricCount: number;
  nonParametricCount: number;
}

export const AuditCleaningTab: React.FC<AuditCleaningTabProps> = ({
  columns,
  rows,
  auditResults,
  uiLang,
  outputLang,
  canEditData = true,
  canRunAnalysis = true,
  onApplyCleanedRows,
  onSetAuditResults,
  onLogAudit,
  onNotify,
}) => {
  const isAR = (uiLang ?? outputLang) === 'AR';
  const [selectedVars, setSelectedVars] = useState<string[]>([]);
  const [statusLabel, setStatusLabel] = useState('');
  const [autoReport, setAutoReport] = useState<AutoOptimizeReport | null>(null);

  useEffect(() => {
    setSelectedVars(columns.filter((c) => c.type === 'numeric').map((c) => c.name));
  }, [columns]);

  const toggleVar = (name: string) => {
    setSelectedVars((prev) =>
      prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name]
    );
  };

  const selectPreset = (mode: 'all' | 'numeric' | 'none') => {
    if (mode === 'all') setSelectedVars(columns.map((c) => c.name));
    else if (mode === 'numeric')
      setSelectedVars(columns.filter((c) => c.type === 'numeric').map((c) => c.name));
    else setSelectedVars([]);
  };

  const formatClass = (cls: AuditResultRow['classification']) => {
    if (!isAR) return cls;
    if (cls === 'Parametric (Normal)') return 'معلمي (طبيعي)';
    if (cls === 'Non-Parametric (Non-Normal)') return 'غير معلمي (غير طبيعي)';
    if (cls === 'Categorical / Text') return 'فئوي / نصي';
    return 'حجم عينة غير كافٍ';
  };

  const executeAuditAndClean = (
    inputRows: DataRow[],
    varsToProcess: string[],
    applyCleaning: boolean
  ): {
    workingRows: DataRow[];
    nextResults: AuditResultRow[];
    imputedTotal: number;
    winsorizedTotal: number;
  } => {
    const workingRows: DataRow[] = applyCleaning ? inputRows.map((r) => ({ ...r })) : inputRows;
    const nextResults: AuditResultRow[] = [];
    let imputedTotal = 0;
    let winsorizedTotal = 0;

    for (const colName of varsToProcess) {
      const colObj = columns.find((c) => c.name === colName);
      const validNums: number[] = [];
      let missingCount = 0;

      workingRows.forEach((r) => {
        const v = r[colName];
        if (v === '' || v === null || v === undefined) {
          missingCount++;
        } else if (!isNaN(Number(v))) {
          validNums.push(Number(v));
        }
      });

      if (colObj?.type !== 'numeric' && validNums.length === 0) {
        nextResults.push({
          name: colName,
          validN: workingRows.length - missingCount,
          missingCount,
          missingPct: ((missingCount / Math.max(1, workingRows.length)) * 100).toFixed(1),
          outliers: 0,
          bounds: 'Categorical',
          wStat: '—',
          pValue: '—',
          ksStat: '—',
          ksPValue: '—',
          classification: 'Categorical / Text',
        });
        continue;
      }

      const median = calcMedian(validNums);
      if (applyCleaning && missingCount > 0 && Number.isFinite(median)) {
        const roundedMed = Number(median.toFixed(2));
        workingRows.forEach((r) => {
          const v = r[colName];
          if (v === '' || v === null || v === undefined) {
            r[colName] = roundedMed;
            imputedTotal++;
          }
        });
      }

      const postImputeNums: number[] = [];
      workingRows.forEach((r) => {
        const v = r[colName];
        if (v !== '' && v !== null && v !== undefined && !isNaN(Number(v))) {
          postImputeNums.push(Number(v));
        }
      });

      const stats = calcMeanSD(postImputeNums);
      let outlierCount = 0;
      if (stats.sd > 0) {
        for (const x of postImputeNums) {
          if (Math.abs((x - stats.mean) / stats.sd) > 3) outlierCount++;
        }
      }

      const sorted = postImputeNums.slice().sort((a, b) => a - b);
      const p01 = calcQuantile(sorted, 0.01);
      const p99 = calcQuantile(sorted, 0.99);

      if (applyCleaning && outlierCount > 0 && Number.isFinite(p01) && Number.isFinite(p99)) {
        workingRows.forEach((r) => {
          const v = Number(r[colName]);
          if (!isNaN(v) && stats.sd > 0 && Math.abs((v - stats.mean) / stats.sd) > 3) {
            r[colName] = Number(Math.min(p99, Math.max(p01, v)).toFixed(2));
            winsorizedTotal++;
          }
        });
      }

      const finalNums: number[] = [];
      workingRows.forEach((r) => {
        const v = r[colName];
        if (v !== '' && v !== null && v !== undefined && !isNaN(Number(v))) {
          finalNums.push(Number(v));
        }
      });

      const sw = shapiroWilkTest(finalNums);
      const ks = kolmogorovSmirnovTest(finalNums);
      const hasSW = Number.isFinite(sw.p);
      const isNormal = hasSW ? sw.p >= 0.05 : false;

      nextResults.push({
        name: colName,
        validN: postImputeNums.length,
        missingCount: applyCleaning ? 0 : missingCount,
        missingPct: applyCleaning
          ? '0.0'
          : ((missingCount / Math.max(1, workingRows.length)) * 100).toFixed(1),
        outliers: outlierCount,
        bounds: Number.isFinite(p01) ? `[${p01.toFixed(2)}, ${p99.toFixed(2)}]` : '—',
        wStat: Number.isFinite(sw.W) ? sw.W.toFixed(4) : '—',
        pValue: hasSW ? formatPValue(sw.p) : '—',
        ksStat: Number.isFinite(ks.D) ? ks.D.toFixed(4) : '—',
        ksPValue: Number.isFinite(ks.p) ? formatPValue(ks.p) : '—',
        classification: hasSW
          ? isNormal
            ? 'Parametric (Normal)'
            : 'Non-Parametric (Non-Normal)'
          : 'Insufficient N',
      });
    }

    return { workingRows, nextResults, imputedTotal, winsorizedTotal };
  };

  const handleRemoveDuplicates = () => {
    if (!canEditData || !canRunAnalysis) {
      onNotify(
        isAR ? 'حسابك لا يملك صلاحية تعديل أو تنظيف البيانات.' : 'Your account lacks permission to modify or clean data.',
        'warning'
      );
      return;
    }
    if (!rows.length) {
      onNotify(isAR ? 'لا توجد بيانات لفحص التكرار.' : 'No dataset loaded.', 'warning');
      return;
    }
    const compareCols = columns.filter((c) => c.name !== 'ID').map((c) => c.name);
    if (!compareCols.length) return;
    const seen = new Set<string>();
    const uniqueRows: DataRow[] = [];
    for (const r of rows) {
      const sig = JSON.stringify(compareCols.map((k) => r[k] ?? ''));
      if (!seen.has(sig)) {
        seen.add(sig);
        uniqueRows.push(r);
      }
    }
    const removed = rows.length - uniqueRows.length;
    if (removed === 0) {
      onNotify(isAR ? 'لم يتم العثور على صفوف مكررة.' : 'No duplicate cases found.', 'info');
      return;
    }
    onApplyCleanedRows(uniqueRows, auditResults, {
      action: isAR ? 'إزالة الحالات المكررة' : 'Removed Duplicate Cases',
      details: isAR
        ? `تم حذف ${removed} حالة مكررة (المتبقي ${uniqueRows.length}).`
        : `Removed ${removed} duplicate rows (${uniqueRows.length} remaining).`,
    });
    setStatusLabel(isAR ? `حذف ${removed} مكرر` : `Removed ${removed} duplicates`);
    onNotify(
      isAR
        ? `تم حذف ${removed} حالة مكررة بنجاح.`
        : `Removed ${removed} duplicate row(s) successfully.`,
      'success'
    );
  };

  const runAudit = (applyCleaning: boolean) => {
    if (!canRunAnalysis) {
      onNotify(
        isAR ? 'حسابك لا يملك صلاحية تشغيل الفحوصات الإحصائية.' : 'Your account lacks permission to run statistical audits.',
        'warning'
      );
      return;
    }
    if (applyCleaning && !canEditData) {
      onNotify(
        isAR ? 'حسابك للعرض فقط ولا يمكنه تعديل قيم البيانات.' : 'Read-only account cannot apply imputation or winsorization.',
        'warning'
      );
      return;
    }
    if (!rows.length) {
      onNotify(
        isAR
          ? 'حمّل بيانات أو قم بمحاكاة بيانات في جدول البيانات أولاً.'
          : 'Load or simulate a dataset in Data Grid first.',
        'warning'
      );
      return;
    }
    if (!selectedVars.length) {
      onNotify(
        isAR ? 'اختر متغيراً واحداً على الأقل للتدقيق.' : 'Select at least one variable to audit.',
        'warning'
      );
      return;
    }

    const { workingRows, nextResults, imputedTotal, winsorizedTotal } = executeAuditAndClean(
      rows,
      selectedVars,
      applyCleaning
    );

    if (applyCleaning) {
      onApplyCleanedRows(workingRows, nextResults, {
        action: isAR ? 'تنظيف وتعويض القيم' : 'Median Imputation + Winsorization',
        details: isAR
          ? `تعويض ${imputedTotal} خلية بالوسيط ومعالجة ${winsorizedTotal} قيمة متطرفة عبر ${selectedVars.length} متغيرات.`
          : `Imputed ${imputedTotal} missing cells via Median and winsorized ${winsorizedTotal} outliers across ${selectedVars.length} variables.`,
      });
      setStatusLabel(
        isAR
          ? `تم التنظيف · تعويض ${imputedTotal} · تقليم ${winsorizedTotal}`
          : `Cleaned · ${imputedTotal} imputed · ${winsorizedTotal} winsorized`
      );
      onNotify(
        isAR
          ? `تم تطبيق تعويض الوسيط (${imputedTotal} خلية مفقودة) والتقليم 1%–99% (${winsorizedTotal} قيمة متطرفة).`
          : `Applied Median imputation (${imputedTotal} missing cells) & 1%–99% Winsorization (${winsorizedTotal} outliers).`,
        'success'
      );
    } else {
      onSetAuditResults(nextResults);
      onLogAudit?.(
        'Audit & Cleaning',
        isAR ? 'فحص تشخيصي والاعتدالية' : 'Diagnostic & Normality Audit',
        `Evaluated Shapiro-Wilk & K-S normality across ${nextResults.length} variables.`,
        false
      );
      setStatusLabel(
        isAR ? `تم تدقيق ${nextResults.length} متغيرات` : `Audited ${nextResults.length} variables`
      );
      onNotify(
        isAR
          ? `اكتمل الفحص التشخيصي لـ ${nextResults.length} متغيرات.`
          : `Completed diagnostic audit for ${nextResults.length} variables.`,
        'info'
      );
    }
  };

  const runSmartAutoOptimize = () => {
    if (!canRunAnalysis || !canEditData) {
      onNotify(
        isAR ? 'يتطلب التحسين التلقائي صلاحية تعديل البيانات وتشغيل التحليل.' : 'Smart Auto-Optimize requires both Edit Data and Run Analysis permissions.',
        'warning'
      );
      return;
    }
    if (!rows.length) {
      onNotify(
        isAR
          ? 'حمّل بيانات أو قم بمحاكاة بيانات في جدول البيانات أولاً.'
          : 'Load or simulate a dataset in Data Grid first.',
        'warning'
      );
      return;
    }

    const numericCols = columns.filter((c) => c.type === 'numeric').map((c) => c.name);
    const targetVars = selectedVars.length ? selectedVars : numericCols;
    if (!targetVars.length) {
      onNotify(
        isAR ? 'لا توجد متغيرات رقمية للتحسين التلقائي.' : 'No numeric variables available to optimize.',
        'warning'
      );
      return;
    }
    setSelectedVars(targetVars);

    // 1. Deduplicate rows
    const compareCols = columns.filter((c) => c.name !== 'ID').map((c) => c.name);
    let workingInput = rows;
    let duplicatesRemoved = 0;
    if (compareCols.length) {
      const seen = new Set<string>();
      const uniqueRows: DataRow[] = [];
      for (const r of rows) {
        const sig = JSON.stringify(compareCols.map((k) => r[k] ?? ''));
        if (!seen.has(sig)) {
          seen.add(sig);
          uniqueRows.push(r);
        }
      }
      duplicatesRemoved = rows.length - uniqueRows.length;
      workingInput = uniqueRows;
    }

    // 2. Median Imputation + Winsorization + Shapiro-Wilk & K-S
    const { workingRows, nextResults, imputedTotal, winsorizedTotal } = executeAuditAndClean(
      workingInput,
      targetVars,
      true
    );

    const parametricCount = nextResults.filter((r) => r.classification === 'Parametric (Normal)').length;
    const nonParametricCount = nextResults.filter(
      (r) => r.classification === 'Non-Parametric (Non-Normal)'
    ).length;

    setAutoReport({
      duplicatesRemoved,
      imputedCells: imputedTotal,
      winsorizedOutliers: winsorizedTotal,
      parametricCount,
      nonParametricCount,
    });

    onApplyCleanedRows(workingRows, nextResults, {
      action: isAR ? 'التحسين التلقائي الشامل للبيانات' : 'Smart Auto-Optimization Pipeline',
      details: isAR
        ? `حذف ${duplicatesRemoved} مكرر، تعويض ${imputedTotal} خلية، تقليم ${winsorizedTotal} متطرفة، وفحص الاعتدالية لـ ${targetVars.length} متغيرات.`
        : `Removed ${duplicatesRemoved} duplicates, imputed ${imputedTotal} cells, winsorized ${winsorizedTotal} outliers, and classified ${targetVars.length} variables.`,
    });

    setStatusLabel(
      isAR
        ? `تحسين تلقائي مكتمل · معلمي ${parametricCount} · غير معلمي ${nonParametricCount}`
        : `Auto-Optimized · ${parametricCount} Parametric · ${nonParametricCount} Non-Parametric`
    );

    onNotify(
      isAR
        ? `اكتمل التحسين التلقائي: حذف ${duplicatesRemoved} مكرر، تعويض ${imputedTotal} خلية، معالجة ${winsorizedTotal} قيمة متطرفة.`
        : `Auto-Optimize complete: ${duplicatesRemoved} duplicates removed, ${imputedTotal} cells imputed, ${winsorizedTotal} outliers treated.`,
      'success'
    );
  };

  const btnSecondary =
    'rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 cursor-pointer';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-400">
            <CheckSquare className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {isAR ? 'مختبر التدقيق والتحسين التلقائي للبيانات' : 'Audit, Auto-Optimize & Cleaning Lab'}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {isAR
                ? 'شغّل التحسين التلقائي بخطوة واحدة لإزالة التكرار وتعويض المفقود بالوسيط وتقليم المتطرفة وتحديد الاختبارات الإحصائية المناسبة.'
                : 'Run 1-click Smart Auto-Optimization to deduplicate, impute missing cells via Median, winsorize |Z| > 3 outliers, and classify Parametric vs Non-Parametric paths.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!canRunAnalysis || !canEditData}
            onClick={runSmartAutoOptimize}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed dark:bg-blue-600 dark:hover:bg-blue-500 whitespace-nowrap cursor-pointer"
          >
            <Wand2 className="h-4 w-4" />
            {isAR ? 'التحسين التلقائي الذكي' : 'Smart Auto-Optimize'}
          </button>
          <button
            type="button"
            disabled={!canRunAnalysis}
            onClick={() => runAudit(false)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
          >
            <CheckSquare className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            {isAR ? 'فحص تشخيصي فقط' : 'Diagnostic Audit'}
          </button>
          <button
            type="button"
            disabled={!canRunAnalysis || !canEditData}
            onClick={() => runAudit(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 disabled:cursor-not-allowed dark:bg-emerald-600 dark:hover:bg-emerald-500 whitespace-nowrap cursor-pointer"
          >
            <Sparkles className="h-4 w-4" />
            {isAR ? 'تعويض + تقليم' : 'Impute + Winsorize'}
          </button>
          <button
            type="button"
            disabled={!canRunAnalysis || !canEditData}
            onClick={handleRemoveDuplicates}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
          >
            <CopyX className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            {isAR ? 'حذف المكرر' : 'Deduplicate'}
          </button>
        </div>
      </div>

      {/* Smart Auto-Optimize Summary Banner */}
      {autoReport && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-500/30 dark:bg-emerald-950/20">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              <span>
                {isAR
                  ? 'ملخص التحسين التلقائي ومسار الاختبارات المقترح'
                  : 'Smart Auto-Optimization Summary & Recommended Test Route'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3 font-mono text-xs tabular-nums text-emerald-800 dark:text-emerald-300">
              <span>
                {isAR ? 'مكرر محذوف:' : 'Duplicates:'} {autoReport.duplicatesRemoved}
              </span>
              <span>·</span>
              <span>
                {isAR ? 'تعويض وسيط:' : 'Imputed:'} {autoReport.imputedCells}
              </span>
              <span>·</span>
              <span>
                {isAR ? 'متطرفة مقلّمة:' : 'Winsorized:'} {autoReport.winsorizedOutliers}
              </span>
            </div>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-emerald-900/90 dark:text-emerald-200/90">
            {isAR
              ? `نتيجة فحص الاعتدالية: ${autoReport.parametricCount} متغير طبيعي التوزيع (يناسبه t-test و ANOVA و Pearson) و ${autoReport.nonParametricCount} متغير غير طبيعي التوزيع (يناسبه Mann-Whitney و Kruskal-Wallis و Spearman).`
              : `Normality Routing: ${autoReport.parametricCount} parametric variable(s) (use t-test, ANOVA, Pearson) and ${autoReport.nonParametricCount} non-parametric variable(s) (use Mann-Whitney, Kruskal-Wallis, Spearman).`}
          </p>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {isAR
              ? `اختيار المتغيرات للتدقيق · ${selectedVars.length} محدد`
              : `Select Variables for Audit · ${selectedVars.length} selected`}
          </h2>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => selectPreset('all')} className={btnSecondary}>
              {isAR ? 'جميع المتغيرات' : 'All Variables'}
            </button>
            <button type="button" onClick={() => selectPreset('numeric')} className={btnSecondary}>
              {isAR ? 'الرقمية فقط' : 'Numeric Only'}
            </button>
            <button
              type="button"
              onClick={() => selectPreset('none')}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
            >
              {isAR ? 'إلغاء التحديد' : 'Clear Selection'}
            </button>
          </div>
        </div>

        {!columns.length ? (
          <div className="py-6 text-sm text-slate-500 dark:text-slate-400">
            {isAR ? 'حمّل بيانات في جدول البيانات أولاً.' : 'Load a dataset in Data Grid first.'}
          </div>
        ) : (
          <div className="mt-3 grid max-h-52 grid-cols-1 gap-2 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 dark:border-slate-800 dark:bg-slate-950/60">
            {columns.map((c) => {
              const checked = selectedVars.includes(c.name);
              return (
                <label
                  key={c.name}
                  className="flex cursor-pointer items-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 hover:border-blue-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-blue-500/40"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleVar(c.name)}
                    className="h-4 w-4 accent-blue-700"
                  />
                  <span dir="ltr" className="truncate">{c.name}</span>
                  <span className="ms-auto font-mono text-[10px] text-slate-400 dark:text-slate-500">
                    {c.type === 'numeric' ? 'NUM' : 'STR'}
                  </span>
                </label>
              );
            })}
          </div>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {isAR ? 'تقرير التدقيق واختبارات الاعتدالية (Shapiro-Wilk & K-S)' : 'Audit, Shapiro-Wilk & K-S Normality Report'}
          </h2>
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
            {statusLabel || (isAR ? 'جاهز' : 'Ready')}
          </span>
        </div>

        <div className="mt-3.5 max-h-[460px] overflow-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
          <table className="w-full border-collapse text-start text-xs">
            <thead className="sticky top-0 bg-slate-100 dark:bg-slate-900">
              <tr>
                <th className="border-b border-slate-200 px-3 py-2.5 text-start font-semibold text-slate-800 dark:border-slate-800 dark:text-slate-100">
                  {isAR ? 'المتغير' : 'Variable'}
                </th>
                <th className="border-b border-slate-200 px-3 py-2.5 text-end font-semibold text-slate-800 dark:border-slate-800 dark:text-slate-100">
                  {isAR ? 'الصالح (N)' : 'Valid N'}
                </th>
                <th className="border-b border-slate-200 px-3 py-2.5 text-end font-semibold text-slate-800 dark:border-slate-800 dark:text-slate-100">
                  {isAR ? 'المفقود (n / %)' : 'Missing (n / %)'}
                </th>
                <th className="border-b border-slate-200 px-3 py-2.5 text-end font-semibold text-slate-800 dark:border-slate-800 dark:text-slate-100">
                  {isAR ? 'المتطرفة (|Z| > 3)' : 'Outliers (|Z| > 3)'}
                </th>
                <th className="border-b border-slate-200 px-3 py-2.5 text-start font-semibold text-slate-800 dark:border-slate-800 dark:text-slate-100">
                  {isAR ? 'حدود 1%–99%' : '1%–99% Bounds'}
                </th>
                <th className="border-b border-slate-200 px-3 py-2.5 text-end font-semibold text-slate-800 dark:border-slate-800 dark:text-slate-100">
                  S-W W (p)
                </th>
                <th className="border-b border-slate-200 px-3 py-2.5 text-end font-semibold text-slate-800 dark:border-slate-800 dark:text-slate-100">
                  K-S D (p)
                </th>
                <th className="border-b border-slate-200 px-3 py-2.5 text-start font-semibold text-slate-800 dark:border-slate-800 dark:text-slate-100">
                  {isAR ? 'التصنيف' : 'Classification'}
                </th>
              </tr>
            </thead>
            <tbody>
              {!auditResults.length ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">
                    {isAR
                      ? 'اضغط "التحسين التلقائي الذكي" أو "فحص تشخيصي فقط" لتحليل بياناتك.'
                      : 'Click "Smart Auto-Optimize" or "Diagnostic Audit" to inspect your variables.'}
                  </td>
                </tr>
              ) : (
                auditResults.map((r) => (
                  <tr
                    key={r.name}
                    className="border-b border-slate-100 hover:bg-blue-50/50 dark:border-slate-800/80 dark:hover:bg-blue-500/10"
                  >
                    <td dir="ltr" className="px-3 py-2.5 text-start font-semibold text-slate-900 dark:text-slate-100">
                      {r.name}
                    </td>
                    <td className="px-3 py-2.5 text-end font-mono tabular-nums text-slate-800 dark:text-slate-200">
                      {r.validN}
                    </td>
                    <td className="px-3 py-2.5 text-end font-mono tabular-nums text-slate-800 dark:text-slate-200">
                      {r.missingCount} ({r.missingPct}%)
                    </td>
                    <td
                      className={`px-3 py-2.5 text-end font-mono tabular-nums ${
                        r.outliers > 0
                          ? 'font-bold text-rose-600 dark:text-rose-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {r.outliers}
                    </td>
                    <td dir="ltr" className="px-3 py-2.5 font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      {r.bounds}
                    </td>
                    <td dir="ltr" className="px-3 py-2.5 text-end font-mono tabular-nums text-slate-800 dark:text-slate-200">
                      {r.wStat} ({r.pValue})
                    </td>
                    <td dir="ltr" className="px-3 py-2.5 text-end font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {r.ksStat || '—'} ({r.ksPValue || '—'})
                    </td>
                    <td
                      className={`px-3 py-2.5 font-semibold ${
                        r.classification.startsWith('Parametric')
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : r.classification.startsWith('Non-Parametric')
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {formatClass(r.classification)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
