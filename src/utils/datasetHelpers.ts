import * as XLSX from 'xlsx';
import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import {
  AuditResultRow,
  DataColumn,
  DataRow,
  OutputLang,
  ReliabilitySummary,
  SimVariableDef,
  StudyDesignType,
} from '../types/research';
import { parseSAV, writeSAV } from './spssBinary';
import { calcMeanSD, randNormal } from './statsMath';

export function inferColumnTypes(columns: DataColumn[], rows: DataRow[]): DataColumn[] {
  return columns.map((col) => {
    let numCount = 0;
    let validCount = 0;
    for (const row of rows) {
      const raw = row[col.name];
      if (raw !== null && raw !== undefined && String(raw).trim() !== '') {
        validCount++;
        if (!isNaN(Number(raw))) numCount++;
      }
    }
    return {
      name: col.name,
      type: validCount > 0 && numCount === validCount ? 'numeric' : 'string',
    };
  });
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function importDatasetFile(
  file: File
): Promise<{ columns: DataColumn[]; rows: DataRow[] }> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const buf = await file.arrayBuffer();

  if (ext === 'sav') {
    const parsed = parseSAV(buf);
    return {
      columns: inferColumnTypes(parsed.columns, parsed.rows),
      rows: parsed.rows,
    };
  }

  if (ext === 'xlsx' || ext === 'xls' || ext === 'csv') {
    const wb = XLSX.read(buf, { type: 'array' });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const json = XLSX.utils.sheet_to_json<DataRow>(ws, { defval: '' });
    if (!json.length) {
      throw new Error('The uploaded file contains no data rows.');
    }
    const cols: DataColumn[] = Object.keys(json[0]).map((name) => ({
      name,
      type: 'string',
    }));
    return {
      columns: inferColumnTypes(cols, json),
      rows: json,
    };
  }

  throw new Error('Unsupported file format. Please upload .xlsx, .csv, or .sav.');
}

function csvEscape(v: unknown): string {
  const s = String(v ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function exportDatasetFile(
  format: 'sav' | 'xlsx' | 'csv',
  columns: DataColumn[],
  rows: DataRow[]
): void {
  const stamp = new Date().toISOString().slice(0, 10);
  if (format === 'xlsx') {
    const ordered = rows.map((r) => {
      const obj: DataRow = {};
      columns.forEach((c) => {
        obj[c.name] = r[c.name] ?? '';
      });
      return obj;
    });
    const ws = XLSX.utils.json_to_sheet(ordered);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'ResearchData');
    XLSX.writeFile(wb, `AI_Research_Data_${stamp}.xlsx`);
  } else if (format === 'csv') {
    const header = columns.map((c) => csvEscape(c.name)).join(',');
    const lines = rows.map((r) => columns.map((c) => csvEscape(r[c.name] ?? '')).join(','));
    const csv = '\uFEFF' + [header, ...lines].join('\r\n');
    downloadBlob(
      new Blob([csv], { type: 'text/csv;charset=utf-8;' }),
      `AI_Research_Data_${stamp}.csv`
    );
  } else {
    const savBuffer = writeSAV(columns, rows);
    downloadBlob(
      new Blob([savBuffer], { type: 'application/octet-stream' }),
      `AI_Research_Data_${stamp}.sav`
    );
  }
}

export function generateLikertItemScores(
  targetMean: number,
  targetSD: number,
  minVal: number,
  maxVal: number,
  k: number
): { items: number[]; mean: number } {
  const latent = targetMean + randNormal() * (targetSD * 0.88);
  const itemNoiseSD = Math.max(0.25, targetSD * 0.52);
  const items: number[] = [];
  let sum = 0;
  for (let j = 0; j < k; j++) {
    const raw = Math.round(latent + randNormal() * itemNoiseSD);
    const clamped = Math.min(maxVal, Math.max(minVal, raw));
    items.push(clamped);
    sum += clamped;
  }
  return { items, mean: Number((sum / k).toFixed(2)) };
}

function sampleCategorical(catStr: string): string {
  const pairs = catStr.split(',').map((s) => {
    const [lbl, wt] = s.split(':');
    return { label: (lbl || 'Category').trim(), weight: Math.max(0.01, Number(wt) || 1) };
  });
  const total = pairs.reduce((s, p) => s + p.weight, 0);
  let r = Math.random() * total;
  for (const p of pairs) {
    r -= p.weight;
    if (r <= 0) return p.label;
  }
  return pairs[pairs.length - 1].label;
}

export function simulateResearchDataset(
  design: StudyDesignType,
  n: number,
  schema: SimVariableDef[]
): { columns: DataColumn[]; rows: DataRow[] } {
  const N = Math.max(5, Math.min(10000, Math.round(n)));
  const hasGroups = design === 'two_groups' || design === 'mixed';
  const hasTime = design === 'repeated' || design === 'mixed';
  const timepoints = hasTime ? ['Pre', 'Post', 'Post3M'] : [''];

  const colNames: string[] = ['ID'];
  if (hasGroups) colNames.push('Group');

  for (const v of schema) {
    if (v.type === 'categorical') {
      colNames.push(v.name);
    } else if (v.type === 'continuous') {
      if (!hasTime) colNames.push(v.name);
      else timepoints.forEach((tp) => colNames.push(`${v.name}_${tp}`));
    } else {
      if (!hasTime) {
        for (let j = 1; j <= v.items; j++) colNames.push(`${v.name}_Q${j}`);
        colNames.push(`${v.name}_Mean`);
      } else {
        timepoints.forEach((tp) => {
          for (let j = 1; j <= v.items; j++) colNames.push(`${v.name}_${tp}_Q${j}`);
          colNames.push(`${v.name}_${tp}_Mean`);
        });
      }
    }
  }

  const rows: DataRow[] = [];
  for (let i = 0; i < N; i++) {
    const row: DataRow = { ID: i + 1 };
    const isIntervention = hasGroups ? i >= Math.floor(N / 2) : design === 'repeated';
    if (hasGroups) row.Group = isIntervention ? 'Intervention' : 'Control';

    const subjectZ = randNormal();

    for (const v of schema) {
      if (v.type === 'categorical') {
        row[v.name] = sampleCategorical(v.categories);
      } else if (v.type === 'continuous') {
        if (!hasTime) {
          const shift = hasGroups && isIntervention ? v.shift : 0;
          row[v.name] = Number((v.mean + shift + randNormal() * v.sd).toFixed(2));
        } else {
          const base = v.mean + subjectZ * (v.sd * 0.72);
          const preVal = base + randNormal() * (v.sd * 0.68);
          const postShift = isIntervention ? v.shift : v.shift * 0.08;
          const post3mShift = isIntervention ? v.shift * 0.88 : v.shift * 0.05;
          row[`${v.name}_Pre`] = Number(preVal.toFixed(2));
          row[`${v.name}_Post`] = Number((base + postShift + randNormal() * (v.sd * 0.68)).toFixed(2));
          row[`${v.name}_Post3M`] = Number(
            (base + post3mShift + randNormal() * (v.sd * 0.68)).toFixed(2)
          );
        }
      } else {
        if (!hasTime) {
          const shift = hasGroups && isIntervention ? v.shift : 0;
          const res = generateLikertItemScores(v.mean + shift, v.sd, v.min, v.max, v.items);
          res.items.forEach((val, idx) => {
            row[`${v.name}_Q${idx + 1}`] = val;
          });
          row[`${v.name}_Mean`] = res.mean;
        } else {
          const tpShifts: Record<string, number> = {
            Pre: 0,
            Post: isIntervention ? v.shift : v.shift * 0.06,
            Post3M: isIntervention ? v.shift * 0.88 : v.shift * 0.04,
          };
          for (const tp of timepoints) {
            const res = generateLikertItemScores(
              v.mean + tpShifts[tp] + subjectZ * (v.sd * 0.45),
              v.sd * 0.85,
              v.min,
              v.max,
              v.items
            );
            res.items.forEach((val, idx) => {
              row[`${v.name}_${tp}_Q${idx + 1}`] = val;
            });
            row[`${v.name}_${tp}_Mean`] = res.mean;
          }
        }
      }
    }
    rows.push(row);
  }

  const cols = inferColumnTypes(
    colNames.map((name) => ({ name, type: 'string' })),
    rows
  );
  return { columns: cols, rows };
}

export function buildSampleDemoDataset(): { columns: DataColumn[]; rows: DataRow[] } {
  const N = 120;
  const cols: DataColumn[] = [
    { name: 'ID', type: 'numeric' },
    { name: 'Group', type: 'string' },
    { name: 'Gender', type: 'string' },
    { name: 'Age', type: 'numeric' },
    { name: 'Anxiety_Pre', type: 'numeric' },
    { name: 'Anxiety_Post', type: 'numeric' },
    { name: 'SAT_Q1', type: 'numeric' },
    { name: 'SAT_Q2', type: 'numeric' },
    { name: 'SAT_Q3', type: 'numeric' },
    { name: 'SAT_Q4', type: 'numeric' },
    { name: 'SAT_Q5', type: 'numeric' },
    { name: 'SAT_Mean', type: 'numeric' },
  ];

  const rows: DataRow[] = [];
  for (let i = 0; i < N; i++) {
    const isInt = i >= 60;
    const pre = Number((66 + randNormal() * 8.5).toFixed(1));
    const post = Number((pre + (isInt ? -11.5 : -1.2) + randNormal() * 4.5).toFixed(1));
    const sat = generateLikertItemScores(isInt ? 4.1 : 3.2, 0.65, 1, 5, 5);
    rows.push({
      ID: i + 1,
      Group: isInt ? 'Intervention' : 'Control',
      Gender: Math.random() < 0.54 ? 'Female' : 'Male',
      Age: Math.round(27 + randNormal() * 4.8),
      Anxiety_Pre: pre,
      Anxiety_Post: post,
      SAT_Q1: sat.items[0],
      SAT_Q2: sat.items[1],
      SAT_Q3: sat.items[2],
      SAT_Q4: sat.items[3],
      SAT_Q5: sat.items[4],
      SAT_Mean: sat.mean,
    });
  }

  // Intentional missing cells and extreme values to showcase Audit & Cleaning Lab
  rows[4].Anxiety_Pre = '';
  rows[19].Age = '';
  rows[52].Anxiety_Post = '';
  rows[11].Anxiety_Pre = 132.5;
  rows[88].Age = 78;

  return { columns: cols, rows };
}

export function downloadSimulationSchemaTemplate(): void {
  const sample = [
    {
      Name: 'Gender',
      Type: 'Categorical',
      Min: '',
      Max: '',
      Mean: '',
      SD: '',
      Items: '',
      Categories: 'Male:50, Female:50',
      Shift: 0,
    },
    {
      Name: 'Age',
      Type: 'Continuous',
      Min: '',
      Max: '',
      Mean: 28,
      SD: 5.5,
      Items: '',
      Categories: '',
      Shift: 0,
    },
    {
      Name: 'Knowledge',
      Type: 'Continuous',
      Min: '',
      Max: '',
      Mean: 55,
      SD: 8,
      Items: '',
      Categories: '',
      Shift: 14,
    },
    {
      Name: 'Satisfaction',
      Type: 'Likert',
      Min: 1,
      Max: 5,
      Mean: 3.0,
      SD: 0.75,
      Items: 6,
      Categories: '',
      Shift: 0.9,
    },
  ];
  const ws = XLSX.utils.json_to_sheet(sample);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Schema');
  XLSX.writeFile(wb, 'Simulation_Schema_Template.xlsx');
}

export async function parseSimulationSchemaExcel(file: File): Promise<SimVariableDef[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]], {
    defval: '',
  });
  if (!rows.length) throw new Error('Schema spreadsheet is empty.');

  const imported: SimVariableDef[] = [];
  for (const r of rows) {
    const name = String(r.Name ?? r.name ?? '').trim().replace(/\s+/g, '_');
    const rawType = String(r.Type ?? r.type ?? '').trim().toLowerCase();
    if (!name) continue;
    const id = `${name}_${Math.random().toString(36).slice(2, 8)}`;
    if (rawType.includes('cat')) {
      imported.push({
        id,
        type: 'categorical',
        name,
        categories: String(r.Categories ?? r.categories ?? 'A:50, B:50'),
      });
    } else if (rawType.includes('lik')) {
      const min = Number(r.Min ?? r.min ?? 1) || 1;
      const max = Math.max(min + 1, Number(r.Max ?? r.max ?? 5) || 5);
      imported.push({
        id,
        type: 'likert',
        name,
        items: Math.max(2, parseInt(String(r.Items ?? r.items ?? 5), 10) || 5),
        min,
        max,
        mean: Number(r.Mean ?? r.mean ?? 3) || 3,
        sd: Math.max(0.05, Number(r.SD ?? r.sd ?? 0.7) || 0.7),
        shift: Number(r.Shift ?? r.shift ?? 0) || 0,
      });
    } else {
      imported.push({
        id,
        type: 'continuous',
        name,
        mean: Number(r.Mean ?? r.mean ?? 50) || 50,
        sd: Math.max(0.05, Number(r.SD ?? r.sd ?? 10) || 10),
        shift: Number(r.Shift ?? r.shift ?? 0) || 0,
      });
    }
  }
  if (!imported.length) throw new Error('No valid variable rows found in schema.');
  return imported;
}

export interface DatasetStatsContext {
  summaryText: string;
  freqTables: { variable: string; valid: number; entries: { category: string; n: number; pct: string }[] }[];
  descRows: { variable: string; n: number; mean: string; sd: string; min: string; max: string }[];
}

export function buildDatasetStatsContext(
  columns: DataColumn[],
  rows: DataRow[],
  auditResults: AuditResultRow[],
  reliability: ReliabilitySummary | null
): DatasetStatsContext {
  if (!rows.length) {
    return { summaryText: 'No dataset loaded.', freqTables: [], descRows: [] };
  }

  const freqTables: DatasetStatsContext['freqTables'] = [];
  const descRows: DatasetStatsContext['descRows'] = [];

  for (const col of columns) {
    if (col.name === 'ID') continue;
    if (col.type === 'string') {
      const counts: Record<string, number> = {};
      let valid = 0;
      for (const r of rows) {
        const val = String(r[col.name] ?? '').trim();
        if (val) {
          counts[val] = (counts[val] || 0) + 1;
          valid++;
        }
      }
      freqTables.push({
        variable: col.name,
        valid,
        entries: Object.entries(counts).map(([category, n]) => ({
          category,
          n,
          pct: valid ? ((n / valid) * 100).toFixed(1) : '0.0',
        })),
      });
    } else {
      const vals: number[] = [];
      for (const r of rows) {
        const v = r[col.name];
        if (v !== '' && v !== null && v !== undefined && !isNaN(Number(v))) {
          vals.push(Number(v));
        }
      }
      if (vals.length) {
        const st = calcMeanSD(vals);
        descRows.push({
          variable: col.name,
          n: st.n,
          mean: st.mean.toFixed(2),
          sd: st.sd.toFixed(2),
          min: st.min.toFixed(2),
          max: st.max.toFixed(2),
        });
      }
    }
  }

  let summaryText = `Total Sample N = ${rows.length}, Variables = ${columns.length}\n`;
  if (freqTables.length) {
    summaryText +=
      '\nCategorical Frequencies:\n' +
      freqTables
        .map(
          (ft) =>
            `- ${ft.variable} (N=${ft.valid}): ` +
            ft.entries.map((e) => `${e.category} (n=${e.n}, ${e.pct}%)`).join(', ')
        )
        .join('\n');
  }
  if (descRows.length) {
    summaryText +=
      '\n\nContinuous Descriptives (N, M, SD, Min, Max):\n' +
      descRows
        .map((d) => `- ${d.variable}: N=${d.n}, M=${d.mean}, SD=${d.sd}, Min=${d.min}, Max=${d.max}`)
        .join('\n');
  }
  if (reliability) {
    summaryText += `\n\nReliability: Cronbach's alpha = ${reliability.alpha.toFixed(3)} (${reliability.k} items, N=${reliability.n}, ${reliability.rating}).`;
  }
  if (auditResults.length) {
    summaryText +=
      '\n\nShapiro-Wilk Normality Audit:\n' +
      auditResults
        .map((a) => `- ${a.name}: W=${a.wStat}, p=${a.pValue} (${a.classification})`)
        .join('\n');
  }

  return { summaryText, freqTables, descRows };
}

export function buildOfflineApaReport(
  title: string,
  extraStats: string,
  lang: OutputLang,
  columns: DataColumn[],
  rows: DataRow[],
  auditResults: AuditResultRow[],
  reliability: ReliabilitySummary | null
): string {
  const ctx = buildDatasetStatsContext(columns, rows, auditResults, reliability);
  const isAR = lang === 'AR';
  const heading = title.trim() || (isAR ? 'الفصل الرابع: النتائج' : 'Chapter 4: Results');
  let out = `${heading}\n\n`;

  if (!isAR) {
    out += 'Sample Characteristics\n';
    out += `The analytical sample comprised N = ${rows.length} participants across ${columns.length} variables.\n\n`;
    if (ctx.freqTables.length) {
      out += `Table 1\nDemographic and Categorical Distribution of Participants (N = ${rows.length})\n`;
      out += 'Variable | Category | n | %\n';
      ctx.freqTables.forEach((ft) =>
        ft.entries.forEach((e, idx) => {
          out += `${idx === 0 ? ft.variable : ''} | ${e.category} | ${e.n} | ${e.pct}%\n`;
        })
      );
      out += '\n';
    }
    if (ctx.descRows.length) {
      out += 'Descriptive Statistics\n';
      out += 'Table 2\nDescriptive Statistics for Continuous Study Variables\n';
      out += 'Variable | N | M | SD | Min | Max\n';
      ctx.descRows.forEach((d) => {
        out += `${d.variable} | ${d.n} | ${d.mean} | ${d.sd} | ${d.min} | ${d.max}\n`;
      });
      out += '\n';
      out +=
        'Numerical Summary: ' +
        ctx.descRows
          .slice(0, 10)
          .map((d) => `${d.variable} yielded M = ${d.mean} (SD = ${d.sd}, range = ${d.min}–${d.max})`)
          .join('; ') +
        '.\n\n';
    }
    if (reliability) {
      out += `Scale Reliability\nInternal consistency across k = ${reliability.k} items (N = ${reliability.n}) yielded Cronbach's alpha = ${reliability.alpha.toFixed(3)} (${reliability.rating}).\n\n`;
    }
    if (extraStats.trim()) {
      out += `Inferential Results\n${extraStats.trim()}\n`;
    }
  } else {
    out += 'خصائص العينة\n';
    out += `بلغ حجم العينة التحليلية الكلي N = ${rows.length} مشاركاً عبر ${columns.length} متغيراً.\n\n`;
    if (ctx.freqTables.length) {
      out += `جدول 1\nالتوزيع التكراري والنسب المئوية للمتغيرات الفئوية (N = ${rows.length})\n`;
      out += 'المتغير | الفئة | ن | %\n';
      ctx.freqTables.forEach((ft) =>
        ft.entries.forEach((e, idx) => {
          out += `${idx === 0 ? ft.variable : ''} | ${e.category} | ${e.n} | ${e.pct}%\n`;
        })
      );
      out += '\n';
    }
    if (ctx.descRows.length) {
      out += 'الإحصاءات الوصفية للمتغيرات الكمية\n';
      out += 'جدول 2\nالمتوسطات الحسابية والانحرافات المعيارية والمدى للمتغيرات\n';
      out += 'المتغير | N | M | SD | Min | Max\n';
      ctx.descRows.forEach((d) => {
        out += `${d.variable} | ${d.n} | ${d.mean} | ${d.sd} | ${d.min} | ${d.max}\n`;
      });
      out += '\n';
      out +=
        'الوصف الرقمي: ' +
        ctx.descRows
          .slice(0, 10)
          .map((d) => `سجل متغير ${d.variable} متوسطاً M = ${d.mean} (SD = ${d.sd}، بمدى ${d.min}–${d.max})`)
          .join('؛ ') +
        '.\n\n';
    }
    if (reliability) {
      out += `ثبات المقياس\nبلغ معامل الثبات ألفا كرونباخ عبر ${reliability.k} فقرات (N = ${reliability.n}) قيمة α = ${reliability.alpha.toFixed(3)}.\n\n`;
    }
    if (extraStats.trim()) {
      out += `النتائج الاستدلالية\n${extraStats.trim()}\n`;
    }
  }

  return out;
}

export async function exportReportToDocx(reportText: string, lang: OutputLang): Promise<void> {
  const isAR = lang === 'AR';
  const lines = reportText.split(/\r?\n/);
  const children: (Paragraph | Table)[] = [];
  let tableBuffer: string[] = [];

  const flushTable = () => {
    if (!tableBuffer.length) return;
    const rows = tableBuffer.map((rowStr, rIdx) => {
      const cells = rowStr.split('|').map((c) => c.trim());
      return new TableRow({
        tableHeader: rIdx === 0,
        children: cells.map(
          (cellTxt) =>
            new TableCell({
              borders: {
                top:
                  rIdx === 0
                    ? { style: BorderStyle.SINGLE, size: 8, color: '000000' }
                    : { style: BorderStyle.NONE },
                bottom:
                  rIdx === 0 || rIdx === tableBuffer.length - 1
                    ? { style: BorderStyle.SINGLE, size: 8, color: '000000' }
                    : { style: BorderStyle.NONE },
                left: { style: BorderStyle.NONE },
                right: { style: BorderStyle.NONE },
              },
              children: [
                new Paragraph({
                  bidirectional: isAR,
                  children: [
                    new TextRun({
                      text: cellTxt,
                      bold: rIdx === 0,
                      font: 'Times New Roman',
                      size: 22,
                    }),
                  ],
                }),
              ],
            })
        ),
      });
    });
    children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows }));
    children.push(new Paragraph({ text: '' }));
    tableBuffer = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (line.includes('|') && line.split('|').length >= 2) {
      if (!/^[\|\s\-:]+$/.test(line)) tableBuffer.push(line);
      return;
    }
    flushTable();
    if (!line) {
      children.push(new Paragraph({ text: '' }));
      return;
    }
    const isHeading =
      idx === 0 ||
      /^(Chapter|Table\s+\d+|جدول\s+\d+|Sample|Descriptive|Scale|Inferential|خصائص|الإحصاءات|ثبات|النتائج)/i.test(
        line
      );
    children.push(
      new Paragraph({
        heading: idx === 0 ? HeadingLevel.HEADING_1 : undefined,
        bidirectional: isAR,
        alignment: idx === 0 ? AlignmentType.CENTER : isAR ? AlignmentType.RIGHT : AlignmentType.LEFT,
        spacing: { after: 140, line: 360 },
        children: [
          new TextRun({
            text: line.replace(/\*\*/g, ''),
            bold: isHeading,
            font: 'Times New Roman',
            size: idx === 0 ? 28 : 24,
          }),
        ],
      })
    );
  });
  flushTable();

  const doc = new Document({
    sections: [{ properties: {}, children }],
  });

  const blob = await Packer.toBlob(doc);
  const stamp = new Date().toISOString().slice(0, 10);
  downloadBlob(blob, `APA7_Chapter4_Results_${stamp}.docx`);
}
