import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart2,
  GitCompare,
  Layers,
  Pin,
  Play,
  Sigma,
  TrendingUp,
} from 'lucide-react';
import {
  AuditResultRow,
  DataColumn,
  DataRow,
  OutputLang,
  PinnedAnalysisResult,
} from '../types/research';
import {
  binaryLogisticRegression,
  calcMeanSD,
  chiSquareContingency,
  formatPValue,
  independentTTest,
  kendallTauBTest,
  kruskalWallisTest,
  mannWhitneyUTest,
  multipleLinearRegression,
  oneWayAnova,
  pairedTTest,
  pearsonTest,
  spearmanTest,
  wilcoxonSignedRankTest,
} from '../utils/statsMath';

type AnalysisCategory =
  | 'descriptives'
  | 'correlations'
  | 'parametric'
  | 'nonparametric'
  | 'categorical'
  | 'regression';

interface StatisticalAnalysisTabProps {
  columns: DataColumn[];
  rows: DataRow[];
  auditResults: AuditResultRow[];
  datasetVersion: string;
  uiLang?: OutputLang;
  outputLang: OutputLang;
  canEditData?: boolean;
  canRunAnalysis?: boolean;
  onPinAnalysis: (item: PinnedAnalysisResult) => void;
  onLogAudit: (module: string, action: string, details: string, bumpVersion?: boolean) => void;
  onNotify: (msg: string, type?: 'info' | 'success' | 'warning' | 'error') => void;
}

interface ComputedAnalysisView {
  testFamily: string;
  title: string;
  summaryText: string;
  tableMarkdown: string;
  headers: string[];
  tableRows: string[][];
  notes?: string[];
  assumptionWarning?: string;
}

export const StatisticalAnalysisTab: React.FC<StatisticalAnalysisTabProps> = ({
  columns,
  rows,
  auditResults,
  datasetVersion,
  uiLang,
  outputLang,
  canEditData = true,
  canRunAnalysis = true,
  onPinAnalysis,
  onLogAudit,
  onNotify,
}) => {
  const isAR = (uiLang ?? outputLang) === 'AR';
  const isOutputAR = outputLang === 'AR';
  const [category, setCategory] = useState<AnalysisCategory>('descriptives');
  const [resultView, setResultView] = useState<ComputedAnalysisView | null>(null);

  const numericCols = useMemo(
    () => columns.filter((c) => c.type === 'numeric' && c.name !== 'ID'),
    [columns]
  );
  const categoricalCols = useMemo(
    () =>
      columns.filter((c) => {
        if (c.name === 'ID') return false;
        if (c.type === 'string' || c.measure === 'nominal' || c.measure === 'ordinal') return true;
        // Also allow low-cardinality numeric columns (2..8 unique values) as grouping factors
        const uniq = new Set<string>();
        for (const r of rows) {
          const val = String(r[c.name] ?? '').trim();
          if (val) uniq.add(val);
          if (uniq.size > 8) return false;
        }
        return uniq.size >= 2 && uniq.size <= 8;
      }),
    [columns, rows]
  );

  // Selections across test families
  const [selectedCorrVars, setSelectedCorrVars] = useState<string[]>([]);
  const [corrMethod, setCorrMethod] = useState<'pearson' | 'spearman' | 'kendall'>('pearson');

  const [paramTest, setParamTest] = useState<'indep_t' | 'paired_t' | 'anova'>('indep_t');
  const [nonParamTest, setNonParamTest] = useState<'mann_whitney' | 'wilcoxon' | 'kruskal'>('mann_whitney');
  const [depVar, setDepVar] = useState('');
  const [groupVar, setGroupVar] = useState('');
  const [pairVar1, setPairVar1] = useState('');
  const [pairVar2, setPairVar2] = useState('');

  const [catRowVar, setCatRowVar] = useState('');
  const [catColVar, setCatColVar] = useState('');

  const [regType, setRegType] = useState<'linear' | 'logistic'>('linear');
  const [regTarget, setRegTarget] = useState('');
  const [regPredictors, setRegPredictors] = useState<string[]>([]);

  useEffect(() => {
    const colNames = new Set(columns.map((c) => c.name));
    setSelectedCorrVars((prev) => prev.filter((name) => colNames.has(name)));
    setRegPredictors((prev) => prev.filter((name) => colNames.has(name)));
    if (depVar && !colNames.has(depVar)) setDepVar('');
    if (groupVar && !colNames.has(groupVar)) setGroupVar('');
    if (pairVar1 && !colNames.has(pairVar1)) setPairVar1('');
    if (pairVar2 && !colNames.has(pairVar2)) setPairVar2('');
    if (catRowVar && !colNames.has(catRowVar)) setCatRowVar('');
    if (catColVar && !colNames.has(catColVar)) setCatColVar('');
    if (regTarget && !colNames.has(regTarget)) setRegTarget('');
    setResultView(null);
  }, [columns]);

  const effectiveDep = depVar || numericCols[0]?.name || '';
  const effectiveGroup = groupVar || categoricalCols[0]?.name || '';
  const effectivePair1 = pairVar1 || numericCols[0]?.name || '';
  const effectivePair2 = pairVar2 || numericCols[1]?.name || numericCols[0]?.name || '';
  const effectiveCatRow = catRowVar || categoricalCols[0]?.name || '';
  const effectiveCatCol = catColVar || categoricalCols[1]?.name || categoricalCols[0]?.name || '';
  const effectiveRegTarget =
    regTarget || (regType === 'linear' ? numericCols[0]?.name : categoricalCols[0]?.name) || '';

  const ensureCanAnalyze = (): boolean => {
    if (canRunAnalysis) return true;
    onNotify(
      isAR
        ? 'صلاحية تشغيل التحليلات الإحصائية معطلة لهذا الحساب.'
        : 'Running statistical analyses is disabled for this role.',
      'error'
    );
    return false;
  };

  const checkNormalityWarning = (varName: string): string | undefined => {
    const rec = auditResults.find((a) => a.name === varName);
    if (rec && rec.classification === 'Non-Parametric (Non-Normal)') {
      return isAR
        ? `تنبيه افتراض الاعتدالية: المتغير "${varName}" لم يحقق التوزيع الطبيعي (Shapiro-Wilk p=${rec.pValue})؛ يُفضّل استخدام الاختبار اللامعلمي.`
        : `Normality Alert: "${varName}" failed normality audit (Shapiro-Wilk p=${rec.pValue}); consider the Non-Parametric alternative.`;
    }
    return undefined;
  };

  const getNumericColumnValues = (colName: string): number[] => {
    const vals: number[] = [];
    rows.forEach((r) => {
      const v = r[colName];
      if (v !== '' && v !== null && v !== undefined && !isNaN(Number(v))) {
        vals.push(Number(v));
      }
    });
    return vals;
  };

  const getPairedNumericValues = (col1: string, col2: string): { x: number[]; y: number[] } => {
    const x: number[] = [];
    const y: number[] = [];
    rows.forEach((r) => {
      const v1 = r[col1];
      const v2 = r[col2];
      if (
        v1 !== '' &&
        v1 !== null &&
        v1 !== undefined &&
        !isNaN(Number(v1)) &&
        v2 !== '' &&
        v2 !== null &&
        v2 !== undefined &&
        !isNaN(Number(v2))
      ) {
        x.push(Number(v1));
        y.push(Number(v2));
      }
    });
    return { x, y };
  };

  const getGroupedNumericValues = (valCol: string, grpCol: string) => {
    const map = new Map<string, number[]>();
    rows.forEach((r) => {
      const g = String(r[grpCol] ?? '').trim();
      const v = r[valCol];
      if (g && v !== '' && v !== null && v !== undefined && !isNaN(Number(v))) {
        const list = map.get(g) || [];
        list.push(Number(v));
        map.set(g, list);
      }
    });
    return Array.from(map.entries()).map(([label, values]) => ({ label, values }));
  };

  const runDescriptives = () => {
    if (!ensureCanAnalyze()) return;
    if (!rows.length) {
      onNotify(isAR ? 'حمّل بيانات أولاً.' : 'Load a dataset first.', 'warning');
      return;
    }
    const headers = ['Variable', 'N', 'Mean', 'SD', 'Median', 'IQR', 'Min', 'Max', 'Skewness'];
    const tableRows: string[][] = [];
    numericCols.forEach((col) => {
      const vals = getNumericColumnValues(col.name);
      if (!vals.length) return;
      const st = calcMeanSD(vals);
      tableRows.push([
        col.name,
        String(st.n),
        st.mean.toFixed(2),
        st.sd.toFixed(2),
        st.median.toFixed(2),
        st.iqr.toFixed(2),
        st.min.toFixed(2),
        st.max.toFixed(2),
        st.skewness.toFixed(2),
      ]);
    });

    const md = [headers.join(' | '), ...tableRows.map((r) => r.join(' | '))].join('\n');
    const summaryText = isOutputAR
      ? `تم حساب الإحصاءات الوصفية الكاملة (M, SD, Median, IQR, Skewness) لـ ${tableRows.length} متغيراً رقمياً (N=${rows.length}).`
      : `Computed full descriptive statistics (M, SD, Median, IQR, Skewness) for ${tableRows.length} numeric variables (N=${rows.length}).`;

    setResultView({
      testFamily: 'Descriptives',
      title: isOutputAR ? 'الإحصاءات الوصفية الشاملة' : 'Comprehensive Descriptive Statistics',
      summaryText,
      tableMarkdown: md,
      headers,
      tableRows,
    });
    onLogAudit('Statistical Analysis', 'Descriptives', summaryText, false);
  };

  const runCorrelations = () => {
    if (!ensureCanAnalyze()) return;
    const vars = selectedCorrVars.length >= 2 ? selectedCorrVars : numericCols.slice(0, 4).map((c) => c.name);
    if (vars.length < 2) {
      onNotify(isAR ? 'اختر متغيرين رقميين على الأقل للارتباط.' : 'Select at least 2 numeric variables.', 'warning');
      return;
    }

    const headers = ['Var 1', 'Var 2', 'N', corrMethod === 'pearson' ? 'r' : corrMethod === 'spearman' ? 'rho' : 'tau_b', 'p-value', 'Sig (0.05)'];
    const tableRows: string[][] = [];
    for (let i = 0; i < vars.length; i++) {
      for (let j = i + 1; j < vars.length; j++) {
        const { x, y } = getPairedNumericValues(vars[i], vars[j]);
        const res =
          corrMethod === 'pearson'
            ? pearsonTest(x, y)
            : corrMethod === 'spearman'
              ? spearmanTest(x, y)
              : kendallTauBTest(x, y);
        const sig = Number.isFinite(res.pValue) && res.pValue < 0.05 ? 'Yes *' : 'No';
        tableRows.push([
          vars[i],
          vars[j],
          String(res.n),
          Number.isFinite(res.stat) ? res.stat.toFixed(3) : '—',
          formatPValue(res.pValue),
          sig,
        ]);
      }
    }

    const methodName =
      corrMethod === 'pearson' ? 'Pearson r' : corrMethod === 'spearman' ? 'Spearman rho' : "Kendall's tau-b";
    const md = [headers.join(' | '), ...tableRows.map((r) => r.join(' | '))].join('\n');
    const summaryText = `${methodName} correlations computed across ${vars.length} variables (${tableRows.length} pairs).`;
    setResultView({
      testFamily: `Correlation (${methodName})`,
      title: `${methodName} Correlation Matrix`,
      summaryText,
      tableMarkdown: md,
      headers,
      tableRows,
    });
    onLogAudit('Statistical Analysis', `Correlation (${methodName})`, summaryText, false);
  };

  const runParametric = () => {
    if (!ensureCanAnalyze()) return;
    if (paramTest === 'indep_t') {
      const groups = getGroupedNumericValues(effectiveDep, effectiveGroup);
      if (groups.length < 2) {
        onNotify(isAR ? 'المتغير الفئوي يجب أن يحتوي مجموعتين على الأقل.' : 'Grouping variable needs at least 2 groups.', 'warning');
        return;
      }
      const res = independentTTest(groups[0].values, groups[1].values, groups[0].label, groups[1].label);
      if (!res) {
        onNotify(isAR ? 'حجم العينة غير كافٍ في إحدى المجموعتين.' : 'Insufficient sample size in groups.', 'error');
        return;
      }
      const headers = ['Group', 'N', 'Mean', 'SD', 'Test Metric', 'Value'];
      const tableRows = [
        [res.group1, String(res.n1), res.mean1.toFixed(2), res.sd1.toFixed(2), "Student's t (df)", `${res.t.toFixed(3)} (df=${res.df}), p=${formatPValue(res.pValue)}`],
        [res.group2, String(res.n2), res.mean2.toFixed(2), res.sd2.toFixed(2), "Welch's t (df)", `${res.welchT.toFixed(3)} (df=${res.welchDf.toFixed(1)}), p=${formatPValue(res.welchP)}`],
        ['Difference', String(res.n1 + res.n2), res.meanDiff.toFixed(2), `[${res.ciLow.toFixed(2)}, ${res.ciHigh.toFixed(2)}]`, "Levene F / Cohen's d", `F=${res.leveneF.toFixed(2)} (p=${formatPValue(res.leveneP)}) / d=${res.cohenD.toFixed(2)}`],
      ];
      const summaryText = `Independent t-test on ${effectiveDep} by ${effectiveGroup}: ${res.group1} (M=${res.mean1.toFixed(2)}, SD=${res.sd1.toFixed(2)}) vs ${res.group2} (M=${res.mean2.toFixed(2)}, SD=${res.sd2.toFixed(2)}), t(${res.df})=${res.t.toFixed(3)}, p=${formatPValue(res.pValue)}, d=${res.cohenD.toFixed(2)}.`;
      setResultView({
        testFamily: 'Independent t-test',
        title: `Independent-Samples t-Test: ${effectiveDep} by ${effectiveGroup}`,
        summaryText,
        tableMarkdown: [headers.join(' | '), ...tableRows.map((r) => r.join(' | '))].join('\n'),
        headers,
        tableRows,
        assumptionWarning: checkNormalityWarning(effectiveDep),
        notes: groups.length > 2 ? [isAR ? 'ملاحظة: تمت مقارنة أول مجموعتين؛ استخدم ANOVA لمقارنة 3 مجموعات فأكثر.' : 'Note: Compared first two groups; use One-Way ANOVA for 3+ groups.'] : undefined,
      });
      onLogAudit('Statistical Analysis', 'Independent t-test', summaryText, false);
    } else if (paramTest === 'paired_t') {
      const { x, y } = getPairedNumericValues(effectivePair1, effectivePair2);
      const res = pairedTTest(x, y);
      if (!res) {
        onNotify(isAR ? 'حجم الأزواج الصالحة غير كافٍ.' : 'Insufficient paired numeric observations.', 'error');
        return;
      }
      const headers = ['Measure', 'N', 'Mean', 'SD', 'Mean Diff', 't (df)', 'p-value', "Cohen's dz"];
      const tableRows = [
        [effectivePair1, String(res.n), res.mean1.toFixed(2), res.sd1.toFixed(2), '—', '—', '—', '—'],
        [effectivePair2, String(res.n), res.mean2.toFixed(2), res.sd2.toFixed(2), res.meanDiff.toFixed(2), `${res.t.toFixed(3)} (${res.df})`, formatPValue(res.pValue), res.cohenDz.toFixed(2)],
      ];
      const summaryText = `Paired t-test (${effectivePair1} vs ${effectivePair2}, N=${res.n}): M_diff=${res.meanDiff.toFixed(2)} (SD=${res.sdDiff.toFixed(2)}), t(${res.df})=${res.t.toFixed(3)}, p=${formatPValue(res.pValue)}, dz=${res.cohenDz.toFixed(2)}.`;
      setResultView({
        testFamily: 'Paired t-test',
        title: `Paired-Samples t-Test: ${effectivePair1} vs ${effectivePair2}`,
        summaryText,
        tableMarkdown: [headers.join(' | '), ...tableRows.map((r) => r.join(' | '))].join('\n'),
        headers,
        tableRows,
        assumptionWarning: checkNormalityWarning(effectivePair1) || checkNormalityWarning(effectivePair2),
      });
      onLogAudit('Statistical Analysis', 'Paired t-test', summaryText, false);
    } else {
      const groups = getGroupedNumericValues(effectiveDep, effectiveGroup);
      const res = oneWayAnova(groups);
      if (!res) {
        onNotify(isAR ? 'يلزم مجموعتان صالحتان على الأقل لـ ANOVA.' : 'Need at least 2 valid groups for One-Way ANOVA.', 'warning');
        return;
      }
      const headers = ['Group', 'N', 'Mean', 'SD', 'F (df1, df2)', 'p-value', 'Eta-squared'];
      const tableRows = res.groups.map((g, i) => [
        g.label,
        String(g.n),
        g.mean.toFixed(2),
        g.sd.toFixed(2),
        i === 0 ? `${res.F.toFixed(3)} (${res.dfBetween}, ${res.dfWithin})` : '',
        i === 0 ? formatPValue(res.pValue) : '',
        i === 0 ? res.etaSquared.toFixed(3) : '',
      ]);
      const summaryText = `One-Way ANOVA on ${effectiveDep} by ${effectiveGroup}: F(${res.dfBetween}, ${res.dfWithin})=${res.F.toFixed(3)}, p=${formatPValue(res.pValue)}, eta^2=${res.etaSquared.toFixed(3)}.`;
      setResultView({
        testFamily: 'One-Way ANOVA',
        title: `One-Way ANOVA: ${effectiveDep} by ${effectiveGroup}`,
        summaryText,
        tableMarkdown: [headers.join(' | '), ...tableRows.map((r) => r.join(' | '))].join('\n'),
        headers,
        tableRows,
        assumptionWarning: checkNormalityWarning(effectiveDep),
      });
      onLogAudit('Statistical Analysis', 'One-Way ANOVA', summaryText, false);
    }
  };

  const runNonParametric = () => {
    if (!ensureCanAnalyze()) return;
    if (nonParamTest === 'mann_whitney') {
      const groups = getGroupedNumericValues(effectiveDep, effectiveGroup);
      if (groups.length < 2) {
        onNotify(isAR ? 'يلزم مجموعتان على الأقل لاختبار مان-ويتني.' : 'Need at least 2 groups for Mann-Whitney U.', 'warning');
        return;
      }
      const res = mannWhitneyUTest(groups[0].values, groups[1].values, groups[0].label, groups[1].label);
      if (!res) {
        onNotify(isAR ? 'حجم العينة غير كافٍ.' : 'Insufficient group sample size.', 'error');
        return;
      }
      const headers = ['Group', 'N', 'Median', 'IQR', 'U', 'Z', 'p-value', 'Effect r'];
      const tableRows = [
        [res.group1, String(res.n1), res.median1.toFixed(2), res.iqr1.toFixed(2), res.U.toFixed(1), res.Z.toFixed(3), formatPValue(res.pValue), res.effectR.toFixed(3)],
        [res.group2, String(res.n2), res.median2.toFixed(2), res.iqr2.toFixed(2), '', '', '', ''],
      ];
      const summaryText = `Mann-Whitney U test on ${effectiveDep} by ${effectiveGroup}: ${res.group1} (Mdn=${res.median1.toFixed(2)}, IQR=${res.iqr1.toFixed(2)}) vs ${res.group2} (Mdn=${res.median2.toFixed(2)}, IQR=${res.iqr2.toFixed(2)}), U=${res.U.toFixed(1)}, Z=${res.Z.toFixed(3)}, p=${formatPValue(res.pValue)}, r=${res.effectR.toFixed(3)}.`;
      setResultView({
        testFamily: 'Mann-Whitney U',
        title: `Mann-Whitney U Test: ${effectiveDep} by ${effectiveGroup}`,
        summaryText,
        tableMarkdown: [headers.join(' | '), ...tableRows.map((r) => r.join(' | '))].join('\n'),
        headers,
        tableRows,
      });
      onLogAudit('Statistical Analysis', 'Mann-Whitney U', summaryText, false);
    } else if (nonParamTest === 'wilcoxon') {
      const { x, y } = getPairedNumericValues(effectivePair1, effectivePair2);
      const res = wilcoxonSignedRankTest(x, y);
      if (!res) {
        onNotify(isAR ? 'حجم الأزواج غير كافٍ.' : 'Insufficient paired cases.', 'error');
        return;
      }
      const headers = ['Variable', 'N', 'Median', 'IQR', 'Wilcoxon W', 'Z', 'p-value', 'Effect r'];
      const tableRows = [
        [effectivePair1, String(res.n), res.median1.toFixed(2), res.iqr1.toFixed(2), res.W.toFixed(1), res.Z.toFixed(3), formatPValue(res.pValue), res.effectR.toFixed(3)],
        [effectivePair2, String(res.n), res.median2.toFixed(2), res.iqr2.toFixed(2), '', '', '', ''],
      ];
      const summaryText = `Wilcoxon Signed-Rank test (${effectivePair1} Mdn=${res.median1.toFixed(2)} vs ${effectivePair2} Mdn=${res.median2.toFixed(2)}, N=${res.n}): W=${res.W.toFixed(1)}, Z=${res.Z.toFixed(3)}, p=${formatPValue(res.pValue)}, r=${res.effectR.toFixed(3)}.`;
      setResultView({
        testFamily: 'Wilcoxon Signed-Rank',
        title: `Wilcoxon Signed-Rank Test: ${effectivePair1} vs ${effectivePair2}`,
        summaryText,
        tableMarkdown: [headers.join(' | '), ...tableRows.map((r) => r.join(' | '))].join('\n'),
        headers,
        tableRows,
      });
      onLogAudit('Statistical Analysis', 'Wilcoxon Signed-Rank', summaryText, false);
    } else {
      const groups = getGroupedNumericValues(effectiveDep, effectiveGroup);
      const res = kruskalWallisTest(groups);
      if (!res) {
        onNotify(isAR ? 'يلزم مجموعتان على الأقل لكروسكال-واليس.' : 'Need at least 2 valid groups for Kruskal-Wallis.', 'warning');
        return;
      }
      const headers = ['Group', 'N', 'Median', 'IQR', 'Kruskal-Wallis H', 'df', 'p-value', 'Epsilon^2'];
      const tableRows = res.groups.map((g, i) => [
        g.label,
        String(g.n),
        g.median.toFixed(2),
        g.iqr.toFixed(2),
        i === 0 ? res.H.toFixed(3) : '',
        i === 0 ? String(res.df) : '',
        i === 0 ? formatPValue(res.pValue) : '',
        i === 0 ? res.epsilonSquared.toFixed(3) : '',
      ]);
      const summaryText = `Kruskal-Wallis H test on ${effectiveDep} by ${effectiveGroup}: H(${res.df})=${res.H.toFixed(3)}, p=${formatPValue(res.pValue)}, epsilon^2=${res.epsilonSquared.toFixed(3)}.`;
      setResultView({
        testFamily: 'Kruskal-Wallis H',
        title: `Kruskal-Wallis H Test: ${effectiveDep} by ${effectiveGroup}`,
        summaryText,
        tableMarkdown: [headers.join(' | '), ...tableRows.map((r) => r.join(' | '))].join('\n'),
        headers,
        tableRows,
      });
      onLogAudit('Statistical Analysis', 'Kruskal-Wallis H', summaryText, false);
    }
  };

  const runCategorical = () => {
    if (!ensureCanAnalyze()) return;
    if (!effectiveCatRow || !effectiveCatCol || effectiveCatRow === effectiveCatCol) {
      onNotify(isAR ? 'اختر متغيرين فئويين مختلفين.' : 'Select two different categorical variables.', 'warning');
      return;
    }
    const rVals: string[] = [];
    const cVals: string[] = [];
    rows.forEach((r) => {
      const a = String(r[effectiveCatRow] ?? '').trim();
      const b = String(r[effectiveCatCol] ?? '').trim();
      if (a && b) {
        rVals.push(a);
        cVals.push(b);
      }
    });
    const res = chiSquareContingency(rVals, cVals);
    if (!res) {
      onNotify(isAR ? 'يجب أن يحتوي كل متغير فئتين على الأقل.' : 'Each categorical variable needs at least 2 categories.', 'warning');
      return;
    }
    const headers = [`${effectiveCatRow} \\ ${effectiveCatCol}`, ...res.colLabels, 'Row Total'];
    const tableRows = res.rowLabels.map((rl, i) => {
      const rowTotal = res.matrix[i].reduce((s, v) => s + v, 0);
      return [rl, ...res.matrix[i].map(String), String(rowTotal)];
    });
    const fisherPart = res.fisherP !== null ? `, Fisher's Exact p=${formatPValue(res.fisherP)}` : '';
    const summaryText = `Chi-Square test (${effectiveCatRow} x ${effectiveCatCol}, N=${res.total}): chi2(${res.df})=${res.chi2.toFixed(3)}, p=${formatPValue(res.pValue)}, Cramer's V=${res.cramersV.toFixed(3)}${fisherPart}.`;
    const notes: string[] = [];
    if (res.lowExpectedCellsPct > 20) {
      notes.push(
        isAR
          ? `تنبيه: ${res.lowExpectedCellsPct.toFixed(0)}% من الخلايا أقل من التكرار المتوقع 5؛ يُنصح بقراءة اختبار Fisher الدقيق عند الجداول 2×2.`
          : `Note: ${res.lowExpectedCellsPct.toFixed(0)}% of cells have expected count < 5; prefer Fisher's Exact p for 2x2 tables.`
      );
    }
    setResultView({
      testFamily: "Chi-Square / Fisher's Exact",
      title: `Contingency Analysis: ${effectiveCatRow} × ${effectiveCatCol}`,
      summaryText,
      tableMarkdown: [headers.join(' | '), ...tableRows.map((r) => r.join(' | '))].join('\n'),
      headers,
      tableRows,
      notes,
    });
    onLogAudit('Statistical Analysis', 'Chi-Square / Fisher', summaryText, false);
  };

  const runRegression = () => {
    if (!ensureCanAnalyze()) return;
    const preds = regPredictors.filter((p) => p !== effectiveRegTarget);
    if (!effectiveRegTarget || !preds.length) {
      onNotify(
        isAR ? 'اختر المتغير التابع ومتغيراً مستقلاً واحداً على الأقل.' : 'Select a target outcome and at least 1 predictor.',
        'warning'
      );
      return;
    }

    if (regType === 'linear') {
      const completeRows = rows.filter((r) => {
        const yv = r[effectiveRegTarget];
        if (yv === '' || yv === null || yv === undefined || isNaN(Number(yv))) return false;
        return preds.every((p) => {
          const pv = r[p];
          return pv !== '' && pv !== null && pv !== undefined && !isNaN(Number(pv));
        });
      });
      const yVec = completeRows.map((r) => Number(r[effectiveRegTarget]));
      const predMats = preds.map((name) => ({
        name,
        values: completeRows.map((r) => Number(r[name])),
      }));
      const res = multipleLinearRegression(yVec, predMats);
      if (!res) {
        onNotify(isAR ? 'فشل تقدير الانحدار الخطي (بيانات غير كافية أو ارتباط خطي تام).' : 'Linear regression failed (insufficient N or collinearity).', 'error');
        return;
      }
      const headers = ['Predictor', 'B', 'SE', 'Std. Beta', 't', 'p-value'];
      const tableRows = res.coefficients.map((c) => [
        c.name,
        c.B.toFixed(3),
        c.SE.toFixed(3),
        c.name === '(Intercept)' ? '—' : c.betaStd.toFixed(3),
        c.t.toFixed(3),
        formatPValue(c.pValue),
      ]);
      const summaryText = `Multiple Linear Regression predicting ${effectiveRegTarget} (N=${res.n}): R^2=${res.r2.toFixed(3)} (Adj R^2=${res.adjR2.toFixed(3)}), F(${res.df1}, ${res.df2})=${res.F.toFixed(3)}, p=${formatPValue(res.pValue)}, RMSE=${res.rmse.toFixed(2)}.`;
      setResultView({
        testFamily: 'Multiple Linear Regression',
        title: `Linear Regression Model: ${effectiveRegTarget}`,
        summaryText,
        tableMarkdown: [headers.join(' | '), ...tableRows.map((r) => r.join(' | '))].join('\n'),
        headers,
        tableRows,
      });
      onLogAudit('Statistical Analysis', 'Linear Regression', summaryText, false);
    } else {
      // Binary Logistic Regression
      const completeRows = rows.filter((r) => {
        const yv = String(r[effectiveRegTarget] ?? '').trim();
        if (!yv) return false;
        return preds.every((p) => {
          const pv = r[p];
          return pv !== '' && pv !== null && pv !== undefined && !isNaN(Number(pv));
        });
      });
      const categories = Array.from(new Set(completeRows.map((r) => String(r[effectiveRegTarget]).trim())));
      if (categories.length !== 2) {
        onNotify(
          isAR
            ? `الانحدار اللوجستي الثنائي يتطلب فئتين بالضبط في المتغير التابع (الحالي: ${categories.length}).`
            : `Binary Logistic Regression requires exact 2 outcome categories (found ${categories.length}).`,
          'warning'
        );
        return;
      }
      const [negLbl, posLbl] = categories;
      const yBin = completeRows.map((r) => (String(r[effectiveRegTarget]).trim() === posLbl ? 1 : 0));
      const predMats = preds.map((name) => ({
        name,
        values: completeRows.map((r) => Number(r[name])),
      }));
      const res = binaryLogisticRegression(yBin, predMats, negLbl, posLbl);
      if (!res) {
        onNotify(isAR ? 'تعذر تقارب نموذج الانحدار اللوجستي.' : 'Logistic regression model did not converge.', 'error');
        return;
      }
      const headers = ['Predictor', 'B', 'SE', 'Wald', 'p-value', 'Odds Ratio (OR)', '95% CI'];
      const tableRows = res.coefficients.map((c) => [
        c.name,
        c.B.toFixed(3),
        c.SE.toFixed(3),
        c.wald.toFixed(3),
        formatPValue(c.pValue),
        c.oddsRatio.toFixed(3),
        `[${c.ciLow.toFixed(2)}, ${c.ciHigh.toFixed(2)}]`,
      ]);
      const summaryText = `Binary Logistic Regression predicting ${effectiveRegTarget}=${posLbl} vs ${negLbl} (N=${res.n}): Model chi2(${res.dfModel})=${res.chi2Model.toFixed(3)}, p=${formatPValue(res.pModel)}, McFadden R^2=${res.mcFaddenR2.toFixed(3)}, Accuracy=${res.accuracyPct.toFixed(1)}%.`;
      setResultView({
        testFamily: 'Binary Logistic Regression',
        title: `Logistic Regression: ${effectiveRegTarget} (${posLbl} vs ${negLbl})`,
        summaryText,
        tableMarkdown: [headers.join(' | '), ...tableRows.map((r) => r.join(' | '))].join('\n'),
        headers,
        tableRows,
      });
      onLogAudit('Statistical Analysis', 'Logistic Regression', summaryText, false);
    }
  };

  const handlePinCurrentResult = () => {
    if (!resultView) return;
    if (!canEditData) {
      onNotify(
        isAR ? 'وضع القراءة فقط — لا يمكن تثبيت نتائج جديدة.' : 'Read-only mode: pinning results is disabled.',
        'error'
      );
      return;
    }
    const item: PinnedAnalysisResult = {
      id: `pin_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      datasetVersion,
      testFamily: resultView.testFamily,
      title: resultView.title,
      summaryText: resultView.summaryText,
      tableMarkdown: resultView.tableMarkdown,
    };
    onPinAnalysis(item);
    onNotify(
      isAR
        ? 'تم تثبيت النتيجة في التقرير النهائي وسجل المشروع.'
        : 'Pinned analysis result to Deliverables & Project Log.',
      'success'
    );
  };

  const categories: { id: AnalysisCategory; en: string; ar: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'descriptives', en: 'Descriptives', ar: 'الإحصاء الوصفي', icon: BarChart2 },
    { id: 'correlations', en: 'Correlations', ar: 'الارتباط', icon: TrendingUp },
    { id: 'parametric', en: 't-Test / ANOVA', ar: 'الفروق المعلمية', icon: GitCompare },
    { id: 'nonparametric', en: 'Non-Parametric', ar: 'اللامعلمية', icon: Layers },
    { id: 'categorical', en: 'Chi-Square / Fisher', ar: 'المتغيرات الفئوية', icon: Sigma },
    { id: 'regression', en: 'Linear & Logistic', ar: 'الانحدار', icon: Activity },
  ];

  const selectCls =
    'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';
  const labelCls = 'mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-600 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-400">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {isAR ? 'مختبر التحليل الإحصائي المستقل' : 'Statistical Analysis Engine'}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {isAR
                ? 'محرك حسابي محلي 100% دون إنترنت لتنفيذ اختبارات الوصفي والارتباط والفروق المعلمية واللامعلمية وكاي تربيع والانحدار وتثبيتها في فصل النتائج.'
                : 'Independent offline local statistical engine for Descriptives, Correlations, Parametric & Non-Parametric group tests, Chi-Square/Fisher, and Regression with one-click pinning to Chapter 4.'}
            </p>
          </div>
        </div>

        <span className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs font-semibold text-slate-700 dark:border-slate-800 dark:bg-[#111827] dark:text-slate-100">
          N = {rows.length} · {datasetVersion}
        </span>
      </div>

      {/* Category Switcher */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5 dark:border-slate-800 dark:bg-[#111827]">
        {categories.map((cat) => {
          const Icon = cat.icon;
          const active = category === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-blue-700 text-white shadow-sm dark:bg-blue-600'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {isAR ? cat.ar : cat.en}
            </button>
          );
        })}
      </div>

      {/* Configuration & Live Output */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left Control Card */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] lg:col-span-4 space-y-4">
          {category === 'descriptives' && (
            <>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {isAR ? 'الإحصاءات الوصفية للمتغيرات الرقمية' : 'Numeric Variable Descriptives'}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {isAR
                  ? `سيتم تحليل ${numericCols.length} متغيراً رقمياً لحساب المتوسط والانحراف المعياري والوسيط والمدى الربيعي والالتواء.`
                  : `Analyzes ${numericCols.length} numeric columns for Mean, SD, Median, IQR, Min, Max, and Skewness.`}
              </p>
              <button
                type="button"
                disabled={!canRunAnalysis}
                onClick={runDescriptives}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
              >
                <Play className="h-4 w-4" />
                {isAR ? 'تشغيل التحليل الوصفي' : 'Compute Descriptives'}
              </button>
            </>
          )}

          {category === 'correlations' && (
            <>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {isAR ? 'معاملات الارتباط' : 'Bivariate Correlations'}
              </h2>
              <div>
                <label className={labelCls}>{isAR ? 'نوع المعامل' : 'Correlation Coefficient'}</label>
                <select
                  value={corrMethod}
                  onChange={(e) => setCorrMethod(e.target.value as 'pearson' | 'spearman' | 'kendall')}
                  className={selectCls}
                >
                  <option value="pearson">Pearson (r) — Parametric</option>
                  <option value="spearman">Spearman (ρ) — Rank</option>
                  <option value="kendall">Kendall&apos;s tau-b (τb) — Ordinal / Ties</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>
                  {isAR ? 'اختر متغيرين فأكثر' : 'Select 2+ Numeric Variables'}
                </label>
                <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950/60">
                  {numericCols.map((c) => (
                    <label key={c.name} className="flex cursor-pointer items-center gap-2 text-xs text-slate-800 dark:text-slate-100">
                      <input
                        type="checkbox"
                        checked={selectedCorrVars.includes(c.name)}
                        onChange={() =>
                          setSelectedCorrVars((prev) =>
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
              <button
                type="button"
                disabled={!canRunAnalysis}
                onClick={runCorrelations}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
              >
                <Play className="h-4 w-4" />
                {isAR ? 'حساب مصفوفة الارتباط' : 'Compute Correlation Matrix'}
              </button>
            </>
          )}

          {category === 'parametric' && (
            <>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {isAR ? 'اختبارات الفروق المعلمية' : 'Parametric Group Comparisons'}
              </h2>
              <div>
                <label className={labelCls}>{isAR ? 'الاختبار' : 'Test Procedure'}</label>
                <select
                  value={paramTest}
                  onChange={(e) => setParamTest(e.target.value as 'indep_t' | 'paired_t' | 'anova')}
                  className={selectCls}
                >
                  <option value="indep_t">{isAR ? 'اختبار ت للعينات المستقلة (+ Welch + Levene)' : 'Independent t-Test (+ Welch & Levene)'}</option>
                  <option value="paired_t">{isAR ? 'اختبار ت للعينات المزدوجة' : 'Paired-Samples t-Test'}</option>
                  <option value="anova">{isAR ? 'تحليل التباين الأحادي One-Way ANOVA' : 'One-Way ANOVA (F, Eta-sq)'}</option>
                </select>
              </div>
              {paramTest === 'paired_t' ? (
                <>
                  <div>
                    <label className={labelCls}>{isAR ? 'القياس الأول (القبلي)' : 'Variable 1 (Pre)'}</label>
                    <select value={effectivePair1} onChange={(e) => setPairVar1(e.target.value)} className={selectCls}>
                      {numericCols.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>{isAR ? 'القياس الثاني (البعدي)' : 'Variable 2 (Post)'}</label>
                    <select value={effectivePair2} onChange={(e) => setPairVar2(e.target.value)} className={selectCls}>
                      {numericCols.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                    </select>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className={labelCls}>{isAR ? 'المتغير التابع الكمي' : 'Dependent Numeric Variable'}</label>
                    <select value={effectiveDep} onChange={(e) => setDepVar(e.target.value)} className={selectCls}>
                      {numericCols.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>{isAR ? 'متغير المجموعات' : 'Grouping Factor'}</label>
                    <select value={effectiveGroup} onChange={(e) => setGroupVar(e.target.value)} className={selectCls}>
                      {categoricalCols.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                    </select>
                  </div>
                </>
              )}
              <button
                type="button"
                disabled={!canRunAnalysis}
                onClick={runParametric}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
              >
                <Play className="h-4 w-4" />
                {isAR ? 'تنفيذ الاختبار المعلمي' : 'Run Parametric Test'}
              </button>
            </>
          )}

          {category === 'nonparametric' && (
            <>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {isAR ? 'الاختبارات اللامعلمية' : 'Non-Parametric Tests'}
              </h2>
              <div>
                <label className={labelCls}>{isAR ? 'الاختبار' : 'Test Procedure'}</label>
                <select
                  value={nonParamTest}
                  onChange={(e) => setNonParamTest(e.target.value as 'mann_whitney' | 'wilcoxon' | 'kruskal')}
                  className={selectCls}
                >
                  <option value="mann_whitney">{isAR ? 'مان-ويتني (Mann-Whitney U)' : 'Mann-Whitney U (2 Independent Groups)'}</option>
                  <option value="wilcoxon">{isAR ? 'ويلكوكسون (Wilcoxon Signed-Rank)' : 'Wilcoxon Signed-Rank (Paired)'}</option>
                  <option value="kruskal">{isAR ? 'كروسكال-واليس (Kruskal-Wallis H)' : 'Kruskal-Wallis H (k Groups)'}</option>
                </select>
              </div>
              {nonParamTest === 'wilcoxon' ? (
                <>
                  <div>
                    <label className={labelCls}>{isAR ? 'القياس الأول (القبلي)' : 'Variable 1 (Pre)'}</label>
                    <select value={effectivePair1} onChange={(e) => setPairVar1(e.target.value)} className={selectCls}>
                      {numericCols.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>{isAR ? 'القياس الثاني (البعدي)' : 'Variable 2 (Post)'}</label>
                    <select value={effectivePair2} onChange={(e) => setPairVar2(e.target.value)} className={selectCls}>
                      {numericCols.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                    </select>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className={labelCls}>{isAR ? 'المتغير التابع' : 'Outcome Variable'}</label>
                    <select value={effectiveDep} onChange={(e) => setDepVar(e.target.value)} className={selectCls}>
                      {numericCols.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>{isAR ? 'متغير المجموعات' : 'Grouping Factor'}</label>
                    <select value={effectiveGroup} onChange={(e) => setGroupVar(e.target.value)} className={selectCls}>
                      {categoricalCols.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                    </select>
                  </div>
                </>
              )}
              <button
                type="button"
                disabled={!canRunAnalysis}
                onClick={runNonParametric}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
              >
                <Play className="h-4 w-4" />
                {isAR ? 'تنفيذ الاختبار اللامعلمي' : 'Run Non-Parametric Test'}
              </button>
            </>
          )}

          {category === 'categorical' && (
            <>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {isAR ? 'اختبار كاي تربيع وفيشر الدقيق' : "Chi-Square & Fisher's Exact Test"}
              </h2>
              <div>
                <label className={labelCls}>{isAR ? 'متغير الصفوف (الفئوي الأول)' : 'Row Variable'}</label>
                <select value={effectiveCatRow} onChange={(e) => setCatRowVar(e.target.value)} className={selectCls}>
                  {categoricalCols.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className={labelCls}>{isAR ? 'متغير الأعمدة (الفئوي الثاني)' : 'Column Variable'}</label>
                <select value={effectiveCatCol} onChange={(e) => setCatColVar(e.target.value)} className={selectCls}>
                  {categoricalCols.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                </select>
              </div>
              <button
                type="button"
                disabled={!canRunAnalysis}
                onClick={runCategorical}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
              >
                <Play className="h-4 w-4" />
                {isAR ? 'تحليل جدول الاقتران' : 'Run Contingency Analysis'}
              </button>
            </>
          )}

          {category === 'regression' && (
            <>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {isAR ? 'نمذجة الانحدار الخطي واللوجستي' : 'Linear & Logistic Regression'}
              </h2>
              <div>
                <label className={labelCls}>{isAR ? 'نموذج الانحدار' : 'Regression Model'}</label>
                <select
                  value={regType}
                  onChange={(e) => {
                    setRegType(e.target.value as 'linear' | 'logistic');
                    setRegTarget('');
                  }}
                  className={selectCls}
                >
                  <option value="linear">{isAR ? 'انحدار خطي متعدد (OLS)' : 'Multiple Linear Regression (OLS)'}</option>
                  <option value="logistic">{isAR ? 'انحدار لوجستي ثنائي (OR)' : 'Binary Logistic Regression (Odds Ratio)'}</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>
                  {regType === 'linear'
                    ? isAR ? 'المتغير التابع (كمي)' : 'Dependent Outcome (Numeric)'
                    : isAR ? 'المتغير التابع (فئتان فقط)' : 'Binary Outcome (2 Categories)'}
                </label>
                <select value={effectiveRegTarget} onChange={(e) => setRegTarget(e.target.value)} className={selectCls}>
                  {(regType === 'linear' ? numericCols : categoricalCols).map((c) => (
                    <option key={c.name} value={c.name}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>{isAR ? 'المتغيرات المستقلة (المنبئات)' : 'Independent Predictors'}</label>
                <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950/60">
                  {numericCols
                    .filter((c) => c.name !== effectiveRegTarget)
                    .map((c) => (
                      <label key={c.name} className="flex cursor-pointer items-center gap-2 text-xs text-slate-800 dark:text-slate-100">
                        <input
                          type="checkbox"
                          checked={regPredictors.includes(c.name)}
                          onChange={() =>
                            setRegPredictors((prev) =>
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
              <button
                type="button"
                disabled={!canRunAnalysis}
                onClick={runRegression}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
              >
                <Play className="h-4 w-4" />
                {isAR ? 'تقدير نموذج الانحدار' : 'Fit Regression Model'}
              </button>
            </>
          )}
        </div>

        {/* Right Result Display Card */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {resultView ? resultView.title : isAR ? 'نتائج التحليل الإحصائي' : 'Statistical Output'}
            </h2>
            {resultView && (
              <button
                type="button"
                disabled={!canEditData}
                onClick={handlePinCurrentResult}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-500 cursor-pointer"
              >
                <Pin className="h-3.5 w-3.5" />
                {isAR ? 'تثبيت في التقرير والسجل' : 'Pin to Report & Log'}
              </button>
            )}
          </div>

          {!resultView ? (
            <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
              {isAR
                ? 'اختر الاختبار الإحصائي والمتغيرات من اللوحة الجانبية واضغط تشغيل لعرض الجدول والنتائج هنا.'
                : 'Select a test category and variables from the configuration panel and click Run to view computed statistics.'}
            </div>
          ) : (
            <div className="mt-4 space-y-3.5">
              {resultView.assumptionWarning && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-500/35 dark:bg-amber-500/10 dark:text-amber-300">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{resultView.assumptionWarning}</span>
                </div>
              )}

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-800 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-200">
                {resultView.summaryText}
              </div>

              <div dir="ltr" className="max-h-[380px] overflow-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="sticky top-0 bg-slate-100 dark:bg-slate-900">
                    <tr>
                      {resultView.headers.map((h) => (
                        <th key={h} className="border-b border-slate-200 px-3 py-2.5 font-semibold text-slate-800 dark:border-slate-800 dark:text-slate-100">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {resultView.tableRows.map((tr, rIdx) => (
                      <tr key={rIdx} className="border-b border-slate-100 hover:bg-blue-50/70 dark:border-slate-800/80 dark:hover:bg-blue-500/10">
                        {tr.map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            className={`px-3 py-2 ${cIdx === 0 ? 'font-semibold text-slate-900 dark:text-slate-100' : 'font-mono tabular-nums text-slate-700 dark:text-slate-300'}`}
                          >
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {resultView.notes?.map((note, idx) => (
                <p key={idx} className="text-xs text-slate-500 dark:text-slate-400">
                  {note}
                </p>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
