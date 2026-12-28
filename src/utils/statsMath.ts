/**
 * Statistical computation utilities:
 * - Normal CDF and Inverse Normal CDF (Acklam rational approximation)
 * - Royston AS R94 Shapiro-Wilk Normality Test (3 <= n <= 5000)
 * - Descriptive statistics, Median, Quantiles, Cronbach's Alpha, Pearson r
 */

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

export interface DescriptiveResult {
  n: number;
  mean: number;
  sd: number;
  variance: number;
  min: number;
  max: number;
}

export function calcMeanSD(arr: number[]): DescriptiveResult {
  const n = arr.length;
  if (n === 0) {
    return { n: 0, mean: NaN, sd: NaN, variance: NaN, min: NaN, max: NaN };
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
  for (const x of arr) {
    const d = x - mean;
    sq += d * d;
  }
  const variance = n > 1 ? sq / (n - 1) : 0;
  return { n, mean, sd: Math.sqrt(variance), variance, min, max };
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
      fac = Math.sqrt((summ2 - 2 * a[1] * a[1] - 2 * a[2] * a[2]) / (1 - 2 * a1 * a1 - 2 * a2 * a2));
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

export function randNormal(): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}
