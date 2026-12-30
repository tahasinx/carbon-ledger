import { asc, inArray } from "drizzle-orm";
import { CircleCheck, Paperclip, Trash2, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { Do } from "@/components/act";
import { BillDialog } from "@/components/book-forms";
import { Head, Years } from "@/components/ui";
import { files, getDb, meters } from "@/db";
import { isoDate } from "@/lib/format";
import { getI18n, pageTitle } from "@/lib/i18n/server";
import { can } from "@/lib/permissions";
import { allow } from "@/lib/session";
import { yearFrom } from "@/lib/year";
import { billChecks } from "@/services/analysis";
import { allFactors, theCompany } from "@/services/inventory";

export const generateMetadata = pageTitle("Bills");
export default async function Bills({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const { year, first, last } = await yearFrom((await searchParams).year);
  const user = await allow("read"), { t, n, date, percent } = await getI18n(), db = getDb(), [all, factors, house] = await Promise.all([db.select().from(meters).orderBy(asc(meters.id)), allFactors(), theCompany()]);
  const unit = (key: string) => factors.find((f) => f.key === key)!.unit, checks = (await billChecks(all.map((x) => x.id))).filter((c) => c.bill.from.startsWith(String(year))), ids = checks.flatMap((c) => c.bill.fileId ?? []), papers = ids.length ? await db.select({ id: files.id, name: files.name }).from(files).where(inArray(files.id, ids)) : [], mains = all.filter((x) => x.parentId === null && x.active && x.factorKey !== "solar");
  const off = checks.filter((c) => c.gap !== null && Math.abs(c.gap) > 0.03), extra = off.reduce((s, c) => s + (c.bill.amount - c.metered!) * (c.bill.cost / c.bill.amount), 0), manage = can(user, "manage");
  return <><Head title={t("Bills")} lead={t("Each bill is held against the readings of the same days. Bills are not counted, meters are.")}><Years year={year} first={first} last={last} path="/bills" label={t("Year")} />{can(user, "record") && mains.length > 0 && <BillDialog today={isoDate(new Date())} currency={house.currency} meters={mains.map((x) => ({ id: x.id, name: x.name, unit: unit(x.factorKey) }))} />}</Head>
    {off.length > 0 && <p className="said warn"><TriangleAlert />{extra > 0 ? t("Bills that differ by more than 3 %: {n}. Together they ask for about {money} {currency} too much.", { n: off.length, money: Math.round(extra), currency: house.currency }) : t("Bills that differ by more than 3 %: {n}.", { n: off.length })}</p>}
    {checks.length === 0 ? <p className="empty">{t("No bills yet.")}</p> : <div className="scroll"><table className="list"><thead><tr><th>{t("Bill")}</th><th>{t("Days")}</th><th className="num">{t("Billed")}</th><th className="num">{t("Metered")}</th><th>{t("Difference")}</th><th className="num">{t("Cost, {currency}", { currency: house.currency })}</th><th /></tr></thead><tbody>{checks.map(({ bill: b, metered, gap }) => { const x = all.find((q) => q.id === b.meterId)!, paper = papers.find((p) => p.id === b.fileId); return <tr key={b.id}><td><b>{b.no}</b><small><Link href={`/meters/${x.id}`}>{x.name}</Link></small></td><td>{date(b.from)}<small>{t("until {date}", { date: date(b.to) })}</small></td><td className="num">{n(Math.round(b.amount))} {t(unit(x.factorKey))}</td><td className="num">{metered === null ? "–" : n(Math.round(metered))}</td>
      <td>{gap === null ? <span className="soft">{t("Not read for all these days")}</span> : Math.abs(gap) > 0.03 ? <b className="bad">{gap > 0 ? "+" : "−"}{percent(Math.abs(gap))}</b> : <span className="good"><CircleCheck aria-hidden />{t("Agrees")}</span>}</td><td className="num">{n(b.cost)}</td><td className="end">{paper && <a className="btn quiet square" target="_blank" href={`/api/files/${paper.id}`}><Paperclip aria-label={paper.name} /></a>}{manage && <Do job="dropBill" input={b.id} className="btn quiet square" ask={t("Remove it?")}><Trash2 aria-label={t("Remove bill {no}", { no: b.no })} /></Do>}</td></tr>; })}</tbody></table></div>}</>;
}
