import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Calculator, Copy } from 'lucide-react';
import { OutputLang } from '../types/research';
import { computeSampleSize, SampleDesignKey, SampleSizeParams } from '../utils/sampleSize';

interface SampleSizeTabProps {
  uiLang?: OutputLang;
  outputLang: OutputLang;
  onSendNToSimulator: (n: number) => void;
  onNotify: (msg: string, type?: 'info' | 'success' | 'warning' | 'error') => void;
}

export const SampleSizeTab: React.FC<SampleSizeTabProps> = ({
  uiLang,
  outputLang,
  onSendNToSimulator,
  onNotify,
}) => {
  const isAR = (uiLang ?? outputLang) === 'AR';
  const [params, setParams] = useState<SampleSizeParams>({
    design: 'prevalence',
    confidence: 0.95,
    proportion: 0.5,
    margin: 0.05,
    popN: 0,
    alpha: 0.05,
    power: 0.8,
    cohenD: 0.5,
    ratio: 1,
    p1: 0.4,
    p2: 0.6,
    corrR: 0.3,
    pairedD: 0.5,
    clusterM: 1,
    icc: 0.05,
    attritionPct: 10,
  });

  const result = useMemo(() => computeSampleSize(params, outputLang), [params, outputLang]);

  const updateNum = (field: keyof SampleSizeParams, val: string) => {
    setParams((prev) => ({ ...prev, [field]: Number(val) }));
  };

  const handleCopyParagraph = () => {
    navigator.clipboard.writeText(result.methodologyParagraph).then(() => {
      onNotify(
        isAR ? 'تم نسخ فقرة المنهجية إلى الحافظة.' : 'Methodology paragraph copied to clipboard.',
        'success'
      );
    });
  };

  const inputCls =
    'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1f6feb] focus:outline-none dark:border-[#30363d] dark:bg-[#0d1117] dark:text-[#f0f6fc]';
  const labelCls = 'mb-1 block text-xs font-semibold text-slate-600 dark:text-[#8b949e]';
  const ArrowIcon = isAR ? ArrowLeft : ArrowRight;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-blue-600 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-400">
            <Calculator className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-[#f0f6fc]">
              {isAR ? 'حاسبة حجم العينة العلمية' : 'Scientific Sample Size Calculator'}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-[#8b949e]">
              {isAR
                ? 'احسب حجم العينة لـ 5 تصاميم إحصائية مع تعديل أثر التصميم العنقودي (DEFF) ومعدل التسرب.'
                : 'Calculate sample sizes across 5 statistical study designs with Cluster Design Effect (DEFF) and attrition adjustments.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onSendNToSimulator(result.finalN)}
          className="inline-flex items-center gap-2 rounded-lg bg-[#1a7f37] px-4 py-2 text-sm font-semibold text-white hover:bg-[#156d2e] dark:bg-[#238636] dark:hover:bg-[#2ea043] whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isAR
            ? `إرسال N (${result.finalN}) للمحاكي`
            : `Send N (${result.finalN}) to Simulator`}
          <ArrowIcon className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Parameters */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-[#30363d] dark:bg-[#161b22] dark:shadow-none">
          <h2 className="border-b border-slate-100 pb-3 text-sm font-semibold text-slate-900 dark:border-[#21262d] dark:text-[#f0f6fc]">
            {isAR ? 'تصميم الدراسة والمعاملات الإحصائية' : 'Study Design & Statistical Parameters'}
          </h2>

          <div className="mt-4 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-[#8b949e]">
                {isAR ? 'التصميم الإحصائي للدراسة' : 'Statistical Study Design'}
              </label>
              <select
                value={params.design}
                onChange={(e) =>
                  setParams((p) => ({ ...p, design: e.target.value as SampleDesignKey }))
                }
                className={inputCls}
              >
                <option value="prevalence">
                  {isAR
                    ? '1. وصفي / انتشار (معادلة كوكران + تصحيح المجتمع المحدود)'
                    : '1. Descriptive / Prevalence (Cochran + FPC)'}
                </option>
                <option value="two_means">
                  {isAR
                    ? '2. مقارنة متوسطين مستقلين (α، القوة، Cohen\'s d)'
                    : "2. Two Independent Means (α, Power, Cohen's d)"}
                </option>
                <option value="two_props">
                  {isAR
                    ? '3. مقارنة نسبتين مستقلتين (P₁ مقابل P₂)'
                    : '3. Two Independent Proportions (P₁ vs. P₂)'}
                </option>
                <option value="correlation">
                  {isAR
                    ? '4. دراسة ارتباط (تحويل Fisher\'s z، معامل r)'
                    : "4. Correlation Study (Fisher's z, expected r)"}
                </option>
                <option value="paired">
                  {isAR
                    ? '5. قياسات مزدوجة / متكررة (Cohen\'s d_z)'
                    : "5. Paired / Repeated Measures (Cohen's d_z)"}
                </option>
              </select>
            </div>

            {params.design === 'prevalence' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className={labelCls}>
                    {isAR ? 'مستوى الثقة (1 − α)' : 'Confidence Level (1 − α)'}
                  </label>
                  <select
                    value={params.confidence}
                    onChange={(e) => updateNum('confidence', e.target.value)}
                    className={inputCls}
                  >
                    <option value={0.9}>90% (Z = 1.645)</option>
                    <option value={0.95}>95% (Z = 1.960)</option>
                    <option value={0.99}>99% (Z = 2.576)</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls}>
                    {isAR ? 'النسبة المتوقعة (P)' : 'Expected Proportion (P)'}
                  </label>
                  <input
                    type="number"
                    min={0.01}
                    max={0.99}
                    step={0.01}
                    value={params.proportion}
                    onChange={(e) => updateNum('proportion', e.target.value)}
                    className={`${inputCls} font-mono`}
                  />
                </div>
                <div>
                  <label className={labelCls}>
                    {isAR ? 'هامش الخطأ (d)' : 'Margin of Error (d)'}
                  </label>
                  <input
                    type="number"
                    min={0.005}
                    max={0.25}
                    step={0.005}
                    value={params.margin}
                    onChange={(e) => updateNum('margin', e.target.value)}
                    className={`${inputCls} font-mono`}
                  />
                </div>
                <div>
                  <label className={labelCls}>
                    {isAR ? 'حجم المجتمع N (0 = غير محدود)' : 'Population Size N (0 = Infinite)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={params.popN}
                    onChange={(e) => updateNum('popN', e.target.value)}
                    className={`${inputCls} font-mono`}
                  />
                </div>
              </div>
            )}

            {params.design !== 'prevalence' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className={labelCls}>
                    {isAR ? 'مستوى الدلالة (α، ثنائي الطرف)' : 'Significance Level (α, 2-tailed)'}
                  </label>
                  <select
                    value={params.alpha}
                    onChange={(e) => updateNum('alpha', e.target.value)}
                    className={inputCls}
                  >
                    <option value={0.05}>0.05</option>
                    <option value={0.01}>0.01</option>
                    <option value={0.1}>0.10</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls}>
                    {isAR ? 'القوة الإحصائية (1 − β)' : 'Statistical Power (1 − β)'}
                  </label>
                  <select
                    value={params.power}
                    onChange={(e) => updateNum('power', e.target.value)}
                    className={inputCls}
                  >
                    <option value={0.8}>80% (0.80)</option>
                    <option value={0.85}>85% (0.85)</option>
                    <option value={0.9}>90% (0.90)</option>
                    <option value={0.95}>95% (0.95)</option>
                  </select>
                </div>

                {params.design === 'two_means' && (
                  <>
                    <div>
                      <label className={labelCls}>
                        {isAR ? "حجم الأثر (Cohen's d)" : "Cohen's d (Effect Size)"}
                      </label>
                      <input
                        type="number"
                        min={0.05}
                        max={3}
                        step={0.05}
                        value={params.cohenD}
                        onChange={(e) => updateNum('cohenD', e.target.value)}
                        className={`${inputCls} font-mono`}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>
                        {isAR ? 'نسبة التوزيع (n₂ / n₁)' : 'Allocation Ratio (n₂ / n₁)'}
                      </label>
                      <input
                        type="number"
                        min={0.2}
                        max={5}
                        step={0.1}
                        value={params.ratio}
                        onChange={(e) => updateNum('ratio', e.target.value)}
                        className={`${inputCls} font-mono`}
                      />
                    </div>
                  </>
                )}

                {params.design === 'two_props' && (
                  <>
                    <div>
                      <label className={labelCls}>
                        {isAR ? 'نسبة المجموعة 1 (P₁)' : 'Group 1 Proportion (P₁)'}
                      </label>
                      <input
                        type="number"
                        min={0.01}
                        max={0.99}
                        step={0.01}
                        value={params.p1}
                        onChange={(e) => updateNum('p1', e.target.value)}
                        className={`${inputCls} font-mono`}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>
                        {isAR ? 'نسبة المجموعة 2 (P₂)' : 'Group 2 Proportion (P₂)'}
                      </label>
                      <input
                        type="number"
                        min={0.01}
                        max={0.99}
                        step={0.01}
                        value={params.p2}
                        onChange={(e) => updateNum('p2', e.target.value)}
                        className={`${inputCls} font-mono`}
                      />
                    </div>
                  </>
                )}

                {params.design === 'correlation' && (
                  <div className="sm:col-span-2">
                    <label className={labelCls}>
                      {isAR ? 'معامل الارتباط المتوقع (r)' : 'Expected Correlation Coefficient (r)'}
                    </label>
                    <input
                      type="number"
                      min={0.05}
                      max={0.95}
                      step={0.01}
                      value={params.corrR}
                      onChange={(e) => updateNum('corrR', e.target.value)}
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                )}

                {params.design === 'paired' && (
                  <div className="sm:col-span-2">
                    <label className={labelCls}>
                      {isAR
                        ? "حجم الأثر المزدوج المعياري (Cohen's d_z)"
                        : "Paired Standardized Effect Size (Cohen's d_z)"}
                    </label>
                    <input
                      type="number"
                      min={0.05}
                      max={3}
                      step={0.05}
                      value={params.pairedD}
                      onChange={(e) => updateNum('pairedD', e.target.value)}
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                )}
              </div>
            )}

            <div className="border-t border-slate-100 pt-4 dark:border-[#21262d]">
              <div className="mb-2.5 text-xs font-semibold text-blue-700 dark:text-[#79c0ff]">
                {isAR
                  ? 'أثر التصميم العنقودي (DEFF = 1 + (m − 1) × ICC) ومعدل التسرب'
                  : 'Cluster Design Effect (DEFF = 1 + (m − 1) × ICC) & Attrition Buffer'}
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className={labelCls}>
                    {isAR ? 'حجم العنقود (m)' : 'Cluster Size (m)'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={params.clusterM}
                    onChange={(e) => updateNum('clusterM', e.target.value)}
                    className={`${inputCls} font-mono`}
                  />
                </div>
                <div>
                  <label className={labelCls}>ICC (ρ)</label>
                  <input
                    type="number"
                    min={0}
                    max={1}
                    step={0.01}
                    value={params.icc}
                    onChange={(e) => updateNum('icc', e.target.value)}
                    className={`${inputCls} font-mono`}
                  />
                </div>
                <div>
                  <label className={labelCls}>
                    {isAR ? 'نسبة التسرب (%)' : 'Attrition Rate (%)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={90}
                    step={1}
                    value={params.attritionPct}
                    onChange={(e) => updateNum('attritionPct', e.target.value)}
                    className={`${inputCls} font-mono`}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Results & Methodology Paragraph */}
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-[#30363d] dark:bg-[#161b22] dark:shadow-none">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-[#21262d]">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-[#f0f6fc]">
                {isAR ? 'تفاصيل حجم العينة المحسوب' : 'Calculated Sample Size Breakdown'}
              </h2>
              <span className="font-mono text-xs text-blue-700 tabular-nums dark:text-[#79c0ff]">
                DEFF = {result.deff.toFixed(2)}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-[#30363d] dark:bg-[#0d1117]">
                <div className="text-xs text-slate-600 dark:text-[#8b949e]">
                  {isAR ? 'العينة الأساسية (n₀ / FPC)' : 'Base Sample (n₀ / FPC)'}
                </div>
                <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-[#f0f6fc]">
                  {result.baseN.toLocaleString()}
                </div>
                <div className="mt-1 text-xs text-slate-500 dark:text-[#6e7681]">
                  {result.baseDetail}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-[#30363d] dark:bg-[#0d1117]">
                <div className="text-xs text-slate-600 dark:text-[#8b949e]">
                  {isAR ? 'بعد تعديل DEFF' : 'After DEFF'}
                </div>
                <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-[#f0f6fc]">
                  {result.afterDeff.toLocaleString()}
                </div>
                <div className="mt-1 text-xs text-slate-500 dark:text-[#6e7681]">
                  {params.clusterM > 1
                    ? `m=${params.clusterM}, ICC=${params.icc}`
                    : isAR
                      ? 'بدون عناقيد'
                      : 'No clustering'}
                </div>
              </div>
              <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-3.5 dark:border-[#238636]/70 dark:bg-[#0d1117]">
                <div className="text-xs font-semibold text-emerald-700 dark:text-[#56d364]">
                  {isAR ? 'العينة النهائية المطلوبة N' : 'Final Required N'}
                </div>
                <div className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums dark:text-[#56d364]">
                  {result.finalN.toLocaleString()}
                </div>
                <div className="mt-1 text-xs text-emerald-800/80 dark:text-[#8b949e]">
                  +{params.attritionPct}% {isAR ? 'احتياطي تسرب' : 'attrition buffer'}
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-[#30363d] dark:bg-[#161b22] dark:shadow-none">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-[#21262d]">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-[#f0f6fc]">
                {isAR ? 'فقرة المنهجية الأكاديمية جاهزة للنسخ' : 'Academic Methodology Paragraph'} ·{' '}
                {outputLang}
              </h2>
              <button
                type="button"
                onClick={handleCopyParagraph}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#30363d] dark:bg-[#1c2128] dark:text-[#f0f6fc] dark:hover:bg-[#21262d] cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" />
                {isAR ? 'نسخ الفقرة' : 'Copy Paragraph'}
              </button>
            </div>
            <textarea
              readOnly
              rows={8}
              value={result.methodologyParagraph}
              dir={isAR ? 'rtl' : 'ltr'}
              className={`mt-3 w-full rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm leading-relaxed text-slate-800 focus:outline-none dark:border-[#30363d] dark:bg-[#0d1117] dark:text-[#f0f6fc] ${
                isAR ? 'font-ar text-right' : ''
              }`}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
