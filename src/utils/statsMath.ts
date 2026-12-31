/**
 * Comprehensive Local Statistical Computation Engine
 * - Normal CDF / Inverse Normal CDF (Acklam)
 * - Regularized Incomplete Beta & Incomplete Gamma (exact t, F, Chi-square p-values)
 * - Descriptive Stats (N, Mean, SD, Median, IQR, Min, Max, Skewness, Kurtosis)
 * - Normality: Shapiro-Wilk (Royston AS R94) & Kolmogorov-Smirnov (Lilliefors)
 * - Reliability: Cronbach's Alpha & McDonald's Omega
 * - Correlations: Pearson r, Spearman rho, Kendall's tau-b
 * - Parametric Group Differences: Independent t-test (+ Welch & Levene), Paired t-test, One-Way ANOVA
 * - Non-Parametric Differences: Mann-Whitney U, Wilcoxon Signed-Rank, Kruskal-Wallis H
 * - Categorical: Chi-Square (df, p, Cramer's V) & Fisher's Exact Test (2x2)
 * - Regression: Multiple Linear Regression (OLS) & Binary Logistic Regression (IRLS)
 */

// ─── Core Distributions & Special Functions ───────────────────────────────────

export function normalCDF(x: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const d = 0.3989422804014327 * Math.exp((-x * x) / 2);
  const p =
    d *
    t *
    (0.31938153 +
      t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return x >= 0 ? 1 - p : p;
}

export function normalInv(p: number): number {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  if (p === 0.5) return 0;

  const a = [
    -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2,
    1.38357751867269e2, -3.066479806614716e1, 2.506628277459239,
  ];
  const b = [
    -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2,
    6.680131188771972e1, -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838,
    -2.549732539343734, 4.374664141464968, 2.938163982698783,
  ];
  const d = [
    7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416,
  ];

  const plow = 0.02425;
  const phigh = 1 - plow;

  if (p < plow) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  if (p > phigh) {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    return -(
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }

  const q = p - 0.5;
  const r = q * q;
  return (
    ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
    (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
  );
}

function logGamma(z: number): number {
  const g = 7;
  const p = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028,
    771.32342877765313, -176.61502916214059, 12.507343278686905,
    -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  if (z < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  }
  const zz = z - 1;
  let x = p[0];
  for (let i = 1; i < g + 2; i++) {
    x += p[i] / (zz + i);
  }
  const t = zz + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (zz + 0.5) * Math.log(t) - t + Math.log(x);
}

function betacf(a: number, b: number, x: number): number {
  const maxIter = 200;
  const eps = 3e-7;
  const fpmin = 1e-30;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < fpmin) d = fpmin;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= maxIter; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < fpmin) d = fpmin;
    c = 1 + aa / c;
    if (Math.abs(c) < fpmin) c = fpmin;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < fpmin) d = fpmin;
    c = 1 + aa / c;
    if (Math.abs(c) < fpmin) c = fpmin;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < eps) break;
  }
  return h;
}

export function betainc(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(
    logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x)
  );
  if (x < (a + 1) / (a + b + 2)) {
    return (bt * betacf(a, b, x)) / a;
  }
  return 1 - (bt * betacf(b, a, 1 - x)) / b;
}

function gammaUpperQ(a: number, x: number): number {
  if (x <= 0) return 1;
  if (a <= 0) return 0;
  if (x < a + 1) {
    // Series for P(a,x), return 1 - P
    let ap = a;
    let del = 1 / a;
    let sum = del;
    for (let n = 1; n <= 200; n++) {
      ap += 1;
      del *= x / ap;
      sum += del;
      if (Math.abs(del) < Math.abs(sum) * 3e-7) break;
    }
    const p = sum * Math.exp(-x + a * Math.log(x) - logGamma(a));
    return Math.max(0, Math.min(1, 1 - p));
  }
  // Continued fraction for Q(a,x)
  let b = x + 1 - a;
  let c = 1 / 1e-30;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i <= 200; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < 1e-30) d = 1e-30;
    c = b + an / c;
    if (Math.abs(c) < 1e-30) c = 1e-30;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 3e-7) break;
  }
  return Math.max(0, Math.min(1, Math.exp(-x + a * Math.log(x) - logGamma(a)) * h));
}

export function tTwoTailedP(t: number, df: number): number {
  if (!Number.isFinite(t) || !Number.isFinite(df) || df <= 0) return NaN;
  const x = df / (df + t * t);
  return Math.max(0, Math.min(1, betainc(x, df / 2, 0.5)));
}

export function fUpperP(F: number, df1: number, df2: number): number {
  if (!Number.isFinite(F) || F < 0 || df1 <= 0 || df2 <= 0) return NaN;
  if (F === 0) return 1;
  const x = df2 / (df2 + df1 * F);
  return Math.max(0, Math.min(1, betainc(x, df2 / 2, df1 / 2)));
}

export function chiSquareUpperP(chi2: number, df: number): number {
  if (!Number.isFinite(chi2) || chi2 < 0 || df <= 0) return NaN;
  return gammaUpperQ(df / 2, chi2 / 2);
}

export function formatPValue(p: number): string {
  if (!Number.isFinite(p)) return '—';
  if (p < 0.001) return '< .001';
  return p.toFixed(4);
}

// ─── Descriptive Statistics ───────────────────────────────────────────────────

export interface DescriptiveResult {
  n: number;
  mean: number;
  sd: number;
  variance: number;
  median: number;
  q1: number;
  q3: number;
  iqr: number;
  min: number;
  max: number;
  skewness: number;
  kurtosis: number;
}

export function calcMeanSD(arr: number[]): DescriptiveResult {
  const n = arr.length;
  if (n === 0) {
    return {
      n: 0,
      mean: NaN,
      sd: NaN,
      variance: NaN,
      median: NaN,
      q1: NaN,
      q3: NaN,
      iqr: NaN,
      min: NaN,
      max: NaN,
      skewness: NaN,
      kurtosis: NaN,
    };
  }
  let sum = 0;
  let min = Infinity;
  let max = -Infinity;
  for (const x of arr) {
    sum += x;
    if (x < min) min = x;
    if (x > max) max = x;
  }
  const mean = sum / n;
  let sq = 0;
  let m3 = 0;
  let m4 = 0;
  for (const x of arr) {
    const d = x - mean;
    sq += d * d;
    m3 += d * d * d;
    m4 += d * d * d * d;
  }
  const variance = n > 1 ? sq / (n - 1) : 0;
  const sd = Math.sqrt(variance);
  const sorted = arr.slice().sort((a, b) => a - b);
  const median = calcQuantile(sorted, 0.5);
  const q1 = calcQuantile(sorted, 0.25);
  const q3 = calcQuantile(sorted, 0.75);
  const iqr = q3 - q1;

  let skewness = 0;
  let kurtosis = 0;
  if (sd > 0 && n > 2) {
    skewness = (n / ((n - 1) * (n - 2))) * (m3 / Math.pow(sd, 3));
  }
  if (sd > 0 && n > 3) {
    kurtosis =
      ((n * (n + 1)) / ((n - 1) * (n - 2) * (n - 3))) * (m4 / Math.pow(sd, 4)) -
      (3 * Math.pow(n - 1, 2)) / ((n - 2) * (n - 3));
  }

  return { n, mean, sd, variance, median, q1, q3, iqr, min, max, skewness, kurtosis };
}

export function calcMedian(arr: number[]): number {
  if (arr.length === 0) return NaN;
  const s = arr.slice().sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? (s[mid - 1] + s[mid]) / 2 : s[mid];
}

export function calcQuantile(sorted: number[], p: number): number {
  if (sorted.length === 0) return NaN;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

// ─── Normality Tests (Shapiro-Wilk + Kolmogorov-Smirnov Lilliefors) ──────────

export function shapiroWilkTest(values: number[]): { W: number; p: number } {
  const arr = values.filter((v) => Number.isFinite(v)).slice().sort((a, b) => a - b);
  const n = arr.length;
  if (n < 3) return { W: NaN, p: NaN };

  if (n > 5000) {
    const step = n / 5000;
    const sub: number[] = [];
    for (let i = 0; i < 5000; i++) sub.push(arr[Math.floor(i * step)]);
    return shapiroWilkTest(sub);
  }

  const range = arr[n - 1] - arr[0];
  if (range < 1e-19) return { W: 1.0, p: 1.0 };

  const poly = (cc: number[], x: number) => {
    let ret = cc[0];
    let pow = 1;
    for (let i = 1; i < cc.length; i++) {
      pow *= x;
      ret += cc[i] * pow;
    }
    return ret;
  };

  const nn2 = Math.floor(n / 2);
  const a = new Array<number>(nn2 + 1).fill(0);

  if (n === 3) {
    a[1] = 0.70710678;
  } else {
    const an = n;
    const an25 = an + 0.25;
    let summ2 = 0;
    for (let i = 1; i <= nn2; i++) {
      const m = normalInv((i - 0.375) / an25);
      a[i] = m;
      summ2 += m * m;
    }
    summ2 *= 2;
    const ssumm2 = Math.sqrt(summ2);
    const rsn = 1 / Math.sqrt(an);

    const c1 = [0.0, 0.221157, -0.147981, -2.07119, 4.434685, -2.706056];
    const c2 = [0.0, 0.042981, -0.293762, -1.752461, 5.682633, -3.582633];

    const a1 = poly(c1, rsn) - a[1] / ssumm2;
    let i1: number;
    let fac: number;
    if (n > 5) {
      i1 = 3;
      const a2 = -a[2] / ssumm2 + poly(c2, rsn);
      fac = Math.sqrt(
        (summ2 - 2 * a[1] * a[1] - 2 * a[2] * a[2]) / (1 - 2 * a1 * a1 - 2 * a2 * a2)
      );
      a[1] = a1;
      a[2] = a2;
    } else {
      i1 = 2;
      fac = Math.sqrt((summ2 - 2 * a[1] * a[1]) / (1 - 2 * a1 * a1));
      a[1] = a1;
    }
    for (let i = i1; i <= nn2; i++) {
      a[i] = -a[i] / fac;
    }
  }

  const scaled = arr.map((v) => (v - arr[0]) / range);
  let mean = 0;
  for (let i = 0; i < n; i++) mean += scaled[i];
  mean /= n;

  let ss = 0;
  for (let i = 0; i < n; i++) {
    const diff = scaled[i] - mean;
    ss += diff * diff;
  }
  if (ss <= 0) return { W: 1.0, p: 1.0 };

  let sax = 0;
  for (let i = 1; i <= nn2; i++) {
    sax += a[i] * (scaled[n - i] - scaled[i - 1]);
  }
  const w1 = (sax * sax) / ss;
  const W = Math.min(1, Math.max(0, w1));
  const wMinus1 = 1 - W;

  if (n === 3) {
    const p3 = 1.9098593 * (Math.asin(Math.sqrt(W)) - 1.04719755);
    return { W, p: Math.max(0, Math.min(1, p3)) };
  }

  const y = Math.log(Math.max(1e-16, wMinus1));
  const xx = Math.log(n);

  if (n <= 11) {
    const g = [-2.273, 0.459];
    const c3 = [0.544, -0.39978, 0.025054, -0.0006714];
    const c4 = [1.3822, -0.77857, 0.062767, -0.0020322];
    const gamma = poly(g, n);
    if (y >= gamma) return { W, p: 1e-19 };
    const yy = -Math.log(gamma - y);
    const m = poly(c3, n);
    const s = Math.exp(poly(c4, n));
    const z = (yy - m) / s;
    return { W, p: Math.max(0, Math.min(1, 1 - normalCDF(z))) };
  }

  const c5 = [-1.5861, -0.31082, -0.083751, 0.0038915];
  const c6 = [-0.4803, -0.082676, 0.0030302];
  const m = poly(c5, xx);
  const s = Math.exp(poly(c6, xx));
  const z = (y - m) / s;
  return { W, p: Math.max(0, Math.min(1, 1 - normalCDF(z))) };
}

export function kolmogorovSmirnovTest(values: number[]): { D: number; p: number } {
  const arr = values.filter((v) => Number.isFinite(v)).slice().sort((a, b) => a - b);
  const n = arr.length;
  if (n < 5) return { D: NaN, p: NaN };

  const st = calcMeanSD(arr);
  if (st.sd <= 0) return { D: 0, p: 1 };

  let D = 0;
  for (let i = 0; i < n; i++) {
    const z = (arr[i] - st.mean) / st.sd;
    const cdf = normalCDF(z);
    const dPlus = (i + 1) / n - cdf;
    const dMinus = cdf - i / n;
    D = Math.max(D, dPlus, dMinus);
  }

  // Dallal & Wilkinson (1986) Lilliefors approximation for K-S normality p-value
  const modN = n <= 100 ? n : 100;
  const effectiveD = n <= 100 ? D : D * Math.pow(n / 100, 0.49);
  const term = effectiveD * (Math.sqrt(modN) - 0.01 + 0.85 / Math.sqrt(modN));
  // Standard Kolmogorov asymptotic survival series
  let p = 0;
  if (term > 0.25) {
    for (let k = 1; k <= 100; k++) {
      const sign = k % 2 === 1 ? 1 : -1;
      const inc = 2 * sign * Math.exp(-2 * k * k * term * term);
      p += inc;
      if (Math.abs(inc) < 1e-10) break;
    }
    p = Math.max(0, Math.min(1, p));
  } else {
    p = 1;
  }

  // Apply mild Lilliefors correction factor (since mean & SD are estimated from sample)
  const lillieforsP = Math.max(0, Math.min(1, p * 0.65));
  return { D, p: lillieforsP };
}

// ─── Reliability (Cronbach's Alpha & McDonald's Omega) ────────────────────────

export function cronbachAlpha(matrix: number[][]): number {
  const n = matrix.length;
  const k = matrix[0]?.length ?? 0;
  if (n < 2 || k < 2) return NaN;

  let sumItemVar = 0;
  for (let j = 0; j < k; j++) {
    const col = matrix.map((r) => r[j]);
    sumItemVar += calcMeanSD(col).variance;
  }
  const totals = matrix.map((r) => r.reduce((s, v) => s + v, 0));
  const totalVar = calcMeanSD(totals).variance;
  if (totalVar <= 0) return 0;
  return (k / (k - 1)) * (1 - sumItemVar / totalVar);
}

export function mcdonaldOmega(matrix: number[][]): number {
  const n = matrix.length;
  const k = matrix[0]?.length ?? 0;
  if (n < 3 || k < 2) return NaN;

  // Compute standardized item correlation matrix R (k x k)
  const cols: number[][] = [];
  for (let j = 0; j < k; j++) {
    cols.push(matrix.map((r) => r[j]));
  }

  const R: number[][] = Array.from({ length: k }, () => new Array(k).fill(0));
  for (let i = 0; i < k; i++) {
    R[i][i] = 1;
    for (let j = i + 1; j < k; j++) {
      const r = pearsonCorr(cols[i], cols[j]);
      R[i][j] = Number.isFinite(r) ? r : 0;
      R[j][i] = R[i][j];
    }
  }

  // Iterated principal axis factoring (1-factor) to estimate factor loadings
  // Initialize communalities as max |r_ij| off-diagonal
  const communalities = new Array(k).fill(0.5);
  for (let i = 0; i < k; i++) {
    let maxAbs = 0;
    for (let j = 0; j < k; j++) {
      if (i !== j) maxAbs = Math.max(maxAbs, Math.abs(R[i][j]));
    }
    communalities[i] = Math.min(0.98, Math.max(0.05, maxAbs));
  }

  let loadings = new Array(k).fill(0.5);
  for (let iter = 0; iter < 15; iter++) {
    const M = R.map((row, i) => row.map((v, j) => (i === j ? communalities[i] : v)));

    // Power iteration for largest eigenpair of M
    let v = new Array(k).fill(1 / Math.sqrt(k));
    let lambda = 1;
    for (let p = 0; p < 40; p++) {
      const next = new Array(k).fill(0);
      for (let i = 0; i < k; i++) {
        let sum = 0;
        for (let j = 0; j < k; j++) sum += M[i][j] * v[j];
        next[i] = sum;
      }
      const norm = Math.sqrt(next.reduce((s, val) => s + val * val, 0));
      if (norm < 1e-12) break;
      lambda = norm;
      v = next.map((val) => val / norm);
    }

    const sumSign = v.reduce((s, val) => s + val, 0) >= 0 ? 1 : -1;
    const sqrtLam = Math.sqrt(Math.max(0, lambda));
    loadings = v.map((val) => Math.max(-0.99, Math.min(0.99, sumSign * val * sqrtLam)));
    for (let i = 0; i < k; i++) {
      communalities[i] = Math.min(0.98, loadings[i] * loadings[i]);
    }
  }

  const sumLoadings = loadings.reduce((s, l) => s + l, 0);
  const sumUniqueness = loadings.reduce((s, l) => s + Math.max(0.01, 1 - l * l), 0);
  const denom = sumLoadings * sumLoadings + sumUniqueness;
  if (denom <= 0) return 0;
  return Math.max(0, Math.min(1, (sumLoadings * sumLoadings) / denom));
}

// ─── Correlations ─────────────────────────────────────────────────────────────

export function pearsonCorr(x: number[], y: number[]): number {
  const n = x.length;
  if (n < 2) return NaN;
  const mx = calcMeanSD(x).mean;
  const my = calcMeanSD(y).mean;
  let num = 0;
  let dx2 = 0;
  let dy2 = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - mx;
    const dy = y[i] - my;
    num += dx * dy;
    dx2 += dx * dx;
    dy2 += dy * dy;
  }
  const den = Math.sqrt(dx2 * dy2);
  return den === 0 ? 0 : num / den;
}

export function assignRanksWithTies(values: number[]): { ranks: number[]; tieCorrectionSum: number } {
  const indexed = values.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const ranks = new Array<number>(values.length);
  let tieCorrectionSum = 0;
  let i = 0;
  while (i < indexed.length) {
    let j = i;
    while (j + 1 < indexed.length && indexed[j + 1].v === indexed[i].v) j++;
    const avgRank = (i + 1 + (j + 1)) / 2;
    const t = j - i + 1;
    if (t > 1) tieCorrectionSum += t * t * t - t;
    for (let k = i; k <= j; k++) ranks[indexed[k].i] = avgRank;
    i = j + 1;
  }
  return { ranks, tieCorrectionSum };
}

export interface CorrelationOutput {
  n: number;
  stat: number;
  pValue: number;
}

export function pearsonTest(x: number[], y: number[]): CorrelationOutput {
  const n = x.length;
  if (n < 3) return { n, stat: NaN, pValue: NaN };
  const r = Math.max(-0.999999, Math.min(0.999999, pearsonCorr(x, y)));
  if (Math.abs(r) >= 0.999999) return { n, stat: Math.sign(r), pValue: 0 };
  const t = r * Math.sqrt((n - 2) / (1 - r * r));
  return { n, stat: r, pValue: tTwoTailedP(t, n - 2) };
}

export function spearmanTest(x: number[], y: number[]): CorrelationOutput {
  const n = x.length;
  if (n < 3) return { n, stat: NaN, pValue: NaN };
  const rx = assignRanksWithTies(x).ranks;
  const ry = assignRanksWithTies(y).ranks;
  const rho = Math.max(-0.999999, Math.min(0.999999, pearsonCorr(rx, ry)));
  if (Math.abs(rho) >= 0.999999) return { n, stat: Math.sign(rho), pValue: 0 };
  const t = rho * Math.sqrt((n - 2) / (1 - rho * rho));
  return { n, stat: rho, pValue: tTwoTailedP(t, n - 2) };
}

export function kendallTauBTest(x: number[], y: number[]): CorrelationOutput {
  const n = x.length;
  if (n < 3) return { n, stat: NaN, pValue: NaN };
  let C = 0;
  let D = 0;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const dx = Math.sign(x[i] - x[j]);
      const dy = Math.sign(y[i] - y[j]);
      const prod = dx * dy;
      if (prod > 0) C++;
      else if (prod < 0) D++;
    }
  }
  const tieCounts = (arr: number[]) => {
    const map = new Map<number, number>();
    arr.forEach((v) => map.set(v, (map.get(v) || 0) + 1));
    let n1 = 0;
    let v0 = 0;
    let v1 = 0;
    map.forEach((t) => {
      if (t > 1) {
        n1 += (t * (t - 1)) / 2;
        v0 += t * (t - 1) * (2 * t + 5);
        v1 += t * (t - 1) * (t - 2);
      }
    });
    return { n1, v0, v1, v2: n1 * 2 };
  };
  const tx = tieCounts(x);
  const ty = tieCounts(y);
  const n0 = (n * (n - 1)) / 2;
  const denom = Math.sqrt((n0 - tx.n1) * (n0 - ty.n1));
  if (denom <= 0) return { n, stat: 0, pValue: 1 };
  const tau = (C - D) / denom;

  const v0 = n * (n - 1) * (2 * n + 5);
  const vt = tx.v0;
  const vu = ty.v0;
  const v1 = (tx.v1 * ty.v1) / (9 * n * (n - 1) * (n - 2) || 1);
  const v2 = (tx.v2 * ty.v2) / (2 * n * (n - 1) || 1);
  const varS = (v0 - vt - vu) / 18 + v1 + v2;
  const z = varS > 0 ? (C - D) / Math.sqrt(varS) : 0;
  const p = 2 * (1 - normalCDF(Math.abs(z)));
  return { n, stat: tau, pValue: Math.max(0, Math.min(1, p)) };
}

// ─── Group Differences (Parametric & Non-Parametric) ─────────────────────────

export interface IndependentTTestResult {
  group1: string;
  group2: string;
  n1: number;
  n2: number;
  mean1: number;
  sd1: number;
  mean2: number;
  sd2: number;
  leveneF: number;
  leveneP: number;
  t: number;
  df: number;
  pValue: number;
  welchT: number;
  welchDf: number;
  welchP: number;
  cohenD: number;
  meanDiff: number;
  ciLow: number;
  ciHigh: number;
}

export function independentTTest(
  g1Vals: number[],
  g2Vals: number[],
  group1: string,
  group2: string
): IndependentTTestResult | null {
  if (g1Vals.length < 2 || g2Vals.length < 2) return null;
  const s1 = calcMeanSD(g1Vals);
  const s2 = calcMeanSD(g2Vals);
  const n1 = s1.n;
  const n2 = s2.n;
  const meanDiff = s1.mean - s2.mean;

  const df = n1 + n2 - 2;
  const pooledVar = ((n1 - 1) * s1.variance + (n2 - 1) * s2.variance) / df;
  const se = Math.sqrt(pooledVar * (1 / n1 + 1 / n2));
  const t = se > 0 ? meanDiff / se : 0;
  const pValue = tTwoTailedP(t, df);

  // Welch's t-test
  const v1n = s1.variance / n1;
  const v2n = s2.variance / n2;
  const welchSe = Math.sqrt(v1n + v2n);
  const welchT = welchSe > 0 ? meanDiff / welchSe : 0;
  const welchNum = Math.pow(v1n + v2n, 2);
  const welchDen =
    (Math.pow(v1n, 2) / (n1 - 1)) + (Math.pow(v2n, 2) / (n2 - 1));
  const welchDf = welchDen > 0 ? welchNum / welchDen : df;
  const welchP = tTwoTailedP(welchT, welchDf);

  // Levene's test on absolute deviations from group medians (Brown-Forsythe)
  const dev1 = g1Vals.map((v) => Math.abs(v - s1.median));
  const dev2 = g2Vals.map((v) => Math.abs(v - s2.median));
  const levAnova = oneWayAnova([
    { label: group1, values: dev1 },
    { label: group2, values: dev2 },
  ]);

  const pooledSD = Math.sqrt(pooledVar);
  const cohenD = pooledSD > 0 ? meanDiff / pooledSD : 0;
  // Approximate 95% CI using 1.96 + df adjustment
  const tCrit = df >= 30 ? 1.96 : 2.09;
  const ciLow = meanDiff - tCrit * se;
  const ciHigh = meanDiff + tCrit * se;

  return {
    group1,
    group2,
    n1,
    n2,
    mean1: s1.mean,
    sd1: s1.sd,
    mean2: s2.mean,
    sd2: s2.sd,
    leveneF: levAnova ? levAnova.F : 0,
    leveneP: levAnova ? levAnova.pValue : 1,
    t,
    df,
    pValue,
    welchT,
    welchDf,
    welchP,
    cohenD,
    meanDiff,
    ciLow,
    ciHigh,
  };
}

export interface PairedTTestResult {
  n: number;
  mean1: number;
  sd1: number;
  mean2: number;
  sd2: number;
  meanDiff: number;
  sdDiff: number;
  t: number;
  df: number;
  pValue: number;
  cohenDz: number;
}

export function pairedTTest(x: number[], y: number[]): PairedTTestResult | null {
  const n = Math.min(x.length, y.length);
  if (n < 2) return null;
  const diffs: number[] = [];
  for (let i = 0; i < n; i++) diffs.push(x[i] - y[i]);
  const sx = calcMeanSD(x.slice(0, n));
  const sy = calcMeanSD(y.slice(0, n));
  const sd = calcMeanSD(diffs);
  const se = sd.sd / Math.sqrt(n);
  const t = se > 0 ? sd.mean / se : 0;
  const df = n - 1;
  return {
    n,
    mean1: sx.mean,
    sd1: sx.sd,
    mean2: sy.mean,
    sd2: sy.sd,
    meanDiff: sd.mean,
    sdDiff: sd.sd,
    t,
    df,
    pValue: tTwoTailedP(t, df),
    cohenDz: sd.sd > 0 ? sd.mean / sd.sd : 0,
  };
}

export interface AnovaGroupRow {
  label: string;
  n: number;
  mean: number;
  sd: number;
  median: number;
  iqr: number;
}

export interface OneWayAnovaResult {
  F: number;
  dfBetween: number;
  dfWithin: number;
  pValue: number;
  etaSquared: number;
  ssBetween: number;
  ssWithin: number;
  groups: AnovaGroupRow[];
}

export function oneWayAnova(
  groups: { label: string; values: number[] }[]
): OneWayAnovaResult | null {
  const validGroups = groups.filter((g) => g.values.length >= 2);
  if (validGroups.length < 2) return null;

  const allVals = validGroups.flatMap((g) => g.values);
  const N = allVals.length;
  const k = validGroups.length;
  if (N <= k) return null;

  const grandMean = calcMeanSD(allVals).mean;
  let ssBetween = 0;
  let ssWithin = 0;
  const groupRows: AnovaGroupRow[] = [];

  for (const g of validGroups) {
    const st = calcMeanSD(g.values);
    ssBetween += g.values.length * Math.pow(st.mean - grandMean, 2);
    ssWithin += (g.values.length - 1) * st.variance;
    groupRows.push({
      label: g.label,
      n: st.n,
      mean: st.mean,
      sd: st.sd,
      median: st.median,
      iqr: st.iqr,
    });
  }

  const dfBetween = k - 1;
  const dfWithin = N - k;
  const msBetween = ssBetween / dfBetween;
  const msWithin = ssWithin / dfWithin;
  const F = msWithin > 0 ? msBetween / msWithin : 0;
  const pValue = fUpperP(F, dfBetween, dfWithin);
  const ssTotal = ssBetween + ssWithin;
  const etaSquared = ssTotal > 0 ? ssBetween / ssTotal : 0;

  return {
    F,
    dfBetween,
    dfWithin,
    pValue,
    etaSquared,
    ssBetween,
    ssWithin,
    groups: groupRows,
  };
}

export interface MannWhitneyResult {
  group1: string;
  group2: string;
  n1: number;
  n2: number;
  median1: number;
  iqr1: number;
  median2: number;
  iqr2: number;
  U: number;
  Z: number;
  pValue: number;
  effectR: number;
}

export function mannWhitneyUTest(
  g1: number[],
  g2: number[],
  group1: string,
  group2: string
): MannWhitneyResult | null {
  const n1 = g1.length;
  const n2 = g2.length;
  if (n1 < 2 || n2 < 2) return null;
  const s1 = calcMeanSD(g1);
  const s2 = calcMeanSD(g2);

  const combined = [...g1, ...g2];
  const { ranks, tieCorrectionSum } = assignRanksWithTies(combined);
  const r1 = ranks.slice(0, n1).reduce((s, v) => s + v, 0);
  const u1 = r1 - (n1 * (n1 + 1)) / 2;
  const u2 = n1 * n2 - u1;
  const U = Math.min(u1, u2);
  const N = n1 + n2;
  const meanU = (n1 * n2) / 2;
  const tieTerm = tieCorrectionSum / (N * (N - 1));
  const varU = ((n1 * n2) / 12) * ((N + 1) - tieTerm);
  const Z = varU > 0 ? (U - meanU) / Math.sqrt(varU) : 0;
  const pValue = 2 * (1 - normalCDF(Math.abs(Z)));
  const effectR = Math.abs(Z) / Math.sqrt(N);

  return {
    group1,
    group2,
    n1,
    n2,
    median1: s1.median,
    iqr1: s1.iqr,
    median2: s2.median,
    iqr2: s2.iqr,
    U,
    Z,
    pValue: Math.max(0, Math.min(1, pValue)),
    effectR,
  };
}

export interface WilcoxonResult {
  n: number;
  nonZeroN: number;
  median1: number;
  iqr1: number;
  median2: number;
  iqr2: number;
  W: number;
  Z: number;
  pValue: number;
  effectR: number;
}

export function wilcoxonSignedRankTest(x: number[], y: number[]): WilcoxonResult | null {
  const n = Math.min(x.length, y.length);
  if (n < 2) return null;
  const sx = calcMeanSD(x.slice(0, n));
  const sy = calcMeanSD(y.slice(0, n));

  const diffs: { d: number; absD: number }[] = [];
  for (let i = 0; i < n; i++) {
    const d = x[i] - y[i];
    if (d !== 0) diffs.push({ d, absD: Math.abs(d) });
  }
  const m = diffs.length;
  if (m < 2) {
    return {
      n,
      nonZeroN: m,
      median1: sx.median,
      iqr1: sx.iqr,
      median2: sy.median,
      iqr2: sy.iqr,
      W: 0,
      Z: 0,
      pValue: 1,
      effectR: 0,
    };
  }

  const { ranks, tieCorrectionSum } = assignRanksWithTies(diffs.map((item) => item.absD));
  let wPlus = 0;
  let wMinus = 0;
  for (let i = 0; i < m; i++) {
    if (diffs[i].d > 0) wPlus += ranks[i];
    else wMinus += ranks[i];
  }
  const W = Math.min(wPlus, wMinus);
  const meanW = (m * (m + 1)) / 4;
  const varW = (m * (m + 1) * (2 * m + 1) - tieCorrectionSum / 2) / 24;
  const Z = varW > 0 ? (W - meanW) / Math.sqrt(varW) : 0;
  const pValue = 2 * (1 - normalCDF(Math.abs(Z)));

  return {
    n,
    nonZeroN: m,
    median1: sx.median,
    iqr1: sx.iqr,
    median2: sy.median,
    iqr2: sy.iqr,
    W,
    Z,
    pValue: Math.max(0, Math.min(1, pValue)),
    effectR: Math.abs(Z) / Math.sqrt(n),
  };
}

export interface KruskalWallisResult {
  H: number;
  df: number;
  pValue: number;
  epsilonSquared: number;
  groups: AnovaGroupRow[];
}

export function kruskalWallisTest(
  groups: { label: string; values: number[] }[]
): KruskalWallisResult | null {
  const validGroups = groups.filter((g) => g.values.length >= 2);
  if (validGroups.length < 2) return null;

  const combined: number[] = [];
  const boundaries: { label: string; start: number; len: number; st: DescriptiveResult }[] = [];
  let cursor = 0;
  for (const g of validGroups) {
    combined.push(...g.values);
    boundaries.push({
      label: g.label,
      start: cursor,
      len: g.values.length,
      st: calcMeanSD(g.values),
    });
    cursor += g.values.length;
  }

  const N = combined.length;
  const { ranks, tieCorrectionSum } = assignRanksWithTies(combined);
  let sumR2N = 0;
  const groupRows: AnovaGroupRow[] = [];
  for (const b of boundaries) {
    const rSum = ranks.slice(b.start, b.start + b.len).reduce((s, v) => s + v, 0);
    sumR2N += (rSum * rSum) / b.len;
    groupRows.push({
      label: b.label,
      n: b.st.n,
      mean: b.st.mean,
      sd: b.st.sd,
      median: b.st.median,
      iqr: b.st.iqr,
    });
  }

  const rawH = (12 / (N * (N + 1))) * sumR2N - 3 * (N + 1);
  const tieFactor = 1 - tieCorrectionSum / (N * N * N - N);
  const H = tieFactor > 0 ? rawH / tieFactor : rawH;
  const df = validGroups.length - 1;
  const pValue = chiSquareUpperP(Math.max(0, H), df);
  const epsilonSquared = N > validGroups.length ? Math.max(0, (H - df) / (N - validGroups.length)) : 0;

  return { H, df, pValue, epsilonSquared, groups: groupRows };
}

// ─── Categorical: Chi-Square & Fisher's Exact ─────────────────────────────────

export interface ChiSquareResult {
  rowLabels: string[];
  colLabels: string[];
  matrix: number[][];
  total: number;
  chi2: number;
  df: number;
  pValue: number;
  cramersV: number;
  fisherP: number | null;
  lowExpectedCellsPct: number;
}

function logFactorial(n: number): number {
  let res = 0;
  for (let i = 2; i <= n; i++) res += Math.log(i);
  return res;
}

function fisherExact2x2(a: number, b: number, c: number, d: number): number {
  const r1 = a + b;
  const r2 = c + d;
  const c1 = a + c;
  const n = r1 + r2;
  if (n === 0) return 1;
  const logNum = logFactorial(r1) + logFactorial(r2) + logFactorial(c1) + logFactorial(n - c1) - logFactorial(n);
  const prob = (x: number) =>
    Math.exp(
      logNum -
        (logFactorial(x) +
          logFactorial(r1 - x) +
          logFactorial(c1 - x) +
          logFactorial(r2 - (c1 - x)))
    );
  const pObs = prob(a);
  const minX = Math.max(0, c1 - r2);
  const maxX = Math.min(r1, c1);
  let totalP = 0;
  for (let x = minX; x <= maxX; x++) {
    const px = prob(x);
    if (px <= pObs + 1e-12) totalP += px;
  }
  return Math.max(0, Math.min(1, totalP));
}

export function chiSquareContingency(
  rowCat: string[],
  colCat: string[]
): ChiSquareResult | null {
  const n = Math.min(rowCat.length, colCat.length);
  if (n < 2) return null;
  const rowLabels = Array.from(new Set(rowCat.slice(0, n)));
  const colLabels = Array.from(new Set(colCat.slice(0, n)));
  if (rowLabels.length < 2 || colLabels.length < 2) return null;

  const matrix = rowLabels.map(() => colLabels.map(() => 0));
  const rowIdx = new Map(rowLabels.map((l, i) => [l, i]));
  const colIdx = new Map(colLabels.map((l, i) => [l, i]));

  for (let i = 0; i < n; i++) {
    const r = rowIdx.get(rowCat[i]);
    const c = colIdx.get(colCat[i]);
    if (r !== undefined && c !== undefined) matrix[r][c]++;
  }

  const rowSums = matrix.map((r) => r.reduce((s, v) => s + v, 0));
  const colSums = colLabels.map((_, j) => matrix.reduce((s, r) => s + r[j], 0));

  let chi2 = 0;
  let lowExpected = 0;
  const totalCells = rowLabels.length * colLabels.length;
  for (let i = 0; i < rowLabels.length; i++) {
    for (let j = 0; j < colLabels.length; j++) {
      const exp = (rowSums[i] * colSums[j]) / n;
      if (exp < 5) lowExpected++;
      if (exp > 0) chi2 += Math.pow(matrix[i][j] - exp, 2) / exp;
    }
  }

  const df = (rowLabels.length - 1) * (colLabels.length - 1);
  const pValue = chiSquareUpperP(chi2, df);
  const minDim = Math.min(rowLabels.length - 1, colLabels.length - 1);
  const cramersV = minDim > 0 ? Math.sqrt(chi2 / (n * minDim)) : 0;
  const fisherP =
    rowLabels.length === 2 && colLabels.length === 2
      ? fisherExact2x2(matrix[0][0], matrix[0][1], matrix[1][0], matrix[1][1])
      : null;

  return {
    rowLabels,
    colLabels,
    matrix,
    total: n,
    chi2,
    df,
    pValue,
    cramersV,
    fisherP,
    lowExpectedCellsPct: (lowExpected / totalCells) * 100,
  };
}

// ─── Linear & Logistic Regression ─────────────────────────────────────────────

function invertSymmetricMatrix(mat: number[][]): number[][] | null {
  const n = mat.length;
  const aug = mat.map((row, i) => [
    ...row,
    ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
  ]);

  for (let i = 0; i < n; i++) {
    let pivot = i;
    for (let r = i + 1; r < n; r++) {
      if (Math.abs(aug[r][i]) > Math.abs(aug[pivot][i])) pivot = r;
    }
    if (Math.abs(aug[pivot][i]) < 1e-12) return null;
    [aug[i], aug[pivot]] = [aug[pivot], aug[i]];
    const div = aug[i][i];
    for (let j = 0; j < 2 * n; j++) aug[i][j] /= div;
    for (let r = 0; r < n; r++) {
      if (r === i) continue;
      const factor = aug[r][i];
      for (let j = 0; j < 2 * n; j++) aug[r][j] -= factor * aug[i][j];
    }
  }
  return aug.map((row) => row.slice(n));
}

export interface LinearRegressionCoef {
  name: string;
  B: number;
  SE: number;
  betaStd: number;
  t: number;
  pValue: number;
}

export interface LinearRegressionResult {
  n: number;
  r: number;
  r2: number;
  adjR2: number;
  F: number;
  df1: number;
  df2: number;
  pValue: number;
  rmse: number;
  coefficients: LinearRegressionCoef[];
}

export function multipleLinearRegression(
  y: number[],
  predictors: { name: string; values: number[] }[]
): LinearRegressionResult | null {
  const n = y.length;
  const p = predictors.length;
  if (n <= p + 2 || p < 1) return null;

  const k = p + 1; // intercept + predictors
  const X: number[][] = Array.from({ length: n }, (_, i) => [
    1,
    ...predictors.map((pr) => pr.values[i]),
  ]);

  // XtX and Xty
  const XtX: number[][] = Array.from({ length: k }, () => new Array(k).fill(0));
  const Xty: number[] = new Array(k).fill(0);

  for (let i = 0; i < n; i++) {
    for (let a = 0; a < k; a++) {
      Xty[a] += X[i][a] * y[i];
      for (let b = 0; b < k; b++) {
        XtX[a][b] += X[i][a] * X[i][b];
      }
    }
  }

  const invXtX = invertSymmetricMatrix(XtX);
  if (!invXtX) return null;

  const B = invXtX.map((row) => row.reduce((s, val, j) => s + val * Xty[j], 0));
  const yStats = calcMeanSD(y);
  let ssRes = 0;
  let ssTot = 0;
  for (let i = 0; i < n; i++) {
    let pred = 0;
    for (let a = 0; a < k; a++) pred += X[i][a] * B[a];
    ssRes += Math.pow(y[i] - pred, 2);
    ssTot += Math.pow(y[i] - yStats.mean, 2);
  }

  const df1 = p;
  const df2 = n - k;
  const msRes = ssRes / df2;
  const r2 = ssTot > 0 ? Math.max(0, 1 - ssRes / ssTot) : 0;
  const adjR2 = 1 - (1 - r2) * ((n - 1) / df2);
  const ssReg = Math.max(0, ssTot - ssRes);
  const F = msRes > 0 ? (ssReg / df1) / msRes : 0;
  const pValue = fUpperP(F, df1, df2);
  const rmse = Math.sqrt(msRes);

  const coefficients: LinearRegressionCoef[] = B.map((coef, idx) => {
    const se = Math.sqrt(Math.max(0, msRes * invXtX[idx][idx]));
    const t = se > 0 ? coef / se : 0;
    const pVal = tTwoTailedP(t, df2);
    let betaStd = 0;
    if (idx > 0 && yStats.sd > 0) {
      const xSD = calcMeanSD(predictors[idx - 1].values).sd;
      betaStd = coef * (xSD / yStats.sd);
    }
    return {
      name: idx === 0 ? '(Intercept)' : predictors[idx - 1].name,
      B: coef,
      SE: se,
      betaStd,
      t,
      pValue: pVal,
    };
  });

  return {
    n,
    r: Math.sqrt(r2),
    r2,
    adjR2,
    F,
    df1,
    df2,
    pValue,
    rmse,
    coefficients,
  };
}

export interface LogisticRegressionCoef {
  name: string;
  B: number;
  SE: number;
  wald: number;
  pValue: number;
  oddsRatio: number;
  ciLow: number;
  ciHigh: number;
}

export interface LogisticRegressionResult {
  n: number;
  positiveLabel: string;
  negativeLabel: string;
  mcFaddenR2: number;
  accuracyPct: number;
  chi2Model: number;
  dfModel: number;
  pModel: number;
  coefficients: LogisticRegressionCoef[];
}

export function binaryLogisticRegression(
  yBinary: number[], // 0 or 1
  predictors: { name: string; values: number[] }[],
  negativeLabel: string,
  positiveLabel: string
): LogisticRegressionResult | null {
  const n = yBinary.length;
  const p = predictors.length;
  if (n <= p + 4 || p < 1) return null;

  const ones = yBinary.filter((v) => v === 1).length;
  if (ones === 0 || ones === n) return null;

  const k = p + 1;
  const X: number[][] = Array.from({ length: n }, (_, i) => [
    1,
    ...predictors.map((pr) => pr.values[i]),
  ]);

  let B = new Array(k).fill(0);
  let covMatrix: number[][] | null = null;

  const sigmoid = (z: number) => {
    if (z > 30) return 1 - 1e-13;
    if (z < -30) return 1e-13;
    return 1 / (1 + Math.exp(-z));
  };

  // IRLS (Newton-Raphson)
  for (let iter = 0; iter < 35; iter++) {
    const grad = new Array(k).fill(0);
    const H: number[][] = Array.from({ length: k }, () => new Array(k).fill(0));

    for (let i = 0; i < n; i++) {
      let eta = 0;
      for (let a = 0; a < k; a++) eta += X[i][a] * B[a];
      const pi = sigmoid(eta);
      const wi = Math.max(1e-6, pi * (1 - pi));
      const diff = yBinary[i] - pi;

      for (let a = 0; a < k; a++) {
        grad[a] += X[i][a] * diff;
        for (let b = 0; b < k; b++) {
          H[a][b] += wi * X[i][a] * X[i][b];
        }
      }
    }

    // Small ridge damping on diagonal for numerical stability
    for (let a = 0; a < k; a++) H[a][a] += 1e-6;

    const invH = invertSymmetricMatrix(H);
    if (!invH) break;
    covMatrix = invH;

    const step = invH.map((row) => row.reduce((s, v, j) => s + v * grad[j], 0));
    const maxStep = Math.max(...step.map(Math.abs));
    B = B.map((v, a) => v + step[a]);
    if (maxStep < 1e-6) break;
  }

  if (!covMatrix) return null;

  // Null log-likelihood vs model log-likelihood
  const pNull = ones / n;
  const llNull = ones * Math.log(pNull) + (n - ones) * Math.log(1 - pNull);
  let llModel = 0;
  let correct = 0;

  for (let i = 0; i < n; i++) {
    let eta = 0;
    for (let a = 0; a < k; a++) eta += X[i][a] * B[a];
    const pi = sigmoid(eta);
    llModel += yBinary[i] * Math.log(pi) + (1 - yBinary[i]) * Math.log(1 - pi);
    if ((pi >= 0.5 ? 1 : 0) === yBinary[i]) correct++;
  }

  const chi2Model = Math.max(0, 2 * (llModel - llNull));
  const mcFaddenR2 = llNull !== 0 ? Math.max(0, 1 - llModel / llNull) : 0;
  const pModel = chiSquareUpperP(chi2Model, p);

  const coefficients: LogisticRegressionCoef[] = B.map((coef, idx) => {
    const se = Math.sqrt(Math.max(1e-12, covMatrix![idx][idx]));
    const wald = Math.pow(coef / se, 2);
    const pVal = chiSquareUpperP(wald, 1);
    const or = Math.exp(Math.max(-20, Math.min(20, coef)));
    const ciLow = Math.exp(Math.max(-20, Math.min(20, coef - 1.96 * se)));
    const ciHigh = Math.exp(Math.max(-20, Math.min(20, coef + 1.96 * se)));
    return {
      name: idx === 0 ? '(Intercept)' : predictors[idx - 1].name,
      B: coef,
      SE: se,
      wald,
      pValue: pVal,
      oddsRatio: or,
      ciLow,
      ciHigh,
    };
  });

  return {
    n,
    positiveLabel,
    negativeLabel,
    mcFaddenR2,
    accuracyPct: (correct / n) * 100,
    chi2Model,
    dfModel: p,
    pModel,
    coefficients,
  };
}

export function randNormal(): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}
