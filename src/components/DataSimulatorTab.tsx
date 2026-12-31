import React, { useRef, useState } from 'react';
import { Download, Play, Plus, RotateCcw, Sparkles, Trash2, Upload } from 'lucide-react';
import { DataColumn, DataRow, OutputLang, SimVariableDef, StudyDesignType } from '../types/research';
import {
  downloadSimulationSchemaTemplate,
  parseSimulationSchemaExcel,
  simulateResearchDataset,
} from '../utils/datasetHelpers';

interface DataSimulatorTabProps {
  simN: number;
  uiLang?: OutputLang;
  outputLang: OutputLang;
  canEditData?: boolean;
  onChangeSimN: (n: number) => void;
  onGenerateDataset: (columns: DataColumn[], rows: DataRow[]) => void;
  onNotify: (msg: string, type?: 'info' | 'success' | 'warning' | 'error') => void;
}

const DEFAULT_QUEUE: SimVariableDef[] = [
  { id: 'def_gender', type: 'categorical', name: 'Gender', categories: 'Male:45, Female:55' },
  { id: 'def_age', type: 'continuous', name: 'Age', mean: 29, sd: 5.5, shift: 0 },
  { id: 'def_anx', type: 'continuous', name: 'Anxiety', mean: 68, sd: 9.5, shift: -11.5 },
  {
    id: 'def_sat',
    type: 'likert',
    name: 'SAT',
    items: 5,
    min: 1,
    max: 5,
    mean: 3.1,
    sd: 0.7,
    shift: 0.85,
  },
];

export const DataSimulatorTab: React.FC<DataSimulatorTabProps> = ({
  simN,
  uiLang,
  outputLang,
  canEditData = true,
  onChangeSimN,
  onGenerateDataset,
  onNotify,
}) => {
  const isAR = (uiLang ?? outputLang) === 'AR';
  const schemaInputRef = useRef<HTMLInputElement>(null);
  const [design, setDesign] = useState<StudyDesignType>('mixed');
  const [builderTab, setBuilderTab] = useState<'categorical' | 'continuous' | 'likert'>('categorical');
  const [queue, setQueue] = useState<SimVariableDef[]>(DEFAULT_QUEUE);

  const [catName, setCatName] = useState('Education');
  const [catRatios, setCatRatios] = useState('Bachelor:55, Master:30, PhD:15');

  const [contName, setContName] = useState('Stress_Score');
  const [contMean, setContMean] = useState(65);
  const [contSD, setContSD] = useState(10);
  const [contShift, setContShift] = useState(-8.5);

  const [likPrefix, setLikPrefix] = useState('ENG');
  const [likItems, setLikItems] = useState(5);
  const [likMin, setLikMin] = useState(1);
  const [likMax, setLikMax] = useState(5);
  const [likMean, setLikMean] = useState(3.2);
  const [likSD, setLikSD] = useState(0.7);
  const [likShift, setLikShift] = useState(0.75);

  const addVariable = () => {
    const id = `v_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    if (builderTab === 'categorical') {
      const clean = catName.trim().replace(/\s+/g, '_');
      if (!clean || !catRatios.trim()) {
        onNotify(
          isAR ? 'أدخل اسم المتغير ونِسَب الفئات.' : 'Enter variable name and category ratios.',
          'warning'
        );
        return;
      }
      setQueue((q) => [...q, { id, type: 'categorical', name: clean, categories: catRatios.trim() }]);
    } else if (builderTab === 'continuous') {
      const clean = contName.trim().replace(/\s+/g, '_');
      if (!clean) {
        onNotify(isAR ? 'أدخل اسم المتغير المتصل.' : 'Enter continuous variable name.', 'warning');
        return;
      }
      setQueue((q) => [
        ...q,
        {
          id,
          type: 'continuous',
          name: clean,
          mean: contMean,
          sd: Math.max(0.05, contSD),
          shift: contShift,
        },
      ]);
    } else {
      const clean = likPrefix.trim().replace(/\s+/g, '_');
      if (!clean) {
        onNotify(isAR ? 'أدخل بادئة بُعد ليكرت.' : 'Enter Likert dimension prefix.', 'warning');
        return;
      }
      const minV = likMin;
      const maxV = Math.max(minV + 1, likMax);
      setQueue((q) => [
        ...q,
        {
          id,
          type: 'likert',
          name: clean,
          items: Math.max(2, Math.min(50, likItems)),
          min: minV,
          max: maxV,
          mean: likMean,
          sd: Math.max(0.05, likSD),
          shift: likShift,
        },
      ]);
    }
    onNotify(isAR ? 'تمت إضافة المتغير إلى قائمة المحاكاة.' : 'Added variable to simulation schema.', 'success');
  };

  const handleImportSchema = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = await parseSimulationSchemaExcel(file);
      setQueue(parsed);
      onNotify(
        isAR
          ? `تم استيراد ${parsed.length} متغيرات من قالب Excel.`
          : `Imported ${parsed.length} variable definitions from Excel schema.`,
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : isAR ? 'فشل استيراد القالب.' : 'Schema import failed.', 'error');
    }
  };

  const handleSimulate = () => {
    if (!canEditData) {
      onNotify(
        isAR ? 'وضع القراءة فقط — لا يمكن توليد أو استبدال البيانات.' : 'Read-only account: generating datasets is disabled.',
        'error'
      );
      return;
    }
    if (!queue.length) {
      onNotify(
        isAR
          ? 'أضف متغيراً واحداً على الأقل إلى قائمة المحاكاة.'
          : 'Add at least one variable to the simulation queue.',
        'warning'
      );
      return;
    }
    const { columns, rows } = simulateResearchDataset(design, simN, queue);
    onGenerateDataset(columns, rows);
    onNotify(
      isAR
        ? `تم توليد البيانات: N=${rows.length} حالة، ${columns.length} متغير.`
        : `Generated dataset: N=${rows.length} cases, ${columns.length} variables (${design}).`,
      'success'
    );
  };

  const inputCls =
    'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';
  const labelCls = 'mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400';
  const btnSecondary =
    'inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-violet-200 bg-violet-50 text-violet-600 dark:border-violet-500/30 dark:bg-violet-500/15 dark:text-violet-400">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {isAR ? 'محاكي البيانات المتقدم' : 'Advanced Data Simulator'}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {isAR
                ? 'ولّد بيانات بحثية واقعية للتدريب واختبار الفرضيات عبر التصاميم المقطعية والتجريبية والطولية.'
                : 'Generate realistic datasets for training and hypothesis testing across cross-sectional, experimental, and longitudinal designs.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              downloadSimulationSchemaTemplate();
              onNotify(
                isAR
                  ? 'تم تحميل قالب Simulation_Schema_Template.xlsx.'
                  : 'Downloaded Simulation_Schema_Template.xlsx.',
                'success'
              );
            }}
            className={btnSecondary}
          >
            <Download className="h-3.5 w-3.5" />
            {isAR ? 'تحميل قالب Excel' : 'Download Excel Template'}
          </button>
          <input
            ref={schemaInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={handleImportSchema}
          />
          <button
            type="button"
            onClick={() => schemaInputRef.current?.click()}
            className={btnSecondary}
          >
            <Upload className="h-3.5 w-3.5" />
            {isAR ? 'استيراد مخطط Excel' : 'Import Excel Schema'}
          </button>
          <button
            type="button"
            disabled={!canEditData}
            onClick={handleSimulate}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-500 whitespace-nowrap cursor-pointer"
          >
            <Play className="h-4 w-4" />
            {isAR ? 'توليد البيانات' : 'Generate Dataset'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
            <h2 className="border-b border-slate-100 pb-3 text-sm font-semibold text-slate-900 dark:border-slate-800 dark:text-slate-100">
              {isAR ? '01. بنية تصميم الدراسة' : '01. Study Design Architecture'}
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className={labelCls}>{isAR ? 'تصميم الدراسة' : 'Study Design'}</label>
                <select
                  value={design}
                  onChange={(e) => setDesign(e.target.value as StudyDesignType)}
                  className={inputCls}
                >
                  <option value="single">
                    {isAR ? 'مجموعة واحدة (مقطعية)' : 'Single Group (Cross-Sectional)'}
                  </option>
                  <option value="two_groups">
                    {isAR ? 'مجموعتان (ضابطة مقابل تجريبية)' : 'Two Groups (Control vs. Intervention)'}
                  </option>
                  <option value="repeated">
                    {isAR
                      ? 'قياسات متكررة (قبلي، بعدي، بعد 3 أشهر)'
                      : 'Repeated Measures (Pre, Post, Post-3Months)'}
                  </option>
                  <option value="mixed">
                    {isAR
                      ? 'مجموعتان + قبلي/بعدي/بعد 3 أشهر'
                      : 'Two Groups + Pre/Post/Post-3Months'}
                  </option>
                </select>
              </div>
              <div>
                <label className={labelCls}>{isAR ? 'حجم العينة (N)' : 'Sample Size (N)'}</label>
                <input
                  type="number"
                  min={5}
                  max={10000}
                  value={simN}
                  onChange={(e) => onChangeSimN(Number(e.target.value) || 50)}
                  className={`${inputCls} font-mono`}
                />
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
            <h2 className="border-b border-slate-100 pb-3 text-sm font-semibold text-slate-900 dark:border-slate-800 dark:text-slate-100">
              {isAR ? '02. منشئ المتغيرات' : '02. Variable Builders'}
            </h2>

            <div className="mt-3 flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-900">
              {(
                [
                  ['categorical', isAR ? 'فئوي' : 'Categorical'],
                  ['continuous', isAR ? 'متصل (طبيعي)' : 'Continuous (Normal)'],
                  ['likert', isAR ? 'مقياس ليكرت' : 'Likert Scale Dimension'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setBuilderTab(key)}
                  className={`flex-1 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    builderTab === key
                      ? 'bg-blue-700 text-white shadow-sm dark:bg-blue-600'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {builderTab === 'categorical' && (
              <div className="mt-4 space-y-3">
                <div>
                  <label className={labelCls}>{isAR ? 'اسم المتغير' : 'Variable Name'}</label>
                  <input
                    type="text"
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    placeholder="e.g., Gender"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>
                    {isAR
                      ? 'نِسَب الفئات (الاسم:النسبة، مفصولة بفاصلة)'
                      : 'Category Ratios (Label:Weight, comma-separated)'}
                  </label>
                  <input
                    type="text"
                    value={catRatios}
                    onChange={(e) => setCatRatios(e.target.value)}
                    placeholder="Male:60, Female:40"
                    className={inputCls}
                  />
                </div>
              </div>
            )}

            {builderTab === 'continuous' && (
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className={labelCls}>{isAR ? 'اسم المتغير' : 'Variable Name'}</label>
                  <input
                    type="text"
                    value={contName}
                    onChange={(e) => setContName(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>
                    {isAR ? 'مقدار أثر التدخل' : 'Intervention Effect Shift'}
                  </label>
                  <input
                    type="number"
                    step={0.1}
                    value={contShift}
                    onChange={(e) => setContShift(Number(e.target.value))}
                    className={`${inputCls} font-mono`}
                  />
                </div>
                <div>
                  <label className={labelCls}>
                    {isAR ? 'المتوسط الأساسي (Mean)' : 'Mean (Baseline)'}
                  </label>
                  <input
                    type="number"
                    step={0.1}
                    value={contMean}
                    onChange={(e) => setContMean(Number(e.target.value))}
                    className={`${inputCls} font-mono`}
                  />
                </div>
                <div>
                  <label className={labelCls}>
                    {isAR ? 'الانحراف المعياري (SD)' : 'Standard Deviation (SD)'}
                  </label>
                  <input
                    type="number"
                    min={0.05}
                    step={0.1}
                    value={contSD}
                    onChange={(e) => setContSD(Number(e.target.value))}
                    className={`${inputCls} font-mono`}
                  />
                </div>
              </div>
            )}

            {builderTab === 'likert' && (
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div>
                  <label className={labelCls}>{isAR ? 'البادئة' : 'Prefix'}</label>
                  <input
                    type="text"
                    value={likPrefix}
                    onChange={(e) => setLikPrefix(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>{isAR ? 'عدد البنود' : 'Items'}</label>
                  <input
                    type="number"
                    min={2}
                    max={50}
                    value={likItems}
                    onChange={(e) => setLikItems(Number(e.target.value))}
                    className={`${inputCls} font-mono`}
                  />
                </div>
                <div>
                  <label className={labelCls}>{isAR ? 'أثر التدخل' : 'Effect Shift'}</label>
                  <input
                    type="number"
                    step={0.05}
                    value={likShift}
                    onChange={(e) => setLikShift(Number(e.target.value))}
                    className={`${inputCls} font-mono`}
                  />
                </div>
                <div>
                  <label className={labelCls}>{isAR ? 'الحد الأدنى' : 'Scale Min'}</label>
                  <input
                    type="number"
                    value={likMin}
                    onChange={(e) => setLikMin(Number(e.target.value))}
                    className={`${inputCls} font-mono`}
                  />
                </div>
                <div>
                  <label className={labelCls}>{isAR ? 'الحد الأعلى' : 'Scale Max'}</label>
                  <input
                    type="number"
                    value={likMax}
                    onChange={(e) => setLikMax(Number(e.target.value))}
                    className={`${inputCls} font-mono`}
                  />
                </div>
                <div>
                  <label className={labelCls}>{isAR ? 'المتوسط المستهدف' : 'Target Mean'}</label>
                  <input
                    type="number"
                    step={0.1}
                    value={likMean}
                    onChange={(e) => setLikMean(Number(e.target.value))}
                    className={`${inputCls} font-mono`}
                  />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className={labelCls}>
                    {isAR ? 'الانحراف المستهدف' : 'Target SD'}
                  </label>
                  <input
                    type="number"
                    min={0.05}
                    step={0.05}
                    value={likSD}
                    onChange={(e) => setLikSD(Number(e.target.value))}
                    className={`${inputCls} font-mono`}
                  />
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={addVariable}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              {isAR ? 'إضافة المتغير إلى القائمة' : 'Add Variable to Queue'}
            </button>
          </div>
        </div>

        {/* Queue */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {isAR
                ? `03. قائمة متغيرات المحاكاة · ${queue.length} متغيرات`
                : `03. Simulation Schema Queue · ${queue.length} variables`}
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setQueue(DEFAULT_QUEUE)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {isAR ? 'استعادة الافتراضي' : 'Reset Defaults'}
              </button>
              <button
                type="button"
                onClick={() => setQueue([])}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-500/20 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {isAR ? 'مسح' : 'Clear'}
              </button>
            </div>
          </div>

          <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
            {!queue.length ? (
              <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                {isAR
                  ? 'القائمة فارغة. أضف متغيرات أو استورد مخطط Excel.'
                  : 'Queue is empty. Add variables or import an Excel schema.'}
              </div>
            ) : (
              queue.map((v) => (
                <div key={v.id} className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">{v.name}</div>
                    <div
                      dir="ltr"
                      className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400"
                    >
                      {v.type === 'categorical' && `Categorical · ${v.categories}`}
                      {v.type === 'continuous' &&
                        `Continuous · M=${v.mean} · SD=${v.sd} · Shift=${v.shift}`}
                      {v.type === 'likert' &&
                        `Likert (${v.items} items: ${v.name}_Q1..Q${v.items} + ${v.name}_Mean) · [${v.min}–${v.max}] · M=${v.mean} · SD=${v.sd} · Shift=${v.shift}`}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setQueue((prev) => prev.filter((item) => item.id !== v.id))}
                    className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-500/20 cursor-pointer"
                  >
                    {isAR ? 'حذف' : 'Remove'}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
