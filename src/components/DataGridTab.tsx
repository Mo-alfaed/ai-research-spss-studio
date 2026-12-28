import React, { useMemo, useRef, useState } from 'react';
import { Download, FileSpreadsheet, Plus, Search, Table2, Trash2, Upload } from 'lucide-react';
import { DataCell, DataColumn, DataRow, OutputLang } from '../types/research';
import { exportDatasetFile, importDatasetFile } from '../utils/datasetHelpers';

interface DataGridTabProps {
  columns: DataColumn[];
  rows: DataRow[];
  outputLang: OutputLang;
  onSetDataset: (columns: DataColumn[], rows: DataRow[]) => void;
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
  outputLang,
  onSetDataset,
  onUpdateCell,
  onAddRow,
  onAddColumn,
  onClearDataset,
  onLoadSample,
  onNotify,
}) => {
  const isAR = outputLang === 'AR';
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [editingCell, setEditingCell] = useState<{ row: number; col: string } | null>(null);
  const [editValue, setEditValue] = useState('');
  const [addingCol, setAddingCol] = useState(false);
  const [newColName, setNewColName] = useState('');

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
      onSetDataset(result.columns, result.rows);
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

  const btnSecondary =
    'inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-[#30363d] dark:bg-[#1c2128] dark:text-[#f0f6fc] dark:hover:bg-[#21262d] whitespace-nowrap cursor-pointer';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-sky-200 bg-sky-50 text-sky-600 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-400">
            <Table2 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-[#f0f6fc]">
              {isAR ? 'جدول البيانات — مساحة العمل التفاعلية' : 'Data Grid — Editable Workspace'}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-[#8b949e]">
              {isAR
                ? 'استورد ملفات Excel (.xlsx) أو CSV (.csv) أو SPSS (.sav)، وانقر نقراً مزدوجاً على أي خلية للتعديل الفوري ثم صدّر بصيغة .sav أو .xlsx.'
                : 'Import Excel (.xlsx), CSV (.csv), or SPSS (.sav) files, double-click any cell to edit live, and export back to .sav or .xlsx.'}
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
              {isAR ? 'تحميل بيانات تجريبية (N=120)' : 'Load Demo Data (N=120)'}
            </button>
            <button type="button" onClick={onAddRow} className={btnSecondary}>
              <Plus className="h-3.5 w-3.5" />
              {isAR ? 'إضافة حالة' : 'Add Case'}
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
              {isAR ? 'إضافة متغير' : 'Add Variable'}
            </button>
            <button
              type="button"
              onClick={onClearDataset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-[#f85149]/40 dark:bg-[#f85149]/10 dark:text-[#ff7b72] dark:hover:bg-[#f85149]/20 whitespace-nowrap cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {isAR ? 'مسح الجدول' : 'Clear Workspace'}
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
                placeholder={isAR ? 'تصفية الحالات...' : 'Filter cases...'}
                className="w-44 rounded-lg border border-slate-200 bg-slate-50 py-1.5 ps-8 pe-3 text-xs text-slate-900 placeholder-slate-400 focus:border-[#1f6feb] focus:bg-white focus:outline-none dark:border-[#30363d] dark:bg-[#0d1117] dark:text-[#f0f6fc] dark:placeholder-[#6e7681]"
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
