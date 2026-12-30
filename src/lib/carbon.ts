/** Warming over 100 years compared with carbon dioxide, from the fifth and sixth report of the IPCC. */
export const WARMING = { AR5: { ch4: 28, n2o: 265 }, AR6: { ch4: 29.8, n2o: 273 } } as const;
export type Edition = keyof typeof WARMING;
/** Kilograms of each gas for one unit. `other` is for figures that are only known as CO2 equivalent. */
export type Gases = { co2: number; ch4: number; n2o: number; other: number };
export const perUnit = (g: Gases, edition: Edition) => g.co2 + g.ch4 * WARMING[edition].ch4 + g.n2o * WARMING[edition].n2o + g.other;
/** The factor that held on that day: the newest that had begun by then. */
export const validOn = <T extends { key: string; validFrom: string }>(all: T[], key: string, day: string): T | undefined => all.filter((f) => f.key === key && f.validFrom <= day).sort((a, b) => b.validFrom.localeCompare(a.validFrom))[0] ?? all.filter((f) => f.key === key).sort((a, b) => a.validFrom.localeCompare(b.validFrom))[0];
