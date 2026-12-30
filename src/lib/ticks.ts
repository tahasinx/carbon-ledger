/** Round steps for an axis, from zero to just above the largest value. */
export const ticks = (max: number, least = 1e-9) => { if (max <= least) return [0, 1]; const p = 10 ** Math.floor(Math.log10(max)), step = [0.2, 0.5, 1, 2, 5].map((s) => s * p).find((s) => max / s <= 5)!; return Array.from({ length: Math.ceil(max / step - 1e-9) + 1 }, (_, i) => Math.round(i * step * 1e6) / 1e6); };
