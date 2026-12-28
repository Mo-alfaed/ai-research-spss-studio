import React, { useEffect, useState } from 'react';
import { CheckSquare, Sparkles } from 'lucide-react';
import { AuditResultRow, DataColumn, DataRow, OutputLang } from '../types/research';
import { calcMeanSD, calcMedian, calcQuantile, shapiroWilkTest } from '../utils/statsMath';

interface AuditCleaningTabProps {
  columns: DataColumn[];
  rows: DataRow[];
  auditResults: AuditResultRow[];
  outputLang: OutputLang;
  onApplyCleanedRows: (nextRows: DataRow[], auditResults: AuditResultRow[]) => void;
  onSetAuditResults: (auditResults: AuditResultRow[]) => void;
  onNotify: (msg: string, type?: 'info' | 'success' | 'warning' | 'error') => void;
}

export const AuditCleaningTab: React.FC<AuditCleaningTabProps> = ({
  columns,
  rows,
  auditResults,
  outputLang,
  onApplyCleanedRows,
  onSetAuditResults,
  onNotify,
}) => {
  const isAR = outputLang === 'AR';
  const [selectedVars, setSelectedVars] = useState<string[]>([]);
  const [statusLabel, setStatusLabel] = useState('');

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

  const runAudit = (applyCleaning: boolean) => {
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

    const workingRows: DataRow[] = applyCleaning ? rows.map((r) => ({ ...r })) : rows;
    const nextResults: AuditResultRow[] = [];
    let imputedTotal = 0;
    let winsorizedTotal = 0;

    for (const colName of selectedVars) {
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
          missingPct: ((missingCount / workingRows.length) * 100).toFixed(1),
          outliers: 0,
          bounds: 'Categorical',
          wStat: '—',
          pValue: '—',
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
      const hasSW = Number.isFinite(sw.p);
      const isNormal = hasSW ? sw.p >= 0.05 : false;

      nextResults.push({
        name: colName,
        validN: postImputeNums.length,
        missingCount: applyCleaning ? 0 : missingCount,
        missingPct: applyCleaning
          ? '0.0'
          : ((missingCount / workingRows.length) * 100).toFixed(1),
        outliers: outlierCount,
        bounds: Number.isFinite(p01) ? `[${p01.toFixed(2)}, ${p99.toFixed(2)}]` : '—',
        wStat: Number.isFinite(sw.W) ? sw.W.toFixed(4) : '—',
        pValue: hasSW ? (sw.p < 0.001 ? '< .001' : sw.p.toFixed(4)) : '—',
        classification: hasSW
          ? isNormal
            ? 'Parametric (Normal)'
            : 'Non-Parametric (Non-Normal)'
          : 'Insufficient N',
      });
    }

    if (applyCleaning) {
      onApplyCleanedRows(workingRows, nextResults);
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

  const btnSecondary =
    'rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#30363d] dark:bg-[#1c2128] dark:text-[#f0f6fc] dark:hover:bg-[#21262d] cursor-pointer';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-400">
            <CheckSquare className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-[#f0f6fc]">
              {isAR ? 'مختبر التدقيق وتنظيف البيانات' : 'Audit & Cleaning Lab'}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-[#8b949e]">
              {isAR
                ? 'اكتشف وعوّض القيم الرقمية المفقودة بالوسيط، وعالج القيم المتطرفة (|Z| > 3) عبر Winsorization (1%–99%)، وشغّل اختبار شابيرو-ويلك للاعتدالية.'
                : 'Detect and impute missing numeric values via Median, treat |Z| > 3 outliers via 1%–99% Winsorization, and run the Shapiro-Wilk Normality Test.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => runAudit(false)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1f6feb] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1a5fd0] dark:hover:bg-[#388bfd] whitespace-nowrap cursor-pointer"
          >
            <CheckSquare className="h-4 w-4" />
            {isAR ? 'تشغيل الفحص التشخيصي' : 'Run Diagnostic Audit'}
          </button>
          <button
            type="button"
            onClick={() => runAudit(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1a7f37] px-4 py-2 text-sm font-semibold text-white hover:bg-[#156d2e] dark:bg-[#238636] dark:hover:bg-[#2ea043] whitespace-nowrap cursor-pointer"
          >
            <Sparkles className="h-4 w-4" />
            {isAR
              ? 'تعويض بالوسيط + معالجة المتطرفة'
              : 'Apply Median Imputation + Winsorization'}
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-[#30363d] dark:bg-[#161b22] dark:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-[#21262d]">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-[#f0f6fc]">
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
              className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:border-[#30363d] dark:bg-[#1c2128] dark:text-[#8b949e] dark:hover:text-[#f0f6fc] cursor-pointer"
            >
              {isAR ? 'إلغاء التحديد' : 'Clear Selection'}
            </button>
          </div>
        </div>

        {!columns.length ? (
          <div className="py-6 text-sm text-slate-500 dark:text-[#8b949e]">
            {isAR ? 'حمّل بيانات في جدول البيانات أولاً.' : 'Load a dataset in Data Grid first.'}
          </div>
        ) : (
          <div className="mt-3 grid max-h-52 grid-cols-1 gap-2 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 dark:border-[#30363d] dark:bg-[#0d1117]">
            {columns.map((c) => {
              const checked = selectedVars.includes(c.name);
              return (
                <label
                  key={c.name}
                  className="flex cursor-pointer items-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 hover:border-sky-300 dark:border-[#21262d] dark:bg-[#161b22] dark:text-[#f0f6fc] dark:hover:border-[#30363d]"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleVar(c.name)}
                    className="h-4 w-4 accent-[#1f6feb]"
                  />
                  <span dir="ltr" className="truncate">{c.name}</span>
                  <span className="ms-auto font-mono text-[10px] text-slate-400 dark:text-[#6e7681]">
                    {c.type === 'numeric' ? 'NUM' : 'STR'}
                  </span>
                </label>
              );
            })}
          </div>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-[#30363d] dark:bg-[#161b22] dark:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-[#21262d]">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-[#f0f6fc]">
            {isAR ? 'تقرير التدقيق واختبار شابيرو-ويلك' : 'Audit & Shapiro-Wilk Normality Report'}
          </h2>
          <span className="font-mono text-xs text-slate-500 dark:text-[#8b949e]">
            {statusLabel || (isAR ? 'جاهز' : 'Ready')}
          </span>
        </div>

        <div className="mt-3.5 max-h-[460px] overflow-auto rounded-lg border border-slate-200 bg-white dark:border-[#30363d] dark:bg-[#0d1117]">
          <table className="w-full border-collapse text-start text-xs">
            <thead className="sticky top-0 bg-slate-100 dark:bg-[#1c2128]">
              <tr>
                <th className="border-b border-slate-200 px-3 py-2.5 text-start font-semibold text-slate-800 dark:border-[#30363d] dark:text-[#f0f6fc]">
                  {isAR ? 'المتغير' : 'Variable'}
                </th>
                <th className="border-b border-slate-200 px-3 py-2.5 text-end font-semibold text-slate-800 dark:border-[#30363d] dark:text-[#f0f6fc]">
                  {isAR ? 'الصالح (N)' : 'Valid N'}
                </th>
                <th className="border-b border-slate-200 px-3 py-2.5 text-end font-semibold text-slate-800 dark:border-[#30363d] dark:text-[#f0f6fc]">
                  {isAR ? 'المفقود (n / %)' : 'Missing (n / %)'}
                </th>
                <th className="border-b border-slate-200 px-3 py-2.5 text-end font-semibold text-slate-800 dark:border-[#30363d] dark:text-[#f0f6fc]">
                  {isAR ? 'المتطرفة (|Z| > 3)' : 'Outliers (|Z| > 3)'}
                </th>
                <th className="border-b border-slate-200 px-3 py-2.5 text-start font-semibold text-slate-800 dark:border-[#30363d] dark:text-[#f0f6fc]">
                  {isAR ? 'حدود 1%–99%' : '1%–99% Bounds'}
                </th>
                <th className="border-b border-slate-200 px-3 py-2.5 text-end font-semibold text-slate-800 dark:border-[#30363d] dark:text-[#f0f6fc]">
                  Shapiro-Wilk W
                </th>
                <th className="border-b border-slate-200 px-3 py-2.5 text-end font-semibold text-slate-800 dark:border-[#30363d] dark:text-[#f0f6fc]">
                  p-value
                </th>
                <th className="border-b border-slate-200 px-3 py-2.5 text-start font-semibold text-slate-800 dark:border-[#30363d] dark:text-[#f0f6fc]">
                  {isAR ? 'التصنيف' : 'Classification'}
                </th>
              </tr>
            </thead>
            <tbody>
              {!auditResults.length ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500 dark:text-[#8b949e]">
                    {isAR
                      ? 'اختر المتغيرات الرقمية واضغط "تشغيل الفحص التشخيصي".'
                      : 'Select numeric variables and click "Run Diagnostic Audit".'}
                  </td>
                </tr>
              ) : (
                auditResults.map((r) => (
                  <tr
                    key={r.name}
                    className="border-b border-slate-100 hover:bg-sky-50/70 dark:border-[#21262d] dark:hover:bg-[#1f6feb]/10"
                  >
                    <td dir="ltr" className="px-3 py-2.5 text-start font-semibold text-slate-900 dark:text-[#f0f6fc]">
                      {r.name}
                    </td>
                    <td className="px-3 py-2.5 text-end font-mono tabular-nums text-slate-800 dark:text-[#f0f6fc]">
                      {r.validN}
                    </td>
                    <td className="px-3 py-2.5 text-end font-mono tabular-nums text-slate-800 dark:text-[#f0f6fc]">
                      {r.missingCount} ({r.missingPct}%)
                    </td>
                    <td
                      className={`px-3 py-2.5 text-end font-mono tabular-nums ${
                        r.outliers > 0
                          ? 'font-bold text-rose-600 dark:text-[#ff7b72]'
                          : 'text-slate-500 dark:text-[#8b949e]'
                      }`}
                    >
                      {r.outliers}
                    </td>
                    <td dir="ltr" className="px-3 py-2.5 font-mono tabular-nums text-slate-600 dark:text-[#8b949e]">
                      {r.bounds}
                    </td>
                    <td className="px-3 py-2.5 text-end font-mono tabular-nums text-slate-800 dark:text-[#f0f6fc]">
                      {r.wStat}
                    </td>
                    <td dir="ltr" className="px-3 py-2.5 text-end font-mono tabular-nums text-slate-800 dark:text-[#f0f6fc]">
                      {r.pValue}
                    </td>
                    <td
                      className={`px-3 py-2.5 font-semibold ${
                        r.classification.startsWith('Parametric')
                          ? 'text-emerald-700 dark:text-[#56d364]'
                          : r.classification.startsWith('Non-Parametric')
                            ? 'text-amber-700 dark:text-[#e3b341]'
                            : 'text-slate-500 dark:text-[#8b949e]'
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
