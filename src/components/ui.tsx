import type { ReactNode } from "react";
import { k } from "@/lib/i18n";
import { getI18n } from "@/lib/i18n/server";
export function Head({ title, lead, children }: { title: ReactNode; lead?: ReactNode; children?: ReactNode }) { return <header className="head"><div><h1>{title}</h1>{lead && <p>{lead}</p>}</div>{children && <div className="actions">{children}</div>}</header>; }
export const KIND = { grid: k("Bought electricity"), solar: k("Own electricity"), fuel: k("Fuel"), heat: k("Bought heat"), leak: k("Leaked gas"), transport: k("Transport"), travel: k("Travel"), waste: k("Waste"), goods: k("Bought goods"), other: k("Other") };
export const SCOPE = { 1: k("Burnt or leaked here"), 2: k("Bought electricity and heat"), 3: k("Elsewhere, because of us") } as const;
export async function Years({ year, first, last, path, label }: { year: number; first: number; last: number; path: string; label: string }) { const { year: say } = await getI18n(); return <nav className="years" aria-label={label}>{Array.from({ length: last - first + 1 }, (_, i) => first + i).map((y) => <a key={y} href={`${path}?year=${y}`} aria-current={y === year ? "page" : undefined}>{say(y)}</a>)}</nav>; }
