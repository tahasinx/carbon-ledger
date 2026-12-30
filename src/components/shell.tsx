"use client";
import { BookOpenText, Factory, FileCheck2, Flame, Gauge, Goal, LogOut, ReceiptText, Settings2, Shirt, Wrench, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { logout } from "@/app/actions";
import { LanguageButton, useI18n } from "./i18n";
import { ThemeButton } from "./theme";
const ICON = { overview: Factory, meters: Gauge, bills: ReceiptText, entries: Flame, measures: Wrench, targets: Goal, products: Shirt, factors: BookOpenText, reports: FileCheck2, settings: Settings2 } satisfies Record<string, LucideIcon>;
export type Place = { to: keyof typeof ICON; label: string; n?: number };
export function Mark() { return <svg className="mark" viewBox="0 0 64 64" aria-hidden><rect width="64" height="64" rx="10" fill="#1b1524" /><rect x="7" y="18" width="15" height="28" rx="2" fill="#3a3149" /><rect x="24.5" y="18" width="15" height="28" rx="2" fill="#3a3149" /><rect x="42" y="18" width="15" height="28" rx="2" fill="#d5341c" /><path d="M14.500 25.500v13M29 28.500q3-5.500 6 0q0 3-6 10h6M46.500 26h6l-3.500 5q4 0 4 3.800q0 4-6.500 3.700" stroke="#fff" strokeWidth="2.600" fill="none" strokeLinejoin="round" strokeLinecap="round" /></svg>; }
export function Shell({ places, user, children }: { places: Place[]; user: string; children: ReactNode }) {
  const { t, n } = useI18n(), path = usePathname();
  useEffect(() => { const nav = document.querySelector<HTMLElement>(".tabs-main"), here = nav?.querySelector<HTMLElement>("[aria-current]"); if (nav && here) nav.scrollLeft = here.offsetLeft - nav.offsetLeft - 20; }, [path]);
  return <><a className="skip" href="#main">{t("Skip to the content")}</a><header className="bar"><div className="wrap top"><Link className="brand" href={`/${places[0]!.to}`}><Mark /><span>{t("Carbon Ledger")}</span></Link><span className="who">{user}</span><LanguageButton /><ThemeButton /><form action={logout}><button className="quiet" aria-label={t("Sign out")} title={t("Sign out")}><LogOut /></button></form></div>
    <nav className="wrap tabs-main" aria-label={t("Menu")}>{places.map((p) => { const Icon = ICON[p.to]; return <Link key={p.to} href={`/${p.to}`} aria-current={path === `/${p.to}` || path.startsWith(`/${p.to}/`) ? "page" : undefined}><Icon />{p.label}{!!p.n && <b>{n(p.n)}</b>}</Link>; })}</nav></header><main id="main" className="wrap page">{children}</main></>;
}
