/** Ordinary least squares: what use is normal, given what was made and how hot it was. */
export type Fit = { coefficients: number[]; r2: number; cv: number; sigma: number; n: number };

export function fit(x: number[][], y: number[]): Fit | null {
  const n = y.length, k = (x[0]?.length ?? 0) + 1;
  if (n < k + 2) return null;
  // Scale each column, so that tonnes and degrees weigh alike while solving.
  const scale = Array.from({ length: k - 1 }, (_, j) => Math.max(...x.map((r) => Math.abs(r[j]!))) || 1);
  const rows = x.map((r) => [1, ...r.map((v, j) => v / scale[j]!)]);
  const a = Array.from({ length: k }, (_, i) => [...Array.from({ length: k }, (_, j) => rows.reduce((s, r) => s + r[i]! * r[j]!, 0)), rows.reduce((s, r, m) => s + r[i]! * y[m]!, 0)]);
  for (let c = 0; c < k; c++) {
    let p = c;
    for (let r = c + 1; r < k; r++) if (Math.abs(a[r]![c]!) > Math.abs(a[p]![c]!)) p = r;
    if (Math.abs(a[p]![c]!) < 1e-9 * n) return null; // two drivers say the same, or one never changes
    [a[c], a[p]] = [a[p]!, a[c]!];
    for (let r = 0; r < k; r++) if (r !== c) { const f = a[r]![c]! / a[c]![c]!; for (let j = c; j <= k; j++) a[r]![j]! -= f * a[c]![j]!; }
  }
  const b = a.map((r, i) => r[k]! / r[i]!);
  const mean = y.reduce((s, v) => s + v, 0) / n;
  const wrong = rows.reduce((s, r, m) => s + (y[m]! - r.reduce((q, v, j) => q + v * b[j]!, 0)) ** 2, 0), all = y.reduce((s, v) => s + (v - mean) ** 2, 0);
  const sigma = Math.sqrt(wrong / (n - k));
  return { coefficients: [b[0]!, ...b.slice(1).map((v, j) => v / scale[j]!)], r2: all ? 1 - wrong / all : 0, cv: mean ? sigma / mean : 0, sigma, n };
}
export const expected = (f: Fit, x: number[]) => f.coefficients[0]! + x.reduce((s, v, j) => s + v * f.coefficients[j + 1]!, 0);
/** The running sum of what was used above or below normal. A slope that changes says when something happened. */
export const running = (gaps: number[]) => { let sum = 0; return gaps.map((g) => (sum += g)); };
/** Good enough to judge single months by: the limits that ASHRAE Guideline 14 gives for monthly models. */
export const trusted = (f: Fit) => f.cv <= 0.15 && f.r2 >= 0.75;
/** Heat above the point where cooling begins, added up over days. */
export const coolingDays = (means: number[], base = 24) => means.reduce((s, t) => s + Math.max(0, t - base), 0);
