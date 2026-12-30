import { asc } from "drizzle-orm";
import { OutputForm } from "@/components/book-forms";
import { FormDialog } from "@/components/plan-forms";
import { Head, Years } from "@/components/ui";
import { getDb, products, sites } from "@/db";
import { monthOf, plus } from "@/lib/dates";
import { isoDate } from "@/lib/format";
import { getI18n, pageTitle } from "@/lib/i18n/server";
import { can } from "@/lib/permissions";
import { allow } from "@/lib/session";
import { yearFrom } from "@/lib/year";
import { footprints, inventory } from "@/services/inventory";

export const generateMetadata = pageTitle("Products");
export default async function Products({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const user = await allow("read"), { t, n, year: yr, tonnes } = await getI18n(), { year, first, last } = await yearFrom((await searchParams).year), db = getDb(), [all, places] = await Promise.all([db.select().from(products).orderBy(asc(products.id)), db.select().from(sites).orderBy(asc(sites.id))]);
  const [now, before] = await Promise.all([year, year - 1].map(async (y) => (y >= first ? footprints(y, await inventory(y)) : []))), manage = can(user, "manage"), today = isoDate(new Date());
  const fields = [{ key: "name", label: t("Name") }, { key: "siteId", label: t("Site"), options: places.map((s) => [String(s.id), s.name] as [string, string]) }, { key: "unit", label: t("Counted in"), half: true }, { key: "share", label: t("Effort of one, compared with the others"), kind: "decimal" as const, half: true }];
  return <><Head title={t("Products")} lead={t("What buyers ask for: the emissions of the site, shared among the pieces it made.")}><Years year={year} first={first} last={last} path="/products" label={t("Year")} />{manage && places.length > 0 && <FormDialog job="saveProduct" title={t("Add product")} button={t("Add product")} start={{ name: "", siteId: String(places[0]!.id), unit: "pcs", share: "1" }} shape={{ active: true }} fields={fields} />}</Head>
    {all.length === 0 ? <p className="empty">{t("No products yet.")}</p> : <div className="tags">{all.map((p) => { const f = now!.find((x) => x.id === p.id), b = before!.find((x) => x.id === p.id); return <section key={p.id} className="tag"><i /><h2>{p.name}</h2><small>{places.find((s) => s.id === p.siteId)!.name}</small>{f ? <><strong>{n(f.each)}</strong><p>{t("kg of CO2e for one, {unit}", { unit: t(p.unit) })}</p><dl><div><dt>{t("Energy for one")}</dt><dd>{n(f.eachKwh)} kWh</dd></div><div><dt>{t("Made in {year}", { year: yr(year) })}</dt><dd>{n(f.amount)}</dd></div><div><dt>{t("In all")}</dt><dd>{tonnes(f.kg)} {t("t")}</dd></div>{b && b.each > 0 && <div><dt>{t("One in {year}", { year: yr(year - 1) })}</dt><dd>{n(b.each)} kg</dd></div>}</dl></> : <p className="soft">{t("No output entered for {year}.", { year: yr(year) })}</p>}{manage && <FormDialog job="saveProduct" icon="edit" title={p.name} button={t("Edit")} shape={{ id: p.id, active: true }} start={{ name: p.name, siteId: String(p.siteId), unit: p.unit, share: String(p.share) }} fields={fields} />}</section>; })}</div>}
    <p className="soft">{t("Counted are scope 1 and 2 of the site where it is made. Yarn, trims and transport are not in it, and neither is the dyeing for a shirt that is sewn elsewhere.")}</p>
    {can(user, "record") && all.length > 0 && <section className="card"><h2>{t("Output of a month")}</h2><p className="soft">{t("Entering a month again replaces it.")}</p><OutputForm products={all} month={monthOf(plus(`${monthOf(today)}-01`, -1))} /></section>}</>;
}
