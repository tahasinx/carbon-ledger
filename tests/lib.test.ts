import { describe, expect, it } from "vitest";
import { perUnit, validOn } from "@/lib/carbon";
import { byMonth, share, stretches, used } from "@/lib/consume";
import { fit, expected, running, coolingDays, trusted } from "@/lib/normal";
import { plain, seal } from "@/lib/seal";
import { FACTORS } from "@/db/factors";

describe("dials", () => {
  it("run forwards, or past their last nine", () => {
    expect(used({ day: "a", value: 10 }, { day: "b", value: 25 }, 5, 40)).toBe(600);
    expect(used({ day: "a", value: 99_990 }, { day: "b", value: 15 }, 5, 1)).toBe(25);
    expect(used({ day: "a", value: 50_000 }, { day: "b", value: 49_000 }, 5, 1)).toBeNull(); // nobody uses half a dial backwards
  });
  it("count nothing between the old and the new device", () => {
    const list = stretches([{ day: "2026-01-01", value: 100 }, { day: "2026-02-01", value: 200 }, { day: "2026-02-01", value: 5, swap: true }, { day: "2026-03-01", value: 33 }], 6, 1);
    expect(list.map((s) => s.amount)).toEqual([100, 28]);
  });
  it("are spread over months without losing anything", () => {
    const list = [{ from: "2025-12-17", to: "2026-02-15", amount: 600 }], u = byMonth(list, "2025-12", "2026-02");
    expect(u.map((x) => [x.days, Math.round(x.amount * 100) / 100])).toEqual([[15, 150], [31, 310], [14, 140]]);
    expect(share(list[0]!, "2026-01-01", "2026-02-01")).toBeCloseTo(310, 9);
  });
});
describe("normal use", () => {
  it("finds the numbers that made the data", () => {
    const x = Array.from({ length: 24 }, (_, i) => [80_000 + 4_000 * Math.sin(i), 120 + 90 * Math.cos(i / 2)]), y = x.map(([a, b]) => 58_000 + 1.32 * a! + 85 * b!);
    const f = fit(x, y)!;
    [58_000, 1.32, 85].forEach((v, i) => expect(f.coefficients[i]!).toBeCloseTo(v, 4));
    expect(f.r2).toBeCloseTo(1, 9);
    expect(expected(f, [90_000, 100])).toBeCloseTo(58_000 + 118_800 + 8_500, 3);
    expect(trusted(f)).toBe(true);
  });
  it("agrees with a worked example", () => { // y = 2.2 + 0.6 x, r² = 0.6
    const f = fit([[1], [2], [3], [4], [5]], [2, 4, 5, 4, 5])!;
    expect(f.coefficients[0]).toBeCloseTo(2.2, 9); expect(f.coefficients[1]).toBeCloseTo(0.6, 9); expect(f.r2).toBeCloseTo(0.6, 9); expect(f.sigma).toBeCloseTo(Math.sqrt(0.8), 9);
  });
  it("refuses when the data cannot tell", () => {
    expect(fit([[1], [1], [1], [1], [1]], [1, 2, 3, 4, 5])).toBeNull();
    expect(fit([[1], [2]], [1, 2])).toBeNull();
    expect(fit([1, 2, 3, 4, 5, 6].map((v) => [v, 2 * v]), [1, 2, 3, 4, 5, 6])).toBeNull();
  });
  it("adds up heat and gaps", () => { expect(coolingDays([20, 24, 26.5, 30])).toBe(8.5); expect(running([1, -2, 4])).toEqual([1, -1, 3]); });
});
describe("factors", () => {
  const f = (key: string, day = "2026-06-01") => validOn(FACTORS.map((x) => ({ co2: 0, ch4: 0, n2o: 0, other: 0, ...x })), key, day)!;
  it("give the known weight of a litre of diesel and a cubic metre of gas", () => {
    expect(perUnit(f("diesel"), "AR6")).toBeCloseTo(2.6857, 3); // 36.12 MJ: 2.6765 kg CO2, and a little methane and nitrous oxide
    expect(perUnit(f("natural-gas"), "AR6")).toBeCloseTo(1.9750, 3);
    expect(perUnit(f("diesel"), "AR5")).toBeLessThan(perUnit(f("diesel"), "AR6"));
    expect(perUnit(f("grid-bd"), "AR6")).toBe(0.62);
  });
  it("hold from their day on", () => { expect(f("truck", "2025-12-31").other).toBe(0.10163); expect(f("truck", "2026-01-01").other).toBe(0.10356); expect(f("truck", "2024-03-01").other).toBe(0.10163); });
  it("all name a source", () => { for (const x of FACTORS) expect(x.source.length, x.key).toBeGreaterThan(10); });
});
describe("seals", () => {
  it("do not depend on the order of fields, and break with any change", () => {
    expect(plain({ b: 1, a: [{ d: "x", c: null }] })).toBe('{"a":[{"c":null,"d":"x"}],"b":1}');
    const s = seal({ a: 1, b: 2 }, null);
    expect(seal({ b: 2, a: 1 }, null)).toBe(s); expect(seal({ a: 1, b: 2.001 }, null)).not.toBe(s); expect(seal({ a: 1, b: 2 }, "x")).not.toBe(s);
  });
});
