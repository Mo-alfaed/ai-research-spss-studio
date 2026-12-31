import React, { useState } from 'react';
import {
  ClipboardPaste,
  Code2,
  Copy,
  Download,
  ListOrdered,
  Loader2,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { AuditResultRow, DataColumn, OutputLang } from '../types/research';
import { downloadBlob } from '../utils/datasetHelpers';

interface SpssSyntaxTabProps {
  columns: DataColumn[];
  auditResults: AuditResultRow[];
  researcherName: string;
  uiLang?: OutputLang;
  outputLang: OutputLang;
  objectives: string;
  onChangeObjectives: (val: string) => void;
  onNotify: (msg: string, type?: 'info' | 'success' | 'warning' | 'error') => void;
}

const OUTPUT_MODIFY_BLOCK = `* Publication-Ready Table Formatting (Hide Valid/Cumulative % & Rename to N / %).
OUTPUT MODIFY
  /REPORT PRINT=YES
  /SELECT TABLES
  /IF COMMANDS=["Frequencies(LAST)" "Crosstabs(LAST)"]
  /TABLECELLS SELECT=["Valid Percent" "Cumulative Percent"] APPLYTO=COLUMN HIDE=YES
  /TABLECELLS SELECT=["Frequency"] APPLYTO=COLUMNHEADER TEXT="N"
  /TABLECELLS SELECT=["Count"] APPLYTO=COLUMNHEADER TEXT="N"
  /TABLECELLS SELECT=["Percent"] APPLYTO=COLUMNHEADER TEXT="%".`;

export const SpssSyntaxTab: React.FC<SpssSyntaxTabProps> = ({
  columns,
  auditResults,
  researcherName,
  uiLang,
  outputLang,
  objectives,
  onChangeObjectives,
  onNotify,
}) => {
  const isAR = (uiLang ?? outputLang) === 'AR';
  const [subTab, setSubTab] = useState<'objectives' | 'theory'>('objectives');
  const [theory, setTheory] = useState('');
  const [syntaxCode, setSyntaxCode] = useState(() => buildBaseSyntax(columns, researcherName));
  const [isGenerating, setIsGenerating] = useState(false);

  function buildBaseSyntax(cols: DataColumn[], researcher: string): string {
    const numCols = cols.filter((c) => c.type === 'numeric' && c.name !== 'ID').map((c) => c.name);
    const strCols = cols.filter((c) => c.type === 'string').map((c) => c.name);
    const lines = [
      '* =========================================================================.',
      '* AI Research & SPSS Studio — Executable SPSS Syntax',
      `* Researcher: ${researcher}`,
      '* =========================================================================.',
      '',
      'DATASET ACTIVATE DataSet1.',
      '',
    ];
    if (strCols.length) {
      lines.push(
        `FREQUENCIES VARIABLES=${strCols.join(' ')}`,
        '  /ORDER=ANALYSIS.',
        '',
        OUTPUT_MODIFY_BLOCK,
        ''
      );
    }
    if (numCols.length) {
      lines.push(
        `DESCRIPTIVES VARIABLES=${numCols.join(' ')}`,
        '  /STATISTICS=MEAN STDDEV MIN MAX.',
        '',
        `EXAMINE VARIABLES=${numCols.slice(0, 8).join(' ')}`,
        '  /PLOT NPPLOT',
        '  /STATISTICS DESCRIPTIVES',
        '  /CINTERVAL 95.'
      );
    }
    return lines.join('\n');
  }

  const getTemplateSnippet = (key: string): string => {
    const numCols = columns.filter((c) => c.type === 'numeric' && c.name !== 'ID').map((c) => c.name);
    const strCols = columns.filter((c) => c.type === 'string').map((c) => c.name);
    const vList = numCols.slice(0, 6).join(' ') || 'Var1 Var2';
    const cList = strCols.slice(0, 4).join(' ') || 'Gender Group';
    const grp = columns.find((c) => /group/i.test(c.name))?.name || strCols[0] || 'Group';

    const map: Record<string, string> = {
      header_outmod: `DATASET ACTIVATE DataSet1.\n\n${OUTPUT_MODIFY_BLOCK}`,
      freq_desc: `DATASET ACTIVATE DataSet1.\n\nFREQUENCIES VARIABLES=${cList}\n  /ORDER=ANALYSIS.\n\n${OUTPUT_MODIFY_BLOCK}\n\nDESCRIPTIVES VARIABLES=${vList}\n  /STATISTICS=MEAN STDDEV MIN MAX.`,
      reliability: `RELIABILITY\n  /VARIABLES=${vList}\n  /SCALE('ALL VARIABLES') ALL\n  /MODEL=ALPHA\n  /SUMMARY=TOTAL.`,
      indep_t: `T-TEST GROUPS=${grp}(1 2)\n  /MISSING=ANALYSIS\n  /VARIABLES=${numCols[0] || 'Score'}\n  /ES DISPLAY(TRUE)\n  /CRITERIA=CI(.95).`,
      paired_t: `T-TEST PAIRS=${numCols[0] || 'Pre_Score'} WITH ${numCols[1] || 'Post_Score'} (PAIRED)\n  /ES DISPLAY(TRUE)\n  /CRITERIA=CI(.95)\n  /MISSING=ANALYSIS.`,
      anova: `ONEWAY ${numCols[0] || 'Score'} BY ${grp}\n  /STATISTICS DESCRIPTIVES HOMOGENEITY\n  /POSTHOC=TUKEY ALPHA(0.05).`,
      rm_anova: `GLM ${numCols.slice(0, 3).join(' ') || 'Score_Pre Score_Post Score_Post3M'} BY ${grp}\n  /WSFACTOR=Time 3 Polynomial\n  /METHOD=SSTYPE(3)\n  /EMMEANS=TABLES(${grp}*Time) COMPARE(Time)\n  /PRINT=DESCRIPTIVE ETASQ\n  /CRITERIA=ALPHA(.05).`,
      corr: `CORRELATIONS\n  /VARIABLES=${vList}\n  /PRINT=TWOTAIL NOSIG FULL.\n\nNONPAR CORR\n  /VARIABLES=${vList}\n  /PRINT=SPEARMAN TWOTAIL NOSIG.`,
      nonparam: `NPAR TESTS\n  /M-W=${numCols[0] || 'Score'} BY ${grp}(1 2)\n  /WILCOXON=${numCols[0] || 'Pre_Score'} WITH ${numCols[1] || 'Post_Score'} (PAIRED)\n  /STATISTICS DESCRIPTIVES QUARTILES.`,
    };
    return map[key] || '';
  };

  const handlePaste = async () => {
    try {
      const txt = await navigator.clipboard.readText();
      if (subTab === 'objectives') {
        onChangeObjectives(objectives ? `${objectives}\n${txt}` : txt);
      } else {
        setTheory((prev) => (prev ? `${prev}\n${txt}` : txt));
      }
    } catch {
      onNotify(
        isAR
          ? 'الوصول للحافظة محظور؛ استخدم Ctrl+V داخل مربع النص.'
          : 'Clipboard access blocked; paste with Ctrl+V inside the text area.',
        'warning'
      );
    }
  };

  const handleAutoNumber = () => {
    const raw = subTab === 'objectives' ? objectives : theory;
    const numbered = raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l, i) => `${i + 1}. ${l.replace(/^\d+[.)]\s*/, '')}`)
      .join('\n');
    if (subTab === 'objectives') onChangeObjectives(numbered);
    else setTheory(numbered);
  };

  const handleGenerateAI = async () => {
    if (!objectives.trim() && !theory.trim()) {
      onNotify(
        isAR
          ? 'أدخل أهداف/فرضيات الدراسة أو الإطار النظري أولاً.'
          : 'Enter Study Objectives/Hypotheses or Theoretical Framework first.',
        'warning'
      );
      return;
    }
    setIsGenerating(true);
    try {
      const varSummary = columns.map((c) => `${c.name} (${c.type})`).join(', ') || 'None loaded';
      const normSummary = auditResults.length
        ? auditResults
            .map((a) => `${a.name}: W=${a.wStat}, p=${a.pValue} -> ${a.classification}`)
            .join('; ')
        : 'Not run yet';

      const resp = await fetch('/api/gemini/spss-syntax', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          objectives,
          theory,
          variables: varSummary,
          normalityAudit: normSummary,
          outputLang,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Failed to generate SPSS syntax.');
      setSyntaxCode(data.syntax || '');
      onNotify(
        isAR
          ? 'تم توليد خطة التحليل وأوامر SPSS بنجاح عبر الذكاء الاصطناعي.'
          : 'Generated tailored statistical plan and SPSS syntax via Gemini AI.',
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Syntax generation failed.', 'error');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSaveSps = () => {
    if (!syntaxCode.trim()) {
      onNotify(isAR ? 'محرر الأوامر فارغ.' : 'Syntax editor is empty.', 'warning');
      return;
    }
    const stamp = new Date().toISOString().slice(0, 10);
    downloadBlob(
      new Blob([syntaxCode], { type: 'text/plain;charset=utf-8' }),
      `SPSS_Analysis_${stamp}.sps`
    );
    onNotify(isAR ? 'تم حفظ ملف الأوامر .sps.' : 'Saved .sps SPSS syntax file.', 'success');
  };

  const btnSecondary =
    'inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#30363d] dark:bg-[#1c2128] dark:text-[#f0f6fc] dark:hover:bg-[#21262d] whitespace-nowrap cursor-pointer';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-600 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-400">
            <Code2 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-[#f0f6fc]">
              {isAR ? 'استوديو أوامر SPSS' : 'SPSS Syntax Studio'}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-[#8b949e]">
              {isAR
                ? 'ولّد خطة تحليل إحصائي وأوامر .sps قابلة للتنفيذ مع DATASET ACTIVATE وتنسيق OUTPUT MODIFY الجاهز للنشر.'
                : 'Generate statistical analysis plans and executable .sps syntax with DATASET ACTIVATE and publication-ready OUTPUT MODIFY blocks.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isGenerating}
            onClick={handleGenerateAI}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1f6feb] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1a5fd0] disabled:opacity-50 dark:hover:bg-[#388bfd] whitespace-nowrap cursor-pointer"
          >
            {isGenerating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            {isGenerating
              ? isAR
                ? 'جارٍ التوليد...'
                : 'Generating Syntax...'
              : isAR
                ? 'توليد الخطة والأوامر (AI)'
                : 'Generate Plan & Syntax (AI)'}
          </button>
          <button
            type="button"
            onClick={() => {
              setSyntaxCode(buildBaseSyntax(columns, researcherName));
              onNotify(
                isAR ? 'تم توليد الأوامر الأساسية محلياً.' : 'Generated offline base SPSS syntax.',
                'success'
              );
            }}
            className={btnSecondary}
          >
            <Terminal className="h-3.5 w-3.5" />
            {isAR ? 'أوامر أساسية' : 'Base Syntax'}
          </button>
          <button
            type="button"
            onClick={handleSaveSps}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1a7f37] px-4 py-2 text-sm font-semibold text-white hover:bg-[#156d2e] dark:bg-[#238636] dark:hover:bg-[#2ea043] whitespace-nowrap cursor-pointer"
          >
            <Download className="h-4 w-4" />
            {isAR ? 'حفظ .sps' : 'Save .sps'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-[#30363d] dark:bg-[#161b22] dark:shadow-none">
          <div className="flex gap-1 rounded-lg bg-slate-100 p-1 dark:bg-[#0d1117]">
            <button
              type="button"
              onClick={() => setSubTab('objectives')}
              className={`flex-1 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                subTab === 'objectives'
                  ? 'bg-[#1f6feb] text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 dark:text-[#8b949e] dark:hover:text-[#f0f6fc]'
              }`}
            >
              {isAR ? 'أهداف وفرضيات الدراسة' : 'Study Objectives / Hypotheses'}
            </button>
            <button
              type="button"
              onClick={() => setSubTab('theory')}
              className={`flex-1 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                subTab === 'theory'
                  ? 'bg-[#1f6feb] text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 dark:text-[#8b949e] dark:hover:text-[#f0f6fc]'
              }`}
            >
              {isAR ? 'الإطار النظري' : 'Theoretical Framework'}
            </button>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={handlePaste} className={btnSecondary}>
              <ClipboardPaste className="h-3.5 w-3.5" />
              {isAR ? 'لصق' : 'Paste'}
            </button>
            <button type="button" onClick={handleAutoNumber} className={btnSecondary}>
              <ListOrdered className="h-3.5 w-3.5" />
              {isAR ? 'ترقيم تلقائي (1. 2. 3.)' : 'Auto-Number (1. 2. 3.)'}
            </button>
          </div>

          {subTab === 'objectives' ? (
            <textarea
              rows={12}
              value={objectives}
              onChange={(e) => onChangeObjectives(e.target.value)}
              placeholder={
                isAR
                  ? '1. التعرف على التوزيع الديموغرافي للمشاركين.\n2. فحص الفروق بين المجموعة الضابطة والتجريبية في Anxiety_Post.\n3. تقييم ثبات المقياس والارتباطات بين الأبعاد.'
                  : '1. To determine participant demographic distributions.\n2. To examine differences between Control and Intervention groups on Anxiety_Post.\n3. To assess scale reliability and correlations across dimensions.'
              }
              className="mt-3 w-full rounded-lg border border-slate-200 bg-white p-3 text-sm leading-relaxed text-slate-900 placeholder-slate-400 focus:border-[#1f6feb] focus:outline-none dark:border-[#30363d] dark:bg-[#0d1117] dark:text-[#f0f6fc] dark:placeholder-[#6e7681]"
            />
          ) : (
            <textarea
              rows={12}
              value={theory}
              onChange={(e) => setTheory(e.target.value)}
              placeholder={
                isAR
                  ? 'اشرح المتغيرات المستقلة والتابعة والوسيطة أو الإطار النظري للدراسة...'
                  : 'Outline independent/dependent variables, mediators, or theoretical framework (e.g., Quasi-Experimental Pre-Post Design, Technology Acceptance Model)...'
              }
              className="mt-3 w-full rounded-lg border border-slate-200 bg-white p-3 text-sm leading-relaxed text-slate-900 placeholder-slate-400 focus:border-[#1f6feb] focus:outline-none dark:border-[#30363d] dark:bg-[#0d1117] dark:text-[#f0f6fc] dark:placeholder-[#6e7681]"
            />
          )}

          <p className="mt-2.5 text-xs text-slate-500 dark:text-[#8b949e]">
            {isAR
              ? `تُرسل أسماء الأعمدة المحمّلة (${columns.length}) ونتائج اختبار الاعتدالية (${auditResults.length}) تلقائياً إلى الذكاء الاصطناعي لاختيار الاختبار الأنسب.`
              : `Loaded dataset columns (${columns.length}) and Shapiro-Wilk normality results (${auditResults.length}) are automatically passed to Gemini AI for test selection.`}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-[#30363d] dark:bg-[#161b22] dark:shadow-none">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-[#21262d]">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-[#f0f6fc]">
              {isAR ? 'أوامر SPSS القابلة للتنفيذ (.sps)' : 'Executable SPSS Syntax (.sps)'}
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value=""
                onChange={(e) => {
                  if (!e.target.value) return;
                  const snippet = getTemplateSnippet(e.target.value);
                  setSyntaxCode((prev) => (prev.trim() ? `${prev.trim()}\n\n${snippet}` : snippet));
                }}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800 focus:border-[#1f6feb] focus:outline-none dark:border-[#30363d] dark:bg-[#0d1117] dark:text-[#f0f6fc]"
              >
                <option value="">
                  {isAR ? 'إدراج قالب أوامر...' : 'Insert Syntax Template...'}
                </option>
                <option value="header_outmod">OUTPUT MODIFY (N / % Formatting)</option>
                <option value="freq_desc">
                  {isAR ? 'التكرارات والوصفي (Frequencies & Descriptives)' : 'Frequencies & Descriptives'}
                </option>
                <option value="reliability">
                  {isAR ? 'ثبات كرونباخ ألفا (Reliability)' : "Cronbach's Alpha Reliability"}
                </option>
                <option value="indep_t">
                  {isAR ? 'اختبار ت للعينات المستقلة' : 'Independent-Samples T-Test'}
                </option>
                <option value="paired_t">
                  {isAR ? 'اختبار ت للعينات المزدوجة' : 'Paired-Samples T-Test'}
                </option>
                <option value="anova">
                  {isAR ? 'تحليل التباين الأحادي ANOVA + Tukey' : 'One-Way ANOVA + Tukey'}
                </option>
                <option value="rm_anova">
                  {isAR ? 'القياسات المتكررة GLM' : 'Repeated Measures GLM'}
                </option>
                <option value="corr">
                  {isAR ? 'ارتباط بيرسون وسبيرمان' : 'Pearson & Spearman Correlations'}
                </option>
                <option value="nonparam">
                  {isAR ? 'مان-ويتني وويلكوكسون (غير معلمي)' : 'Mann-Whitney U & Wilcoxon'}
                </option>
              </select>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard
                    .writeText(syntaxCode)
                    .then(() => onNotify(isAR ? 'تم نسخ أوامر SPSS.' : 'SPSS syntax copied.', 'success'));
                }}
                className={btnSecondary}
              >
                <Copy className="h-3.5 w-3.5" />
                {isAR ? 'نسخ' : 'Copy'}
              </button>
            </div>
          </div>

          <textarea
            rows={17}
            dir="ltr"
            spellCheck={false}
            value={syntaxCode}
            onChange={(e) => setSyntaxCode(e.target.value)}
            className="mt-3 w-full rounded-lg border border-slate-200 bg-slate-50 p-3.5 font-mono text-xs leading-relaxed text-slate-800 focus:border-[#1f6feb] focus:outline-none dark:border-[#30363d] dark:bg-[#090d13] dark:text-[#e6edf3]"
          />
        </div>
      </div>
    </div>
  );
};
