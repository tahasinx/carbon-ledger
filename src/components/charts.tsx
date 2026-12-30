"use client";
import { useState } from "react";
import { useI18n } from "./i18n";
import { ticks } from "@/lib/ticks";

const W = 760, H = 230, L = 58, B = 26, T = 8;
const month = (m: string) => `${m}-15`;
/** Twelve months, stacked by scope. The table beneath says the same in numbers. */
export function Stacked({ months }: { months: { month: string; scopes: [number, number, number]; before: number | null }[] }) {
  const { t, n, monthName } = useI18n(), [on, setOn] = useState<number | null>(null);
  const top = Math.max(...months.map((m) => Math.max(m.scopes.reduce((a, b) => a + b, 0), m.before ?? 0))), axis = ticks(top), max = axis.at(-1)!, w = (W - L) / 12, y = (v: number) => T + (1 - v / max) * (H - T - B);
  const now = on === null ? null : months[on]!;
  return <figure className="chart"><svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t("Tonnes of CO2e by month and scope")}>
    {axis.map((a) => <g key={a}><line className="rule" x1={L} x2={W} y1={y(a)} y2={y(a)} /><text x={L - 8} y={y(a) + 4} textAnchor="end">{n(a)}</text></g>)}
    {months.map((m, i) => { let at = 0; return <g key={m.month} tabIndex={0} onMouseEnter={() => setOn(i)} onMouseLeave={() => setOn(null)} onFocus={() => setOn(i)} onBlur={() => setOn(null)} aria-label={`${monthName(month(m.month))}: ${n(Math.round(m.scopes.reduce((a, b) => a + b, 0)))} t`}><rect className={on === i ? "hit on" : "hit"} x={L + i * w} y={T} width={w} height={H - T - B} />
      {m.scopes.map((v, s) => { const h = (v / max) * (H - T - B), yy = y(at + v); at += v; return v > 0 && <rect key={s} className={`s${s + 1}`} x={L + i * w + w * 0.22} y={yy + (at > v ? 0 : 0)} width={w * 0.56} height={Math.max(0, h - 1.5)} />; })}
      {m.before !== null && <line className="before" x1={L + i * w + w * 0.12} x2={L + i * w + w * 0.88} y1={y(m.before)} y2={y(m.before)} />}<text x={L + i * w + w / 2} y={H - 8} textAnchor="middle">{monthName(month(m.month))}</text></g>; })}</svg>
    <figcaption>{now ? <><b>{monthName(month(now.month))}</b>{now.scopes.map((v, i) => <span key={i}><i className={`key s${i + 1}`} />{n(Math.round(v * 10) / 10)} {t("t")}</span>)}{now.before !== null && <span><i className="key before" />{n(Math.round(now.before * 10) / 10)} {t("t")}</span>}</> : <><span><i className="key s1" />{t("Scope 1")}</span><span><i className="key s2" />{t("Scope 2")}</span><span><i className="key s3" />{t("Scope 3")}</span>{months.some((m) => m.before !== null) && <span><i className="key before" />{t("The year before")}</span>}</>}</figcaption></figure>;
}
type Point = { month: string; used: number; expected: number; gap: number; sum: number; learned: boolean; odd: boolean };
/** Used and normal, and beneath it the running sum of the difference. */
export function Normal({ points, unit, marks }: { points: Point[]; unit: string; marks: { month: string; name: string }[] }) {
  const { t, n, monthName, date } = useI18n(), [on, setOn] = useState<number | null>(null);
  const axis = ticks(Math.max(...points.flatMap((p) => [p.used, p.expected]))), max = axis.at(-1)!, step = (W - L - 10) / Math.max(1, points.length - 1), x = (i: number) => L + 5 + i * step, y = (v: number) => T + (1 - v / max) * (H - T - B);
  const lo = Math.min(0, ...points.map((p) => p.sum)), hi = Math.max(0, ...points.map((p) => p.sum)), span = hi - lo || 1, H2 = 120, y2 = (v: number) => 10 + ((hi - v) / span) * (H2 - 30);
  const line = (f: (p: Point) => number, yy: (v: number) => number) => points.map((p, i) => `${x(i)},${yy(f(p))}`).join(" "), every = Math.ceil(points.length / 9), p = on === null ? null : points[on]!, learned = points.filter((q) => q.learned).length, from = points.findIndex((q) => q.learned);
  const move = (e: React.PointerEvent<SVGSVGElement>) => { const b = e.currentTarget.getBoundingClientRect(); setOn(Math.max(0, Math.min(points.length - 1, Math.round((((e.clientX - b.left) / b.width) * W - L - 5) / step)))); };
  return <figure className="chart"><svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t("Used and normal use by month")} onPointerMove={move} onPointerLeave={() => setOn(null)}>{learned > 0 && <rect className="learned" x={x(from) - 4} y={T} width={(learned - 1) * step + 8} height={H - T - B} />}
    {axis.map((a) => <g key={a}><line className="rule" x1={L} x2={W} y1={y(a)} y2={y(a)} /><text x={L - 8} y={y(a) + 4} textAnchor="end">{n(a)}</text></g>)}
    {marks.map((m) => { const i = points.findIndex((q) => q.month >= m.month); return i > 0 && <g key={m.name + m.month}><line className="mark" x1={x(i) - step / 2} x2={x(i) - step / 2} y1={T} y2={H - B} /><title>{m.name}</title></g>; })}
    <polyline className="expected" points={line((q) => q.expected, y)} /><polyline className="used" points={line((q) => q.used, y)} />{points.map((q, i) => q.odd && q.gap > 0 && !q.learned && <circle key={q.month} className="odd" cx={x(i)} cy={y(q.used)} r={4.5} />)}
    {points.map((q, i) => i % every === 0 && <text key={q.month} x={x(i)} y={H - 8} textAnchor="middle">{q.month.endsWith("-01") ? n(Number(q.month.slice(0, 4))).replaceAll(",", "") : monthName(month(q.month))}</text>)}{on !== null && <line className="cursor" x1={x(on)} x2={x(on)} y1={T} y2={H - B} />}</svg>
    <svg viewBox={`0 0 ${W} ${H2}`} role="img" aria-label={t("Saved or lost since the beginning, added up")} onPointerMove={move} onPointerLeave={() => setOn(null)}><line className="zero" x1={L} x2={W} y1={y2(0)} y2={y2(0)} /><text x={L - 8} y={y2(0) + 4} textAnchor="end">0</text>{[lo, hi].filter((v) => Math.abs(v) > span * 0.25).map((v) => <text key={v} x={L - 8} y={y2(v) + 4} textAnchor="end">{n(Math.round(v / 1000) * 1000)}</text>)}<polyline className="sum" points={line((q) => q.sum, y2)} />{on !== null && <line className="cursor" x1={x(on)} x2={x(on)} y1={5} y2={H2 - 15} />}</svg>
    <figcaption>{p ? <><b>{date(month(p.month)).replace(/^\S+\s/, "")}</b><span><i className="key used" />{n(Math.round(p.used))} {unit}</span><span><i className="key expected" />{n(Math.round(p.expected))} {unit}</span><span>{p.gap > 0 ? "+" : "−"}{n(Math.abs(Math.round(p.gap)))}</span><span><i className="key sum" />{n(Math.round(p.sum))}</span></> : <><span><i className="key used" />{t("Used")}</span><span><i className="key expected" />{t("Normal for that output and heat")}</span><span><i className="key learned" />{t("Learned from these months")}</span><span><i className="key sum" />{t("Difference added up: falling means saving")}</span></>}</figcaption></figure>;
}
/** One square for each hour of the week. */
export function Rhythm({ cells, peak }: { cells: number[][]; peak: number }) {
  const { t, n, weekday } = useI18n(), [on, setOn] = useState<[number, number] | null>(null);
  // Saturday begins the working week in Bangladesh. 3 January 2026 was one.
  const days = [6, 0, 1, 2, 3, 4, 5], name = (d: number) => weekday(`2026-01-${String(4 + d).padStart(2, "0")}`);
  return <figure className="rhythm"><div className="grid" role="img" aria-label={t("Average load by weekday and hour")}><span />{Array.from({ length: 24 }, (_, h) => <span key={h} className="h">{h % 6 === 0 && n(h)}</span>)}{days.map((d) => <div className="row" key={d}><span>{name(d)}</span>{cells[d]!.map((v, h) => <i key={h} style={{ "--v": `${Math.round((v / peak) * 100)}%` } as React.CSSProperties} onMouseEnter={() => setOn([d, h])} onMouseLeave={() => setOn(null)} />)}</div>)}</div>
    <figcaption>{on ? <><b>{name(on[0])} {n(on[1])}:{n(0)}{n(0)}</b><span>{n(Math.round(cells[on[0]]![on[1]]! * 10) / 10)} kW</span></> : <><span>0 kW</span><i className="ramp" /><span>{n(Math.round(peak))} kW</span></>}</figcaption></figure>;
}
/** The way to a target: what was, and the straight line to where it has to be. */
export function Path({ base, goal, years, unit }: { base: { year: number; value: number }; goal: { year: number; value: number }; years: { year: number; value: number; whole: boolean }[]; unit: string }) {
  const { t, n } = useI18n(), axis = ticks(Math.max(base.value, goal.value, ...years.map((y) => y.value))), max = axis.at(-1)!, count = goal.year - base.year, w = (W - L) / (count + 1), y = (v: number) => T + (1 - v / max) * (H - T - B), x = (yr: number) => L + (yr - base.year) * w + w / 2;
  const plan = (yr: number) => base.value + ((goal.value - base.value) * (yr - base.year)) / count;
  return <figure className="chart"><svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t("Emissions and the way to the target")}>{axis.map((a) => <g key={a}><line className="rule" x1={L} x2={W} y1={y(a)} y2={y(a)} /><text x={L - 8} y={y(a) + 4} textAnchor="end">{n(a)}</text></g>)}
    {Array.from({ length: count + 1 }, (_, i) => base.year + i).map((yr) => { const real = years.find((q) => q.year === yr); return <g key={yr}><title>{`${yr}: ${real ? `${n(Math.round(real.value))} ${unit}, ` : ""}${n(Math.round(plan(yr)))} ${unit}`}</title>{real && <rect className={real.whole ? "real" : "real part"} x={x(yr) - w * 0.27} y={y(real.value)} width={w * 0.54} height={y(0) - y(real.value)} />}<text x={x(yr)} y={H - 8} textAnchor="middle">{n(yr).replaceAll(",", "")}</text></g>; })}
    <polyline className="plan" points={`${x(base.year)},${y(base.value)} ${x(goal.year)},${y(goal.value)}`} /><circle className="goal" cx={x(goal.year)} cy={y(goal.value)} r={6} /></svg><figcaption><span><i className="key real" />{t("Measured")}</span><span><i className="key plan" />{t("Straight way to the target")}</span></figcaption></figure>;
}
