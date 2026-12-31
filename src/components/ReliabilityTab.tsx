import React, { useEffect, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import {
  DataColumn,
  DataRow,
  OutputLang,
  ReliabilityItemRow,
  ReliabilitySummary,
} from '../types/research';
import { calcMeanSD, cronbachAlpha, mcdonaldOmega, pearsonCorr } from '../utils/statsMath';

interface ReliabilityTabProps {
  columns: DataColumn[];
  rows: DataRow[];
  reliability: ReliabilitySummary | null;
  uiLang?: OutputLang;
  outputLang: OutputLang;
  onSetReliability: (summary: ReliabilitySummary) => void;
  onLogAudit?: (module: string, action: string, details: string, bumpVersion?: boolean) => void;
  onNotify: (msg: string, type?: 'info' | 'success' | 'warning' | 'error') => void;
}

export const ReliabilityTab: React.FC<ReliabilityTabProps> = ({
  columns,
  rows,
  reliability,
  uiLang,
  outputLang,
  onSetReliability,
  onLogAudit,
  onNotify,
}) => {
  const isAR = (uiLang ?? outputLang) === 'AR';
  const numericCols = columns.filter((c) => c.type === 'numeric');
  const [selectedItems, setSelectedItems] = useState<string[]>([]);
  const [prefixFilter, setPrefixFilter] = useState('');

  useEffect(() => {
    const qItems = numericCols.filter((c) => /_Q\d+$/i.test(c.name)).map((c) => c.name);
    setSelectedItems(qItems.length >= 2 ? qItems : []);
  }, [columns]);

  const toggleItem = (name: string) => {
    setSelectedItems((prev) =>
      prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name]
    );
  };

  const selectByPrefix = () => {
    const pref = prefixFilter.trim().toLowerCase();
    if (!pref) {
      onNotify(
        isAR ? 'أدخل بادئة المقياس (مثال: SAT_Q).' : 'Enter a scale prefix (e.g., SAT_Q).',
        'warning'
      );
      return;
    }
    const matches = numericCols
      .filter((c) => c.name.toLowerCase().startsWith(pref))
      .map((c) => c.name);
    setSelectedItems(matches);
    onNotify(
      isAR
        ? `تم تحديد ${matches.length} بنود مطابقة لـ "${prefixFilter.trim()}".`
        : `Selected ${matches.length} items matching "${prefixFilter.trim()}".`,
      matches.length ? 'success' : 'warning'
    );
  };

  const formatRating = (alpha: number) => {
    if (alpha >= 0.9) return isAR ? 'ممتاز (α ≥ .90)' : 'Excellent (α ≥ .90)';
    if (alpha >= 0.8) return isAR ? 'جيد (.80 ≤ α < .90)' : 'Good (.80 ≤ α < .90)';
    if (alpha >= 0.7) return isAR ? 'مقبول (.70 ≤ α < .80)' : 'Acceptable (.70 ≤ α < .80)';
    if (alpha >= 0.6) return isAR ? 'مشكوك فيه (.60 ≤ α < .70)' : 'Questionable (.60 ≤ α < .70)';
    return isAR ? 'منخفض / غير مقبول (α < .60)' : 'Low / Unacceptable (α < .60)';
  };

  const computeReliability = () => {
    if (selectedItems.length < 2) {
      onNotify(
        isAR
          ? 'اختر بندين على الأقل لحساب معامل كرونباخ ألفا.'
          : "Select at least 2 scale items to compute Cronbach's Alpha.",
        'warning'
      );
      return;
    }

    const completeMatrix: number[][] = [];
    for (const r of rows) {
      const vec: number[] = [];
      let ok = true;
      for (const col of selectedItems) {
        const v = r[col];
        if (v === '' || v === null || v === undefined || isNaN(Number(v))) {
          ok = false;
          break;
        }
        vec.push(Number(v));
      }
      if (ok) completeMatrix.push(vec);
    }

    if (completeMatrix.length < 2) {
      onNotify(
        isAR
          ? 'لا توجد حالات مكتملة كافية عبر البنود المحددة.'
          : 'Not enough complete cases across the selected items.',
        'error'
      );
      return;
    }

    const alpha = cronbachAlpha(completeMatrix);
    const omega = mcdonaldOmega(completeMatrix);
    let rating = 'Low / Unacceptable (α < .60)';
    if (alpha >= 0.9) rating = 'Excellent (α ≥ .90)';
    else if (alpha >= 0.8) rating = 'Good (.80 ≤ α < .90)';
    else if (alpha >= 0.7) rating = 'Acceptable (.70 ≤ α < .80)';
    else if (alpha >= 0.6) rating = 'Questionable (.60 ≤ α < .70)';

    const scaleMeans = completeMatrix.map(
      (row) => row.reduce((s, v) => s + v, 0) / selectedItems.length
    );
    const scaleStats = calcMeanSD(scaleMeans);

    const itemRows: ReliabilityItemRow[] = selectedItems.map((name, j) => {
      const colVals = completeMatrix.map((r) => r[j]);
      const st = calcMeanSD(colVals);
      const restTotals = completeMatrix.map((r) =>
        r.reduce((s, v, idx) => (idx === j ? s : s + v), 0)
      );
      const correctedItemTotalR = pearsonCorr(colVals, restTotals);
      let alphaIfDeleted = '—';
      if (selectedItems.length > 2) {
        const subMat = completeMatrix.map((r) => r.filter((_, idx) => idx !== j));
        alphaIfDeleted = cronbachAlpha(subMat).toFixed(3);
      }
      return {
        name,
        n: st.n,
        mean: st.mean,
        sd: st.sd,
        median: st.median,
        iqr: st.iqr,
        min: st.min,
        max: st.max,
        correctedItemTotalR,
        alphaIfDeleted,
      };
    });

    const summary: ReliabilitySummary = {
      alpha,
      omega,
      rating,
      k: selectedItems.length,
      n: completeMatrix.length,
      compositeMean: scaleStats.mean,
      compositeSD: scaleStats.sd,
      items: itemRows,
    };

    onSetReliability(summary);
    const omegaText = Number.isFinite(omega) ? omega.toFixed(3) : '—';
    onLogAudit?.(
      'Reliability',
      isAR ? 'فحص الثبات (ألفا وأوميغا)' : 'Scale Reliability (Alpha & Omega)',
      `k=${selectedItems.length} items, N=${completeMatrix.length}: alpha=${alpha.toFixed(3)}, omega=${omegaText}.`,
      false
    );
    onNotify(
      isAR
        ? `معامل كرونباخ α = ${alpha.toFixed(3)} · أوميغا ω = ${omegaText}`
        : `Cronbach's α = ${alpha.toFixed(3)} · McDonald's ω = ${omegaText}`,
      'success'
    );
  };

  const btnSecondary =
    'rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#30363d] dark:bg-[#1c2128] dark:text-[#f0f6fc] dark:hover:bg-[#21262d] cursor-pointer';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-cyan-200 bg-cyan-50 text-cyan-600 dark:border-cyan-500/30 dark:bg-cyan-500/15 dark:text-cyan-400">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-[#f0f6fc]">
              {isAR ? 'الثبات والإحصاءات الوصفية' : 'Reliability & Descriptive Stats'}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-[#8b949e]">
              {isAR
                ? 'احسب معامل كرونباخ ألفا (α) للاتساق الداخلي والارتباط المصحح بالدرجة الكلية والإحصاءات الوصفية (N, M, SD, Min, Max).'
                : "Compute Cronbach's Alpha (α) internal consistency, corrected item-total correlations, and descriptive statistics (N, M, SD, Min, Max)."}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={computeReliability}
          className="inline-flex items-center gap-2 rounded-lg bg-[#1f6feb] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1a5fd0] dark:hover:bg-[#388bfd] whitespace-nowrap cursor-pointer"
        >
          <BarChart3 className="h-4 w-4" />
          {isAR ? 'حساب α والوصفي' : 'Compute α & Descriptives'}
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-[#30363d] dark:bg-[#161b22] dark:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-[#21262d]">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-[#f0f6fc]">
            {isAR
              ? `اختيار بنود المقياس · ${selectedItems.length} محدد`
              : `Select Scale Items · ${selectedItems.length} selected`}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              dir="ltr"
              value={prefixFilter}
              onChange={(e) => setPrefixFilter(e.target.value)}
              placeholder={isAR ? 'بادئة (مثال: SAT_Q)' : 'Prefix filter (e.g. SAT_Q)'}
              className="w-44 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-900 placeholder-slate-400 focus:border-[#1f6feb] focus:bg-white focus:outline-none dark:border-[#30363d] dark:bg-[#0d1117] dark:text-[#f0f6fc] dark:placeholder-[#6e7681]"
            />
            <button type="button" onClick={selectByPrefix} className={btnSecondary}>
              {isAR ? 'تحديد بالبادئة' : 'Select Prefix'}
            </button>
            <button
              type="button"
              onClick={() => setSelectedItems(numericCols.map((c) => c.name))}
              className={btnSecondary}
            >
              {isAR ? 'كل الرقمية' : 'All Numeric'}
            </button>
            <button
              type="button"
              onClick={() => setSelectedItems([])}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:border-[#30363d] dark:bg-[#1c2128] dark:text-[#8b949e] dark:hover:text-[#f0f6fc] cursor-pointer"
            >
              {isAR ? 'مسح' : 'Clear'}
            </button>
          </div>
        </div>

        {!numericCols.length ? (
          <div className="py-6 text-sm text-slate-500 dark:text-[#8b949e]">
            {isAR
              ? 'حمّل بيانات تحتوي على بنود رقمية أولاً.'
              : 'Load a dataset with numeric scale items first.'}
          </div>
        ) : (
          <div className="mt-3 grid max-h-52 grid-cols-1 gap-2 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 dark:border-[#30363d] dark:bg-[#0d1117]">
            {numericCols.map((c) => (
              <label
                key={c.name}
                className="flex cursor-pointer items-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 hover:border-cyan-300 dark:border-[#21262d] dark:bg-[#161b22] dark:text-[#f0f6fc] dark:hover:border-[#30363d]"
              >
                <input
                  type="checkbox"
                  checked={selectedItems.includes(c.name)}
                  onChange={() => toggleItem(c.name)}
                  className="h-4 w-4 accent-[#1f6feb]"
                />
                <span dir="ltr" className="truncate">{c.name}</span>
              </label>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-[#30363d] dark:bg-[#161b22] dark:shadow-none">
          <div className="text-xs text-slate-500 dark:text-[#8b949e]">
            {isAR ? 'معامل كرونباخ ألفا (α)' : "Cronbach's Alpha (α)"}
          </div>
          <div
            className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
              !reliability
                ? 'text-slate-900 dark:text-[#f0f6fc]'
                : reliability.alpha >= 0.8
                  ? 'text-emerald-700 dark:text-[#56d364]'
                  : reliability.alpha >= 0.7
                    ? 'text-sky-700 dark:text-[#79c0ff]'
                    : reliability.alpha >= 0.6
                      ? 'text-amber-700 dark:text-[#e3b341]'
                      : 'text-rose-600 dark:text-[#ff7b72]'
            }`}
          >
            {reliability ? reliability.alpha.toFixed(3) : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-[#8b949e]">
            {reliability
              ? formatRating(reliability.alpha)
              : isAR
                ? 'اختر بندين فأكثر'
                : 'Select ≥ 2 items'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-[#30363d] dark:bg-[#161b22] dark:shadow-none">
          <div className="text-xs text-slate-500 dark:text-[#8b949e]">
            {isAR ? 'معامل ماكدونالد أوميغا (ω)' : "McDonald's Omega (ω)"}
          </div>
          <div
            className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
              !reliability || !Number.isFinite(reliability.omega)
                ? 'text-slate-900 dark:text-[#f0f6fc]'
                : reliability.omega >= 0.8
                  ? 'text-emerald-700 dark:text-[#56d364]'
                  : reliability.omega >= 0.7
                    ? 'text-sky-700 dark:text-[#79c0ff]'
                    : 'text-amber-700 dark:text-[#e3b341]'
            }`}
          >
            {reliability && Number.isFinite(reliability.omega) ? reliability.omega.toFixed(3) : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-[#6e7681]">
            {isAR ? 'الاتساق العاملي الأحادي' : 'Factor-based internal consistency'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-[#30363d] dark:bg-[#161b22] dark:shadow-none">
          <div className="text-xs text-slate-500 dark:text-[#8b949e]">
            {isAR ? 'عدد البنود (k) / الحالات المكتملة (N)' : 'Scale Items (k) / Complete Cases (N)'}
          </div>
          <div dir="ltr" className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-[#f0f6fc]">
            {reliability ? `k=${reliability.k} / N=${reliability.n}` : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-[#6e7681]">
            {isAR ? 'حذف قائمة الحالات الناقصة' : 'Listwise deletion across selected items'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-[#30363d] dark:bg-[#161b22] dark:shadow-none">
          <div className="text-xs text-slate-500 dark:text-[#8b949e]">
            {isAR ? 'متوسط المقياس المركّب ± الانحراف' : 'Composite Scale Mean ± SD'}
          </div>
          <div dir="ltr" className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-[#f0f6fc]">
            {reliability
              ? `${reliability.compositeMean.toFixed(2)} ± ${reliability.compositeSD.toFixed(2)}`
              : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-[#6e7681]">
            {isAR ? 'متوسط الدرجات عبر البنود' : 'Average score across items'}
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-[#30363d] dark:bg-[#161b22] dark:shadow-none">
        <h2 className="border-b border-slate-100 pb-3 text-sm font-semibold text-slate-900 dark:border-[#21262d] dark:text-[#f0f6fc]">
          {isAR
            ? 'تشخيص الإحصاءات الوصفية والثبات لكل بند'
            : 'Item-Level Descriptive & Reliability Diagnostics'}
        </h2>

        <div className="mt-3.5 max-h-[420px] overflow-auto rounded-lg border border-slate-200 bg-white dark:border-[#30363d] dark:bg-[#0d1117]">
          <table className="w-full border-collapse text-start text-xs">
            <thead className="sticky top-0 bg-slate-100 dark:bg-[#1c2128]">
              <tr>
                <th className="border-b border-slate-200 px-3 py-2.5 text-start font-semibold text-slate-800 dark:border-[#30363d] dark:text-[#f0f6fc]">
                  {isAR ? 'البند / المتغير' : 'Item / Variable'}
                </th>
                <th className="border-b border-slate-200 px-3 py-2.5 text-end font-semibold text-slate-800 dark:border-[#30363d] dark:text-[#f0f6fc]">
                  N
                </th>
                <th className="border-b border-slate-200 px-3 py-2.5 text-end font-semibold text-slate-800 dark:border-[#30363d] dark:text-[#f0f6fc]">
                  {isAR ? 'المتوسط (M)' : 'Mean (M)'}
                </th>
                <th className="border-b border-slate-200 px-3 py-2.5 text-end font-semibold text-slate-800 dark:border-[#30363d] dark:text-[#f0f6fc]">
                  SD
                </th>
                <th className="border-b border-slate-200 px-3 py-2.5 text-end font-semibold text-slate-800 dark:border-[#30363d] dark:text-[#f0f6fc]">
                  {isAR ? 'الوسيط (IQR)' : 'Mdn (IQR)'}
                </th>
                <th className="border-b border-slate-200 px-3 py-2.5 text-end font-semibold text-slate-800 dark:border-[#30363d] dark:text-[#f0f6fc]">
                  Min
                </th>
                <th className="border-b border-slate-200 px-3 py-2.5 text-end font-semibold text-slate-800 dark:border-[#30363d] dark:text-[#f0f6fc]">
                  Max
                </th>
                <th className="border-b border-slate-200 px-3 py-2.5 text-end font-semibold text-slate-800 dark:border-[#30363d] dark:text-[#f0f6fc]">
                  {isAR ? 'الارتباط المصحح r' : 'Corrected Item-Total r'}
                </th>
                <th className="border-b border-slate-200 px-3 py-2.5 text-end font-semibold text-slate-800 dark:border-[#30363d] dark:text-[#f0f6fc]">
                  {isAR ? 'α عند حذف البند' : 'α if Item Deleted'}
                </th>
              </tr>
            </thead>
            <tbody>
              {!reliability ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-500 dark:text-[#8b949e]">
                    {isAR
                      ? 'اختر بنود المقياس واضغط "حساب α والوصفي".'
                      : 'Select scale items and click "Compute α & Descriptives".'}
                  </td>
                </tr>
              ) : (
                reliability.items.map((ir) => (
                  <tr
                    key={ir.name}
                    className="border-b border-slate-100 hover:bg-sky-50/70 dark:border-[#21262d] dark:hover:bg-[#1f6feb]/10"
                  >
                    <td dir="ltr" className="px-3 py-2.5 text-start font-semibold text-slate-900 dark:text-[#f0f6fc]">
                      {ir.name}
                    </td>
                    <td className="px-3 py-2.5 text-end font-mono tabular-nums text-slate-800 dark:text-[#f0f6fc]">
                      {ir.n}
                    </td>
                    <td className="px-3 py-2.5 text-end font-mono tabular-nums text-slate-800 dark:text-[#f0f6fc]">
                      {ir.mean.toFixed(2)}
                    </td>
                    <td className="px-3 py-2.5 text-end font-mono tabular-nums text-slate-800 dark:text-[#f0f6fc]">
                      {ir.sd.toFixed(2)}
                    </td>
                    <td dir="ltr" className="px-3 py-2.5 text-end font-mono tabular-nums text-slate-700 dark:text-[#c9d1d9]">
                      {ir.median.toFixed(2)} ({ir.iqr.toFixed(2)})
                    </td>
                    <td className="px-3 py-2.5 text-end font-mono tabular-nums text-slate-500 dark:text-[#8b949e]">
                      {ir.min.toFixed(2)}
                    </td>
                    <td className="px-3 py-2.5 text-end font-mono tabular-nums text-slate-500 dark:text-[#8b949e]">
                      {ir.max.toFixed(2)}
                    </td>
                    <td className="px-3 py-2.5 text-end font-mono tabular-nums text-sky-700 dark:text-[#79c0ff]">
                      {ir.correctedItemTotalR.toFixed(3)}
                    </td>
                    <td className="px-3 py-2.5 text-end font-mono tabular-nums text-slate-800 dark:text-[#f0f6fc]">
                      {ir.alphaIfDeleted}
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
