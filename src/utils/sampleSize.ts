import { OutputLang } from '../types/research';
import { normalInv } from './statsMath';

export type SampleDesignKey = 'prevalence' | 'two_means' | 'two_props' | 'correlation' | 'paired';

export interface SampleSizeParams {
  design: SampleDesignKey;
  confidence: number;
  proportion: number;
  margin: number;
  popN: number;
  alpha: number;
  power: number;
  cohenD: number;
  ratio: number;
  p1: number;
  p2: number;
  corrR: number;
  pairedD: number;
  clusterM: number;
  icc: number;
  attritionPct: number;
}

export interface SampleSizeOutput {
  baseN: number;
  baseDetail: string;
  deff: number;
  afterDeff: number;
  finalN: number;
  methodologyParagraph: string;
}

export function computeSampleSize(params: SampleSizeParams, lang: OutputLang): SampleSizeOutput {
  const m = Math.max(1, params.clusterM || 1);
  const icc = Math.min(1, Math.max(0, params.icc || 0));
  const attrition = Math.min(90, Math.max(0, params.attritionPct || 0));
  const deff = 1 + (m - 1) * icc;

  let baseN = 0;
  let baseDetail = '';
  let enDesc = '';
  let arDesc = '';

  if (params.design === 'prevalence') {
    const conf = params.confidence;
    const P = Math.min(0.99, Math.max(0.01, params.proportion || 0.5));
    const d = Math.max(0.001, params.margin || 0.05);
    const popN = Math.max(0, params.popN || 0);
    const Z = normalInv(1 - (1 - conf) / 2);
    const n0 = (Z * Z * P * (1 - P)) / (d * d);
    const nFPC = popN > 0 ? n0 / (1 + (n0 - 1) / popN) : n0;
    baseN = Math.ceil(nFPC);
    baseDetail = popN > 0 ? `n₀=${Math.ceil(n0)}, FPC (N=${popN.toLocaleString()})` : `Cochran n₀ (Z=${Z.toFixed(2)})`;
    enDesc = `Using Cochran's single-proportion formula n₀ = Z²·P(1−P)/d² with a ${(conf * 100).toFixed(0)}% confidence level (Z = ${Z.toFixed(3)}), expected prevalence P = ${(P * 100).toFixed(1)}%, and margin of error d = ${(d * 100).toFixed(1)}%${popN > 0 ? `, followed by Finite Population Correction for N = ${popN.toLocaleString()}` : ''}, the required base sample size was ${baseN} participants.`;
    arDesc = `باستخدام معادلة كوكران لنسبة واحدة n₀ = Z²·P(1−P)/d² عند مستوى ثقة ${(conf * 100).toFixed(0)}% (Z = ${Z.toFixed(3)})، ونسبة متوقعة P = ${(P * 100).toFixed(1)}%، وهامش خطأ d = ${(d * 100).toFixed(1)}%${popN > 0 ? ` مع تطبيق معامل تصحيح المجتمع المحدود لعدد مجتمع كلي N = ${popN.toLocaleString()}` : ''}، بلغ حجم العينة الأساسي ${baseN} مشاركاً.`;
  } else if (params.design === 'two_means') {
    const alpha = params.alpha;
    const power = params.power;
    const d = Math.max(0.05, params.cohenD || 0.5);
    const k = Math.max(0.1, params.ratio || 1);
    const za = normalInv(1 - alpha / 2);
    const zb = normalInv(power);
    const n1 = Math.ceil(((1 + 1 / k) * Math.pow(za + zb, 2)) / (d * d));
    const n2 = Math.ceil(n1 * k);
    baseN = n1 + n2;
    baseDetail = `n₁=${n1}, n₂=${n2}`;
    enDesc = `For comparing two independent group means at a two-tailed significance level α = ${alpha}, statistical power (1−β) = ${(power * 100).toFixed(0)}%, Cohen's effect size d = ${d.toFixed(2)}, and allocation ratio ${k}:1, the calculated base sample was ${baseN} participants (n₁ = ${n1}, n₂ = ${n2}).`;
    arDesc = `لمقارنة متوسطي مجموعتين مستقلتين عند مستوى دلالة ثنائي الطرف α = ${alpha}، وقوة إحصائية (1−β) = ${(power * 100).toFixed(0)}%، وحجم أثر كوهين d = ${d.toFixed(2)}، ونسبة توزيع ${k}:1، بلغ حجم العينة الأساسي ${baseN} مشاركاً (n₁ = ${n1}، n₂ = ${n2}).`;
  } else if (params.design === 'two_props') {
    const alpha = params.alpha;
    const power = params.power;
    const p1 = Math.min(0.99, Math.max(0.01, params.p1 || 0.4));
    const p2 = Math.min(0.99, Math.max(0.01, params.p2 || 0.6));
    const diff = Math.max(0.01, Math.abs(p1 - p2));
    const pBar = (p1 + p2) / 2;
    const za = normalInv(1 - alpha / 2);
    const zb = normalInv(power);
    const nPerGroup = Math.ceil(
      Math.pow(
        za * Math.sqrt(2 * pBar * (1 - pBar)) + zb * Math.sqrt(p1 * (1 - p1) + p2 * (1 - p2)),
        2
      ) /
        (diff * diff)
    );
    baseN = nPerGroup * 2;
    baseDetail = `${nPerGroup} per group`;
    enDesc = `For comparing two independent proportions (P₁ = ${(p1 * 100).toFixed(1)}% vs. P₂ = ${(p2 * 100).toFixed(1)}%) at α = ${alpha} (two-tailed) and power = ${(power * 100).toFixed(0)}%, the required base sample was ${nPerGroup} per group (${baseN} total).`;
    arDesc = `لمقارنة نسبتين مستقلتين (P₁ = ${(p1 * 100).toFixed(1)}% مقابل P₂ = ${(p2 * 100).toFixed(1)}%) عند مستوى دلالة α = ${alpha} وقوة إحصائية ${(power * 100).toFixed(0)}%، بلغ حجم العينة الأساسي ${nPerGroup} مشاركاً لكل مجموعة (إجمالي ${baseN}).`;
  } else if (params.design === 'correlation') {
    const alpha = params.alpha;
    const power = params.power;
    const r = Math.min(0.95, Math.max(0.05, Math.abs(params.corrR || 0.3)));
    const za = normalInv(1 - alpha / 2);
    const zb = normalInv(power);
    const fz = 0.5 * Math.log((1 + r) / (1 - r));
    baseN = Math.ceil(Math.pow((za + zb) / fz, 2) + 3);
    baseDetail = `Fisher's z = ${fz.toFixed(3)}`;
    enDesc = `Using Fisher's z-transformation for bivariate correlation analysis with an expected correlation coefficient r = ${r.toFixed(2)}, two-tailed α = ${alpha}, and power (1−β) = ${(power * 100).toFixed(0)}%, the required base sample size was ${baseN} participants.`;
    arDesc = `باستخدام تحويل فيشر (Fisher's z) لدراسة الارتباط الثنائي عند معامل ارتباط متوقع r = ${r.toFixed(2)}، ومستوى دلالة α = ${alpha}، وقوة إحصائية ${(power * 100).toFixed(0)}%، بلغ حجم العينة الأساسي ${baseN} مشاركاً.`;
  } else {
    const alpha = params.alpha;
    const power = params.power;
    const dz = Math.max(0.05, params.pairedD || 0.5);
    const za = normalInv(1 - alpha / 2);
    const zb = normalInv(power);
    baseN = Math.ceil(Math.pow((za + zb) / dz, 2) + (za * za) / 2);
    baseDetail = 'Paired / Repeated';
    enDesc = `For a paired / repeated-measures design assuming a standardized mean difference d_z = ${dz.toFixed(2)}, two-tailed α = ${alpha}, and power (1−β) = ${(power * 100).toFixed(0)}%, the required base sample size was ${baseN} paired participants.`;
    arDesc = `لتصميم القياسات المتكررة أو الأزواج المرتبطة بافتراض حجم أثر معياري d_z = ${dz.toFixed(2)}، ومستوى دلالة α = ${alpha}، وقوة إحصائية ${(power * 100).toFixed(0)}%، بلغ حجم العينة الأساسي ${baseN} مشاركاً.`;
  }

  const afterDeff = Math.ceil(baseN * deff);
  const finalN = Math.ceil(afterDeff / (1 - attrition / 100));

  let methodologyParagraph = '';
  if (lang === 'EN') {
    const clusterTxt =
      m > 1
        ? ` Adjusting for cluster sampling with a Design Effect DEFF = 1 + (${m} − 1) × ${icc} = ${deff.toFixed(2)} increased the sample to ${afterDeff}.`
        : '';
    const attrTxt =
      attrition > 0
        ? ` Accounting for an anticipated ${attrition}% non-response/attrition rate (N_final = ${afterDeff} / (1 − ${(attrition / 100).toFixed(2)})), the final target sample size was established at N = ${finalN} participants.`
        : ` The final target sample size was established at N = ${finalN} participants.`;
    methodologyParagraph = `Sample Size Determination:\n${enDesc}${clusterTxt}${attrTxt}`;
  } else {
    const clusterTxt =
      m > 1
        ? ` وبعد التعديل لأثر التصميم العنقودي DEFF = 1 + (${m} − 1) × ${icc} = ${deff.toFixed(2)} ارتفع العدد إلى ${afterDeff} مشاركاً.`
        : '';
    const attrTxt =
      attrition > 0
        ? ` وبإضافة هامش ${attrition}% لتعويض الفاقد أو عدم الاستجابة المتوقع (N_final = ${afterDeff} / (1 − ${(attrition / 100).toFixed(2)}))، تم اعتماد حجم العينة النهائي بواقع N = ${finalN} مشاركاً.`
        : ` وعليه، تم اعتماد حجم العينة النهائي بواقع N = ${finalN} مشاركاً.`;
    methodologyParagraph = `تحديد حجم العينة:\n${arDesc}${clusterTxt}${attrTxt}`;
  }

  return { baseN, baseDetail, deff, afterDeff, finalN, methodologyParagraph };
}
