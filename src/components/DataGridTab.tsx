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
  canEditData?: boolean;
  canExportData?: boolean;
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
  canEditData = true,
  canExportData = true,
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

  const warnReadOnly = () => {
    onNotify(
      isAR
        ? 'حسابك الحالي للعرض فقط ولا يملك صلاحية تعديل البيانات.'
        : 'Read-only account: you do not have permission to modify dataset records.',
      'warning'
    );
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!canEditData) {
      warnReadOnly();
      return;
    }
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
    if (!canExportData) {
      onNotify(
        isAR
          ? 'حسابك لا يملك صلاحية تصدير البيانات.'
          : 'Your account does not have permission to export datasets.',
        'error'
      );
      return;
    }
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
    if (!canEditData) {
      warnReadOnly();
      return;
    }
    setEditingCell({ row: rowIndex, col: colName });
    setEditValue(currentVal === undefined || currentVal === null ? '' : String(currentVal));
  };

  const commitEdit = (save: boolean) => {
    if (!editingCell) return;
    if (save && canEditData) {
      const trimmed = editValue.trim();
      const numVal = Number(trimmed);
      const parsed: DataCell =
        trimmed === '' ? '' : Number.isFinite(numVal) ? numVal : trimmed;
      onUpdateCell(editingCell.row, editingCell.col, parsed);
    }
    setEditingCell(null);
  };

  const handleCreateColumn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditData) {
      warnReadOnly();
      return;
    }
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
    if (!canEditData) return;
    const nextCols = columns.map((c) => (c.name === colName ? { ...c, ...patch } : c));
    onUpdateColumns(nextCols);
  };

  const handleAutoRecode = () => {
    if (!canEditData) {
      warnReadOnly();
      return;
    }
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
    if (!canEditData) {
      warnReadOnly();
      return;
    }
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
    if (!canEditData) {
      warnReadOnly();
      return;
    }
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
    'inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer';

  const strCols = columns.filter((c) => c.type === 'string' && c.name !== 'ID');
  const numCols = columns.filter((c) => c.type === 'numeric' && c.name !== 'ID');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-400">
            <Table2 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {isAR ? 'جدول البيانات، قاموس المتغيرات والتكويد' : 'Data Grid, Dictionary & Coding'}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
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
            disabled={!canEditData}
            onClick={() => (canEditData ? fileInputRef.current?.click() : warnReadOnly())}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed dark:bg-blue-600 dark:hover:bg-blue-500 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="h-4 w-4" />
            {isAR ? 'استيراد (.xlsx / .csv / .sav)' : 'Import (.xlsx / .csv / .sav)'}
          </button>
          <button
            type="button"
            disabled={!canExportData}
            onClick={() => handleExport('sav')}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-50 disabled:cursor-not-allowed dark:bg-emerald-600 dark:hover:bg-emerald-500 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-4 w-4" />
            {isAR ? 'تصدير .sav' : 'Export .sav'}
          </button>
          <button
            type="button"
            disabled={!canExportData}
            onClick={() => handleExport('xlsx')}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isAR ? 'تصدير .xlsx' : 'Export .xlsx'}
          </button>
          <button
            type="button"
            disabled={!canExportData}
            onClick={() => handleExport('csv')}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isAR ? 'تصدير .csv' : 'Export .csv'}
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!canEditData}
              onClick={() => (canEditData ? onLoadSample() : warnReadOnly())}
              className={btnSecondary}
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
              {isAR ? 'بيانات تجريبية (N=120)' : 'Demo Data (N=120)'}
            </button>
            <button
              type="button"
              disabled={!canEditData}
              onClick={() => (canEditData ? onAddRow() : warnReadOnly())}
              className={btnSecondary}
            >
              <Plus className="h-3.5 w-3.5" />
              {isAR ? 'حالة' : 'Case'}
            </button>
            <button
              type="button"
              disabled={!canEditData}
              onClick={() => {
                if (!canEditData) {
                  warnReadOnly();
                  return;
                }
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
              className={`${btnSecondary} ${activeTool === 'dictionary' ? 'border-blue-400 bg-blue-50 text-blue-700 dark:border-blue-500/40 dark:bg-blue-500/15 dark:text-blue-300' : ''}`}
            >
              <BookMarked className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
              {isAR ? 'قاموس المتغيرات' : 'Dictionary'}
            </button>
            <button
              type="button"
              disabled={!canEditData}
              onClick={() => (canEditData ? setActiveTool((t) => (t === 'recode' ? 'none' : 'recode')) : warnReadOnly())}
              className={`${btnSecondary} ${activeTool === 'recode' ? 'border-blue-400 bg-blue-50 text-blue-700 dark:border-blue-500/40 dark:bg-blue-500/15 dark:text-blue-300' : ''}`}
            >
              <Calculator className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              {isAR ? 'تكويد / مركّب' : 'Recode / Compute'}
            </button>
            <button
              type="button"
              disabled={!canEditData}
              onClick={() => (canEditData ? setActiveTool((t) => (t === 'exclude' ? 'none' : 'exclude')) : warnReadOnly())}
              className={`${btnSecondary} ${activeTool === 'exclude' ? 'border-amber-400 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300' : ''}`}
            >
              <FilterX className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              {isAR ? 'تصفية / استبعاد' : 'Filter / Exclude'}
            </button>
            <button
              type="button"
              disabled={!canEditData}
              onClick={() => (canEditData ? onClearDataset() : warnReadOnly())}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 disabled:cursor-not-allowed dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-500/20 whitespace-nowrap cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {isAR ? 'مسح' : 'Clear'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder={isAR ? 'بحث في الحالات...' : 'Filter cases...'}
                className="w-40 rounded-lg border border-slate-200 bg-slate-50 py-1.5 ps-8 pe-3 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder-slate-500"
              />
            </div>
            <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
              {isAR ? 'صفحة' : 'Page'} {columns.length ? currentPage : 0} /{' '}
              {columns.length ? totalPages : 0} · {filteredIndexedRows.length}{' '}
              {isAR ? 'صف' : 'rows'}
            </span>
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 cursor-pointer"
            >
              {isAR ? 'السابق' : 'Prev'}
            </button>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 cursor-pointer"
            >
              {isAR ? 'التالي' : 'Next'}
            </button>
          </div>
        </div>

        {addingCol && (
          <form
            onSubmit={handleCreateColumn}
            className="mt-3 flex flex-wrap items-center gap-2 border-b border-slate-100 pb-3 dark:border-slate-800"
          >
            <input
              type="text"
              value={newColName}
              onChange={(e) => setNewColName(e.target.value)}
              placeholder={isAR ? 'اسم المتغير (مثال: Satisfaction_Total)' : 'Variable name (e.g. Satisfaction_Total)'}
              className="w-64 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              autoFocus
            />
            <button
              type="submit"
              className="rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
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
              <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                {isAR ? 'قاموس المتغيرات ومستويات القياس' : 'Variable Dictionary & Measurement Levels'}
              </h3>
              <button type="button" onClick={() => setActiveTool('none')} className={btnSecondary}>
                {isAR ? 'إغلاق' : 'Close'}
              </button>
            </div>
            <div className="max-h-56 overflow-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
              <table className="w-full border-collapse text-start text-xs">
                <thead className="bg-slate-100 dark:bg-slate-900">
                  <tr>
                    <th className="border-b border-slate-200 px-3 py-2 text-start font-semibold dark:border-slate-800">{isAR ? 'المتغير' : 'Variable'}</th>
                    <th className="border-b border-slate-200 px-3 py-2 text-start font-semibold dark:border-slate-800">{isAR ? 'الوصف (Label)' : 'Label'}</th>
                    <th className="border-b border-slate-200 px-3 py-2 text-start font-semibold dark:border-slate-800">{isAR ? 'المقياس' : 'Measure'}</th>
                    <th className="border-b border-slate-200 px-3 py-2 text-start font-semibold dark:border-slate-800">{isAR ? 'تسميات القيم' : 'Value Labels'}</th>
                  </tr>
                </thead>
                <tbody>
                  {columns.map((c) => (
                    <tr key={c.name} className="border-b border-slate-100 dark:border-slate-800/80">
                      <td dir="ltr" className="px-3 py-1.5 font-mono font-semibold text-slate-900 dark:text-slate-100">{c.name}</td>
                      <td className="px-2 py-1.5">
                        <input
                          type="text"
                          disabled={!canEditData}
                          value={c.label || ''}
                          onChange={(e) => handleDictFieldChange(c.name, { label: e.target.value })}
                          placeholder={c.name}
                          className="w-full rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <select
                          disabled={!canEditData}
                          value={c.measure || (c.type === 'numeric' ? 'scale' : 'nominal')}
                          onChange={(e) => handleDictFieldChange(c.name, { measure: e.target.value as VariableMeasure })}
                          className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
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
                          disabled={!canEditData}
                          value={c.valueLabels || ''}
                          onChange={(e) => handleDictFieldChange(c.name, { valueLabels: e.target.value })}
                          placeholder="1=Control, 2=Intervention"
                          className="w-full rounded border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-xs disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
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
              <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                {isAR ? 'تحويل الفئات النصية إلى أكواد رقمية (Recode)' : 'Recode Categorical Variable to Numeric Codes'}
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={recodeSource || strCols[0]?.name || ''}
                  onChange={(e) => setRecodeSource(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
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
                  className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                >
                  {isAR ? 'توليد عمود الأكواد' : 'Create _Code Variable'}
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                {isAR ? 'حساب متغير مركّب (المتوسط / المجموع)' : 'Compute Composite Variable (Mean / Sum)'}
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={compositeName}
                  onChange={(e) => setCompositeName(e.target.value)}
                  placeholder="Scale_Total"
                  className="w-36 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <select
                  value={compositeMode}
                  onChange={(e) => setCompositeMode(e.target.value as 'mean' | 'sum')}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="mean">{isAR ? 'المتوسط (Mean)' : 'Row Mean'}</option>
                  <option value="sum">{isAR ? 'المجموع (Sum)' : 'Row Sum'}</option>
                </select>
                <button
                  type="button"
                  onClick={handleComputeComposite}
                  className="rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                >
                  {isAR ? 'حساب وإضافة' : 'Compute Variable'}
                </button>
              </div>
              <div className="flex max-h-24 flex-wrap gap-2 overflow-y-auto rounded border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-950">
                {numCols.map((c) => (
                  <label key={c.name} className="flex cursor-pointer items-center gap-1 text-[11px] dark:text-slate-100">
                    <input
                      type="checkbox"
                      checked={compositeItems.includes(c.name)}
                      onChange={() =>
                        setCompositeItems((prev) =>
                          prev.includes(c.name) ? prev.filter((x) => x !== c.name) : [...prev, c.name]
                        )
                      }
                      className="accent-blue-700"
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
              <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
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
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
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
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              ) : (
                <>
                  <select
                    value={excludeCol || columns[0]?.name || ''}
                    onChange={(e) => setExcludeCol(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {columns.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                  </select>
                  <input
                    type="text"
                    value={excludeVal}
                    onChange={(e) => setExcludeVal(e.target.value)}
                    placeholder={isAR ? 'القيمة المستبعدة' : 'Value to exclude'}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </>
              )}

              <input
                type="text"
                value={excludeReason}
                onChange={(e) => setExcludeReason(e.target.value)}
                placeholder={isAR ? 'سبب الاستبعاد (للتوثيق)' : 'Documented exclusion reason'}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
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
            <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {isAR ? 'لا توجد بيانات محمّلة بعد' : 'No dataset loaded yet'}
            </p>
            <p className="mx-auto mt-1.5 max-w-lg text-sm text-slate-600 dark:text-slate-400">
              {isAR
                ? 'استورد ملف Excel أو CSV أو SPSS (.sav)، أو أنشئ بيانات محاكاة من تبويب محاكي البيانات، أو حمّل البيانات التجريبية الجاهزة.'
                : 'Import an Excel, CSV, or SPSS (.sav) dataset, generate simulated research data in Data Simulator, or load the built-in demo study dataset.'}
            </p>
            {canEditData && (
              <button
                type="button"
                onClick={onLoadSample}
                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
              >
                {isAR ? 'تحميل بيانات دراسة تجريبية (N=120)' : 'Load Sample Research Dataset (N=120)'}
              </button>
            )}
          </div>
        ) : (
          <div
            dir="ltr"
            className="mt-3.5 max-h-[520px] overflow-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950"
          >
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-900">
                <tr>
                  <th className="w-12 border-b border-r border-slate-200 px-3 py-2.5 font-mono text-slate-500 dark:border-slate-800 dark:text-slate-500">
                    #
                  </th>
                  {columns.map((c) => (
                    <th
                      key={c.name}
                      className="border-b border-r border-slate-200 px-3 py-2.5 font-semibold text-slate-800 whitespace-nowrap dark:border-slate-800 dark:text-slate-100"
                    >
                      <span>{c.name}</span>
                      <span className="ml-1.5 font-mono text-[10px] font-normal text-slate-400 dark:text-slate-500">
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
                    className="hover:bg-blue-50/60 dark:hover:bg-blue-500/10"
                  >
                    <td className="border-b border-r border-slate-100 px-3 py-2 font-mono text-slate-400 tabular-nums dark:border-slate-800/80 dark:text-slate-500">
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
                          className={`max-w-[220px] truncate border-b border-r border-slate-100 px-3 py-2 whitespace-nowrap dark:border-slate-800/80 ${
                            canEditData ? 'cursor-cell' : 'cursor-default'
                          } ${
                            c.type === 'numeric' ? 'font-mono tabular-nums' : ''
                          } ${
                            isMissing
                              ? 'bg-rose-50 text-rose-600 italic dark:bg-rose-500/10 dark:text-rose-400'
                              : 'text-slate-800 dark:text-slate-100'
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
                              className="w-full min-w-[72px] rounded border border-blue-600 bg-white px-1.5 py-0.5 font-mono text-xs text-slate-900 focus:outline-none dark:bg-[#111827] dark:text-slate-100"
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

        <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400">
          {canEditData
            ? isAR
              ? 'انقر نقراً مزدوجاً على أي خلية للتعديل المباشر. اضغط Enter للحفظ أو Esc للإلغاء. القيم الفارغة تُعلّم كـ MISSING وتظهر فوراً في نسبة اكتمال البيانات.'
              : 'Double-click any cell to edit live. Press Enter to commit or Esc to cancel. Empty values are flagged as MISSING and immediately reflected in Data Completeness.'
            : isAR
              ? 'وضع القراءة فقط مفعّل لهذا الحساب — يمكنك البحث واستعراض المتغيرات والقاموس دون تعديل الخلايا.'
              : 'Read-only mode active for this account — you may filter and inspect rows or dictionary metadata without editing.'}
        </p>
      </div>
    </div>
  );
};
