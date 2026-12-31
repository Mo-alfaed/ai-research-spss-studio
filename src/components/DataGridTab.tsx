import React, { useMemo, useRef, useState } from 'react';
import {
  BookMarked,
  Calculator,
  Download,
  FileSpreadsheet,
  FilterX,
  Plus,
  Search,
  Table2,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  DataCell,
  DataColumn,
  DataRow,
  OutputLang,
  VariableMeasure,
} from '../types/research';
import { exportDatasetFile, importDatasetFile } from '../utils/datasetHelpers';

interface DataGridTabProps {
  columns: DataColumn[];
  rows: DataRow[];
  uiLang?: OutputLang;
  outputLang: OutputLang;
  onSetDataset: (
    columns: DataColumn[],
    rows: DataRow[],
    auditInfo?: { module: string; action: string; details: string; bumpVersion?: boolean }
  ) => void;
  onUpdateColumns: (
    columns: DataColumn[],
    auditInfo?: { module: string; action: string; details: string; bumpVersion?: boolean }
  ) => void;
  onUpdateCell: (rowIndex: number, colName: string, value: DataCell) => void;
  onAddRow: () => void;
  onAddColumn: (name: string) => void;
  onClearDataset: () => void;
  onLoadSample: () => void;
  onNotify: (msg: string, type?: 'info' | 'success' | 'warning' | 'error') => void;
}

export const DataGridTab: React.FC<DataGridTabProps> = ({
  columns,
  rows,
  uiLang,
  outputLang,
  onSetDataset,
  onUpdateColumns,
  onUpdateCell,
  onAddRow,
  onAddColumn,
  onClearDataset,
  onLoadSample,
  onNotify,
}) => {
  const isAR = (uiLang ?? outputLang) === 'AR';
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [editingCell, setEditingCell] = useState<{ row: number; col: string } | null>(null);
  const [editValue, setEditValue] = useState('');
  const [addingCol, setAddingCol] = useState(false);
  const [newColName, setNewColName] = useState('');

  // Coding, Dictionary, Composite & Exclusion drawers
  const [activeTool, setActiveTool] = useState<'none' | 'dictionary' | 'recode' | 'composite' | 'exclude'>('none');
  const [recodeSource, setRecodeSource] = useState('');
  const [compositeName, setCompositeName] = useState('Scale_Total');
  const [compositeMode, setCompositeMode] = useState<'mean' | 'sum'>('mean');
  const [compositeItems, setCompositeItems] = useState<string[]>([]);
  const [excludeMode, setExcludeMode] = useState<'missing_pct' | 'match_value'>('missing_pct');
  const [missingThresholdPct, setMissingThresholdPct] = useState(30);
  const [excludeCol, setExcludeCol] = useState('');
  const [excludeVal, setExcludeVal] = useState('');
  const [excludeReason, setExcludeReason] = useState('');

  const pageSize = 100;

  const filteredIndexedRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const out: { r: DataRow; idx: number }[] = [];
    rows.forEach((r, idx) => {
      if (!q) {
        out.push({ r, idx });
      } else if (columns.some((c) => String(r[c.name] ?? '').toLowerCase().includes(q))) {
        out.push({ r, idx });
      }
    });
    return out;
  }, [rows, columns, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredIndexedRows.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageRows = filteredIndexedRows.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const result = await importDatasetFile(file);
      onSetDataset(result.columns, result.rows, {
        module: 'Data Grid',
        action: isAR ? 'استيراد بيانات' : 'Imported Dataset',
        details: `${file.name}: ${result.rows.length} cases, ${result.columns.length} variables`,
        bumpVersion: true,
      });
      setPage(1);
      onNotify(
        isAR
          ? `تم استيراد ${file.name} (${result.rows.length} حالة، ${result.columns.length} متغير).`
          : `Imported ${file.name} (${result.rows.length} cases, ${result.columns.length} variables).`,
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : isAR ? 'فشل الاستيراد.' : 'Import failed.', 'error');
    }
  };

  const handleExport = (fmt: 'sav' | 'xlsx' | 'csv') => {
    if (!rows.length || !columns.length) {
      onNotify(
        isAR
          ? 'حمّل بيانات أو قم بمحاكاة بيانات قبل التصدير.'
          : 'Load or simulate a dataset before exporting.',
        'warning'
      );
      return;
    }
    exportDatasetFile(fmt, columns, rows);
    onNotify(
      isAR ? `تم تصدير البيانات بصيغة .${fmt.toUpperCase()}.` : `Exported dataset as .${fmt.toUpperCase()}.`,
      'success'
    );
  };

  const beginEdit = (rowIndex: number, colName: string, currentVal: DataCell | undefined) => {
    setEditingCell({ row: rowIndex, col: colName });
    setEditValue(currentVal === undefined || currentVal === null ? '' : String(currentVal));
  };

  const commitEdit = (save: boolean) => {
    if (!editingCell) return;
    if (save) {
      const trimmed = editValue.trim();
      const parsed: DataCell =
        trimmed === '' ? '' : !isNaN(Number(trimmed)) ? Number(trimmed) : trimmed;
      onUpdateCell(editingCell.row, editingCell.col, parsed);
    }
    setEditingCell(null);
  };

  const handleCreateColumn = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newColName.trim().replace(/\s+/g, '_');
    if (!clean) return;
    if (columns.some((c) => c.name === clean)) {
      onNotify(
        isAR ? 'يوجد متغير بهذا الاسم بالفعل.' : 'A variable with that name already exists.',
        'error'
      );
      return;
    }
    onAddColumn(clean);
    setNewColName('');
    setAddingCol(false);
  };

  const handleDictFieldChange = (
    colName: string,
    patch: Partial<Pick<DataColumn, 'label' | 'measure' | 'valueLabels'>>
  ) => {
    const nextCols = columns.map((c) => (c.name === colName ? { ...c, ...patch } : c));
    onUpdateColumns(nextCols);
  };

  const handleAutoRecode = () => {
    const target = recodeSource || columns.find((c) => c.type === 'string')?.name || '';
    if (!target) {
      onNotify(isAR ? 'اختر متغيراً نصياً/فئوياً للتكويد.' : 'Select a categorical variable to recode.', 'warning');
      return;
    }
    const uniqueVals = Array.from(
      new Set(rows.map((r) => String(r[target] ?? '').trim()).filter(Boolean))
    ).sort();
    if (!uniqueVals.length) {
      onNotify(isAR ? 'لا توجد قيم صالحة في هذا المتغير.' : 'No valid categories found in selected variable.', 'warning');
      return;
    }
    const codeMap = new Map<string, number>();
    uniqueVals.forEach((v, i) => codeMap.set(v, i + 1));
    const newName = `${target}_Code`;
    const valueLabelsStr = uniqueVals.map((v, i) => `${i + 1}=${v}`).join(', ');
    const nextRows = rows.map((r) => {
      const raw = String(r[target] ?? '').trim();
      return { ...r, [newName]: raw ? codeMap.get(raw) ?? '' : '' };
    });
    const nextCol: DataColumn = {
      name: newName,
      type: 'numeric',
      label: `${target} (Numeric Code)`,
      measure: 'nominal',
      valueLabels: valueLabelsStr,
    };
    const nextCols = columns.some((c) => c.name === newName)
      ? columns.map((c) => (c.name === newName ? nextCol : c))
      : [...columns, nextCol];

    onSetDataset(nextCols, nextRows, {
      module: 'Data Coding',
      action: isAR ? 'تكويد متغير فئوي' : 'Recoded Categorical Variable',
      details: `${target} -> ${newName} (${valueLabelsStr})`,
      bumpVersion: true,
    });
    onNotify(
      isAR ? `تم إنشاء المتغير المكوّد ${newName}: ${valueLabelsStr}` : `Created recoded variable ${newName}: ${valueLabelsStr}`,
      'success'
    );
    setActiveTool('none');
  };

  const handleComputeComposite = () => {
    const clean = compositeName.trim().replace(/\s+/g, '_');
    if (!clean || compositeItems.length < 2) {
      onNotify(
        isAR ? 'أدخل اسماً للمتغير المركّب وحدد بندين على الأقل.' : 'Enter a variable name and select at least 2 numeric items.',
        'warning'
      );
      return;
    }
    const nextRows = rows.map((r) => {
      const nums: number[] = [];
      compositeItems.forEach((item) => {
        const v = r[item];
        if (v !== '' && v !== null && v !== undefined && !isNaN(Number(v))) nums.push(Number(v));
      });
      const val =
        nums.length > 0
          ? Number(
              (compositeMode === 'mean'
                ? nums.reduce((s, v) => s + v, 0) / nums.length
                : nums.reduce((s, v) => s + v, 0)
              ).toFixed(2)
            )
          : '';
      return { ...r, [clean]: val };
    });
    const nextCol: DataColumn = {
      name: clean,
      type: 'numeric',
      label: `${compositeMode === 'mean' ? 'Mean' : 'Sum'} of ${compositeItems.length} items`,
      measure: 'scale',
    };
    const nextCols = columns.some((c) => c.name === clean)
      ? columns.map((c) => (c.name === clean ? nextCol : c))
      : [...columns, nextCol];

    onSetDataset(nextCols, nextRows, {
      module: 'Data Coding',
      action: isAR ? 'حساب متغير مركّب' : 'Computed Composite Variable',
      details: `${clean} = ${compositeMode.toUpperCase()}(${compositeItems.join(', ')})`,
      bumpVersion: true,
    });
    onNotify(isAR ? `تم حساب المتغير ${clean} بنجاح.` : `Computed variable ${clean} successfully.`, 'success');
    setActiveTool('none');
  };

  const handleExcludeRows = () => {
    if (!rows.length) return;
    let kept: DataRow[] = [];
    let ruleDesc = '';

    if (excludeMode === 'missing_pct') {
      const checkCols = columns.filter((c) => c.name !== 'ID');
      kept = rows.filter((r) => {
        let missing = 0;
        checkCols.forEach((c) => {
          const v = r[c.name];
          if (v === '' || v === null || v === undefined || String(v).trim() === '') missing++;
        });
        const pct = checkCols.length ? (missing / checkCols.length) * 100 : 0;
        return pct <= missingThresholdPct;
      });
      ruleDesc = `Missingness > ${missingThresholdPct}%`;
    } else {
      const col = excludeCol || columns[0]?.name;
      if (!col || !excludeVal.trim()) {
        onNotify(isAR ? 'اختر العمود والقيمة المراد استبعادها.' : 'Specify column and value to exclude.', 'warning');
        return;
      }
      const target = excludeVal.trim().toLowerCase();
      kept = rows.filter((r) => String(r[col] ?? '').trim().toLowerCase() !== target);
      ruleDesc = `${col} == "${excludeVal.trim()}"`;
    }

    const excludedCount = rows.length - kept.length;
    if (excludedCount === 0) {
      onNotify(isAR ? 'لم تنطبق قاعدة الاستبعاد على أي صف.' : 'No rows matched the exclusion criteria.', 'info');
      return;
    }

    const reason = excludeReason.trim() || ruleDesc;
    onSetDataset(columns, kept, {
      module: 'Exclusion Filter',
      action: isAR ? 'استبعاد حالات' : 'Excluded Cases',
      details: `${excludedCount} cases excluded (${reason}); ${kept.length} remaining.`,
      bumpVersion: true,
    });
    onNotify(
      isAR
        ? `تم استبعاد ${excludedCount} حالة وتوثيق السبب في سجل المراجعة.`
        : `Excluded ${excludedCount} case(s) and logged reason to Audit Trail.`,
      'success'
    );
    setActiveTool('none');
  };

  const btnSecondary =
    'inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-[#30363d] dark:bg-[#1c2128] dark:text-[#f0f6fc] dark:hover:bg-[#21262d] whitespace-nowrap cursor-pointer';

  const strCols = columns.filter((c) => c.type === 'string' && c.name !== 'ID');
  const numCols = columns.filter((c) => c.type === 'numeric' && c.name !== 'ID');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-sky-200 bg-sky-50 text-sky-600 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-400">
            <Table2 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-[#f0f6fc]">
              {isAR ? 'جدول البيانات، قاموس المتغيرات والتكويد' : 'Data Grid, Dictionary & Coding'}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-[#8b949e]">
              {isAR
                ? 'استورد Excel / CSV / SPSS (.sav)، عدّل الخلايا، أنشئ قاموس المتغيرات والتكويد الرقمي، وطبّق معايير الاستبعاد الموثقة.'
                : 'Import Excel, CSV, or SPSS (.sav) files, edit live cells, manage the variable dictionary, recode categories, compute composite scores, and log case exclusions.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv,.sav"
            className="hidden"
            onChange={handleFileChange}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1f6feb] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1a5fd0] dark:hover:bg-[#388bfd] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="h-4 w-4" />
            {isAR ? 'استيراد (.xlsx / .csv / .sav)' : 'Import (.xlsx / .csv / .sav)'}
          </button>
          <button
            type="button"
            onClick={() => handleExport('sav')}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1a7f37] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#156d2e] dark:bg-[#238636] dark:hover:bg-[#2ea043] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-4 w-4" />
            {isAR ? 'تصدير .sav' : 'Export .sav'}
          </button>
          <button
            type="button"
            onClick={() => handleExport('xlsx')}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-[#30363d] dark:bg-[#1c2128] dark:text-[#f0f6fc] dark:hover:bg-[#21262d] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isAR ? 'تصدير .xlsx' : 'Export .xlsx'}
          </button>
          <button
            type="button"
            onClick={() => handleExport('csv')}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-[#30363d] dark:bg-[#1c2128] dark:text-[#f0f6fc] dark:hover:bg-[#21262d] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isAR ? 'تصدير .csv' : 'Export .csv'}
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-[#30363d] dark:bg-[#161b22] dark:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5 dark:border-[#21262d]">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={onLoadSample} className={btnSecondary}>
              <FileSpreadsheet className="h-3.5 w-3.5 text-sky-600 dark:text-[#79c0ff]" />
              {isAR ? 'بيانات تجريبية (N=120)' : 'Demo Data (N=120)'}
            </button>
            <button type="button" onClick={onAddRow} className={btnSecondary}>
              <Plus className="h-3.5 w-3.5" />
              {isAR ? 'حالة' : 'Case'}
            </button>
            <button
              type="button"
              onClick={() => {
                setNewColName(`Var_${columns.length + 1}`);
                setAddingCol((prev) => !prev);
              }}
              className={btnSecondary}
            >
              <Plus className="h-3.5 w-3.5" />
              {isAR ? 'متغير' : 'Variable'}
            </button>
            <button
              type="button"
              onClick={() => setActiveTool((t) => (t === 'dictionary' ? 'none' : 'dictionary'))}
              className={`${btnSecondary} ${activeTool === 'dictionary' ? 'border-sky-400 bg-sky-50 text-sky-700 dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-300' : ''}`}
            >
              <BookMarked className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
              {isAR ? 'قاموس المتغيرات' : 'Dictionary'}
            </button>
            <button
              type="button"
              onClick={() => setActiveTool((t) => (t === 'recode' ? 'none' : 'recode'))}
              className={`${btnSecondary} ${activeTool === 'recode' ? 'border-sky-400 bg-sky-50 text-sky-700 dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-300' : ''}`}
            >
              <Calculator className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              {isAR ? 'تكويد / مركّب' : 'Recode / Compute'}
            </button>
            <button
              type="button"
              onClick={() => setActiveTool((t) => (t === 'exclude' ? 'none' : 'exclude'))}
              className={`${btnSecondary} ${activeTool === 'exclude' ? 'border-amber-400 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300' : ''}`}
            >
              <FilterX className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              {isAR ? 'تصفية / استبعاد' : 'Filter / Exclude'}
            </button>
            <button
              type="button"
              onClick={onClearDataset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-[#f85149]/40 dark:bg-[#f85149]/10 dark:text-[#ff7b72] dark:hover:bg-[#f85149]/20 whitespace-nowrap cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {isAR ? 'مسح' : 'Clear'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-[#6e7681]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder={isAR ? 'بحث في الحالات...' : 'Filter cases...'}
                className="w-40 rounded-lg border border-slate-200 bg-slate-50 py-1.5 ps-8 pe-3 text-xs text-slate-900 placeholder-slate-400 focus:border-[#1f6feb] focus:bg-white focus:outline-none dark:border-[#30363d] dark:bg-[#0d1117] dark:text-[#f0f6fc] dark:placeholder-[#6e7681]"
              />
            </div>
            <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-[#8b949e]">
              {isAR ? 'صفحة' : 'Page'} {columns.length ? currentPage : 0} /{' '}
              {columns.length ? totalPages : 0} · {filteredIndexedRows.length}{' '}
              {isAR ? 'صف' : 'rows'}
            </span>
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-[#30363d] dark:bg-[#1c2128] dark:text-[#f0f6fc] dark:hover:bg-[#21262d] cursor-pointer"
            >
              {isAR ? 'السابق' : 'Prev'}
            </button>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-[#30363d] dark:bg-[#1c2128] dark:text-[#f0f6fc] dark:hover:bg-[#21262d] cursor-pointer"
            >
              {isAR ? 'التالي' : 'Next'}
            </button>
          </div>
        </div>

        {addingCol && (
          <form
            onSubmit={handleCreateColumn}
            className="mt-3 flex flex-wrap items-center gap-2 border-b border-slate-100 pb-3 dark:border-[#21262d]"
          >
            <input
              type="text"
              value={newColName}
              onChange={(e) => setNewColName(e.target.value)}
              placeholder={isAR ? 'اسم المتغير (مثال: Satisfaction_Total)' : 'Variable name (e.g. Satisfaction_Total)'}
              className="w-64 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-[#1f6feb] focus:outline-none dark:border-[#30363d] dark:bg-[#0d1117] dark:text-[#f0f6fc]"
              autoFocus
            />
            <button
              type="submit"
              className="rounded-lg bg-[#1f6feb] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1a5fd0] cursor-pointer"
            >
              {isAR ? 'إنشاء المتغير' : 'Create Variable'}
            </button>
            <button
              type="button"
              onClick={() => setAddingCol(false)}
              className={btnSecondary}
            >
              {isAR ? 'إلغاء' : 'Cancel'}
            </button>
          </form>
        )}

        {/* Variable Dictionary Drawer */}
        {activeTool === 'dictionary' && columns.length > 0 && (
          <div className="mt-3 rounded-lg border border-indigo-200 bg-indigo-50/40 p-4 dark:border-indigo-500/35 dark:bg-indigo-500/10">
            <div className="mb-2.5 flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-900 dark:text-[#f0f6fc]">
                {isAR ? 'قاموس المتغيرات ومستويات القياس' : 'Variable Dictionary & Measurement Levels'}
              </h3>
              <button type="button" onClick={() => setActiveTool('none')} className={btnSecondary}>
                {isAR ? 'إغلاق' : 'Close'}
              </button>
            </div>
            <div className="max-h-56 overflow-auto rounded-lg border border-slate-200 bg-white dark:border-[#30363d] dark:bg-[#0d1117]">
              <table className="w-full border-collapse text-start text-xs">
                <thead className="bg-slate-100 dark:bg-[#1c2128]">
                  <tr>
                    <th className="border-b border-slate-200 px-3 py-2 text-start font-semibold dark:border-[#30363d]">{isAR ? 'المتغير' : 'Variable'}</th>
                    <th className="border-b border-slate-200 px-3 py-2 text-start font-semibold dark:border-[#30363d]">{isAR ? 'الوصف (Label)' : 'Label'}</th>
                    <th className="border-b border-slate-200 px-3 py-2 text-start font-semibold dark:border-[#30363d]">{isAR ? 'المقياس' : 'Measure'}</th>
                    <th className="border-b border-slate-200 px-3 py-2 text-start font-semibold dark:border-[#30363d]">{isAR ? 'تسميات القيم' : 'Value Labels'}</th>
                  </tr>
                </thead>
                <tbody>
                  {columns.map((c) => (
                    <tr key={c.name} className="border-b border-slate-100 dark:border-[#21262d]">
                      <td dir="ltr" className="px-3 py-1.5 font-mono font-semibold text-slate-900 dark:text-[#f0f6fc]">{c.name}</td>
                      <td className="px-2 py-1.5">
                        <input
                          type="text"
                          value={c.label || ''}
                          onChange={(e) => handleDictFieldChange(c.name, { label: e.target.value })}
                          placeholder={c.name}
                          className="w-full rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs dark:border-[#30363d] dark:bg-[#161b22] dark:text-[#f0f6fc]"
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <select
                          value={c.measure || (c.type === 'numeric' ? 'scale' : 'nominal')}
                          onChange={(e) => handleDictFieldChange(c.name, { measure: e.target.value as VariableMeasure })}
                          className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs dark:border-[#30363d] dark:bg-[#161b22] dark:text-[#f0f6fc]"
                        >
                          <option value="scale">Scale</option>
                          <option value="ordinal">Ordinal</option>
                          <option value="nominal">Nominal</option>
                        </select>
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          type="text"
                          dir="ltr"
                          value={c.valueLabels || ''}
                          onChange={(e) => handleDictFieldChange(c.name, { valueLabels: e.target.value })}
                          placeholder="1=Control, 2=Intervention"
                          className="w-full rounded border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-xs dark:border-[#30363d] dark:bg-[#161b22] dark:text-[#f0f6fc]"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Recode & Composite Variable Drawer */}
        {activeTool === 'recode' && columns.length > 0 && (
          <div className="mt-3 grid grid-cols-1 gap-4 rounded-lg border border-emerald-200 bg-emerald-50/40 p-4 dark:border-emerald-500/35 dark:bg-emerald-500/10 lg:grid-cols-2">
            <div className="space-y-2.5">
              <h3 className="text-xs font-bold text-slate-900 dark:text-[#f0f6fc]">
                {isAR ? 'تحويل الفئات النصية إلى أكواد رقمية (Recode)' : 'Recode Categorical Variable to Numeric Codes'}
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={recodeSource || strCols[0]?.name || ''}
                  onChange={(e) => setRecodeSource(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-[#30363d] dark:bg-[#0d1117] dark:text-[#f0f6fc]"
                >
                  {strCols.length ? (
                    strCols.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)
                  ) : (
                    <option value="">{isAR ? 'لا توجد متغيرات نصية' : 'No string columns'}</option>
                  )}
                </select>
                <button
                  type="button"
                  onClick={handleAutoRecode}
                  className="rounded-lg bg-[#1a7f37] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#156d2e] cursor-pointer"
                >
                  {isAR ? 'توليد عمود الأكواد' : 'Create _Code Variable'}
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-xs font-bold text-slate-900 dark:text-[#f0f6fc]">
                {isAR ? 'حساب متغير مركّب (المتوسط / المجموع)' : 'Compute Composite Variable (Mean / Sum)'}
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={compositeName}
                  onChange={(e) => setCompositeName(e.target.value)}
                  placeholder="Scale_Total"
                  className="w-36 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-[#30363d] dark:bg-[#0d1117] dark:text-[#f0f6fc]"
                />
                <select
                  value={compositeMode}
                  onChange={(e) => setCompositeMode(e.target.value as 'mean' | 'sum')}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-[#30363d] dark:bg-[#0d1117] dark:text-[#f0f6fc]"
                >
                  <option value="mean">{isAR ? 'المتوسط (Mean)' : 'Row Mean'}</option>
                  <option value="sum">{isAR ? 'المجموع (Sum)' : 'Row Sum'}</option>
                </select>
                <button
                  type="button"
                  onClick={handleComputeComposite}
                  className="rounded-lg bg-[#1f6feb] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1a5fd0] cursor-pointer"
                >
                  {isAR ? 'حساب وإضافة' : 'Compute Variable'}
                </button>
              </div>
              <div className="flex max-h-24 flex-wrap gap-2 overflow-y-auto rounded border border-slate-200 bg-white p-2 dark:border-[#30363d] dark:bg-[#0d1117]">
                {numCols.map((c) => (
                  <label key={c.name} className="flex cursor-pointer items-center gap-1 text-[11px] dark:text-[#f0f6fc]">
                    <input
                      type="checkbox"
                      checked={compositeItems.includes(c.name)}
                      onChange={() =>
                        setCompositeItems((prev) =>
                          prev.includes(c.name) ? prev.filter((x) => x !== c.name) : [...prev, c.name]
                        )
                      }
                      className="accent-[#1f6feb]"
                    />
                    <span dir="ltr">{c.name}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Filter & Exclude Cases Drawer */}
        {activeTool === 'exclude' && columns.length > 0 && (
          <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50/40 p-4 dark:border-amber-500/35 dark:bg-amber-500/10 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-900 dark:text-[#f0f6fc]">
                {isAR ? 'معايير التصفية واستبعاد الحالات (موثقة في السجل)' : 'Filter & Case Exclusion Criteria (Audit Logged)'}
              </h3>
              <button type="button" onClick={() => setActiveTool('none')} className={btnSecondary}>
                {isAR ? 'إغلاق' : 'Close'}
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
              <select
                value={excludeMode}
                onChange={(e) => setExcludeMode(e.target.value as 'missing_pct' | 'match_value')}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-[#30363d] dark:bg-[#0d1117] dark:text-[#f0f6fc]"
              >
                <option value="missing_pct">{isAR ? 'نسبة القيم المفقودة > %' : 'Missingness % Exceeds'}</option>
                <option value="match_value">{isAR ? 'تطابق قيمة محددة' : 'Column Matches Value'}</option>
              </select>

              {excludeMode === 'missing_pct' ? (
                <input
                  type="number"
                  min={5}
                  max={95}
                  value={missingThresholdPct}
                  onChange={(e) => setMissingThresholdPct(Number(e.target.value) || 30)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-[#30363d] dark:bg-[#0d1117] dark:text-[#f0f6fc]"
                />
              ) : (
                <>
                  <select
                    value={excludeCol || columns[0]?.name || ''}
                    onChange={(e) => setExcludeCol(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-[#30363d] dark:bg-[#0d1117] dark:text-[#f0f6fc]"
                  >
                    {columns.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                  </select>
                  <input
                    type="text"
                    value={excludeVal}
                    onChange={(e) => setExcludeVal(e.target.value)}
                    placeholder={isAR ? 'القيمة المستبعدة' : 'Value to exclude'}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-[#30363d] dark:bg-[#0d1117] dark:text-[#f0f6fc]"
                  />
                </>
              )}

              <input
                type="text"
                value={excludeReason}
                onChange={(e) => setExcludeReason(e.target.value)}
                placeholder={isAR ? 'سبب الاستبعاد (للتوثيق)' : 'Documented exclusion reason'}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-[#30363d] dark:bg-[#0d1117] dark:text-[#f0f6fc]"
              />
            </div>
            <button
              type="button"
              onClick={handleExcludeRows}
              className="rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 cursor-pointer"
            >
              {isAR ? 'تطبيق الاستبعاد وتحديث النسخة' : 'Apply Exclusion & Bump Dataset Version'}
            </button>
          </div>
        )}

        {!columns.length ? (
          <div className="py-14 text-center">
            <p className="text-base font-semibold text-slate-900 dark:text-[#f0f6fc]">
              {isAR ? 'لا توجد بيانات محمّلة بعد' : 'No dataset loaded yet'}
            </p>
            <p className="mx-auto mt-1.5 max-w-lg text-sm text-slate-600 dark:text-[#8b949e]">
              {isAR
                ? 'استورد ملف Excel أو CSV أو SPSS (.sav)، أو أنشئ بيانات محاكاة من تبويب محاكي البيانات، أو حمّل البيانات التجريبية الجاهزة.'
                : 'Import an Excel, CSV, or SPSS (.sav) dataset, generate simulated research data in Data Simulator, or load the built-in demo study dataset.'}
            </p>
            <button
              type="button"
              onClick={onLoadSample}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#1f6feb] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1a5fd0] dark:hover:bg-[#388bfd] cursor-pointer"
            >
              {isAR ? 'تحميل بيانات دراسة تجريبية (N=120)' : 'Load Sample Research Dataset (N=120)'}
            </button>
          </div>
        ) : (
          <div
            dir="ltr"
            className="mt-3.5 max-h-[520px] overflow-auto rounded-lg border border-slate-200 bg-white dark:border-[#30363d] dark:bg-[#0d1117]"
          >
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-[#1c2128]">
                <tr>
                  <th className="w-12 border-b border-r border-slate-200 px-3 py-2.5 font-mono text-slate-500 dark:border-[#30363d] dark:text-[#6e7681]">
                    #
                  </th>
                  {columns.map((c) => (
                    <th
                      key={c.name}
                      className="border-b border-r border-slate-200 px-3 py-2.5 font-semibold text-slate-800 whitespace-nowrap dark:border-[#30363d] dark:text-[#f0f6fc]"
                    >
                      <span>{c.name}</span>
                      <span className="ml-1.5 font-mono text-[10px] font-normal text-slate-400 dark:text-[#6e7681]">
                        {c.type === 'numeric' ? 'NUM' : 'STR'}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pageRows.map(({ r, idx }) => (
                  <tr
                    key={idx}
                    className="hover:bg-sky-50/70 dark:hover:bg-[#1f6feb]/10"
                  >
                    <td className="border-b border-r border-slate-100 px-3 py-2 font-mono text-slate-400 tabular-nums dark:border-[#21262d] dark:text-[#6e7681]">
                      {idx + 1}
                    </td>
                    {columns.map((c) => {
                      const val = r[c.name];
                      const isMissing =
                        val === null || val === undefined || String(val).trim() === '';
                      const isEditing =
                        editingCell?.row === idx && editingCell?.col === c.name;

                      return (
                        <td
                          key={c.name}
                          onDoubleClick={() => beginEdit(idx, c.name, val)}
                          className={`max-w-[220px] truncate border-b border-r border-slate-100 px-3 py-2 cursor-cell whitespace-nowrap dark:border-[#21262d] ${
                            c.type === 'numeric' ? 'font-mono tabular-nums' : ''
                          } ${
                            isMissing
                              ? 'bg-rose-50 text-rose-600 italic dark:bg-[#f85149]/10 dark:text-[#ff7b72]'
                              : 'text-slate-800 dark:text-[#f0f6fc]'
                          }`}
                        >
                          {isEditing ? (
                            <input
                              type="text"
                              value={editValue}
                              onChange={(e) => setEditValue(e.target.value)}
                              onBlur={() => commitEdit(true)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitEdit(true);
                                if (e.key === 'Escape') commitEdit(false);
                              }}
                              autoFocus
                              className="w-full min-w-[72px] rounded border border-[#1f6feb] bg-white px-1.5 py-0.5 font-mono text-xs text-slate-900 focus:outline-none dark:bg-[#161b22] dark:text-[#f0f6fc]"
                            />
                          ) : isMissing ? (
                            'MISSING'
                          ) : (
                            String(val)
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p className="mt-2.5 text-xs text-slate-500 dark:text-[#6e7681]">
          {isAR
            ? 'انقر نقراً مزدوجاً على أي خلية للتعديل المباشر. اضغط Enter للحفظ أو Esc للإلغاء. القيم الفارغة تُعلّم كـ MISSING وتظهر فوراً في نسبة اكتمال البيانات.'
            : 'Double-click any cell to edit live. Press Enter to commit or Esc to cancel. Empty values are flagged as MISSING and immediately reflected in Data Completeness.'}
        </p>
      </div>
    </div>
  );
};
