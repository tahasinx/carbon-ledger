import { asc } from "drizzle-orm";
import { Do } from "@/components/act";
import { Path } from "@/components/charts";
import { FormDialog } from "@/components/plan-forms";
import { Head } from "@/components/ui";
import { getDb, targets } from "@/db";
import { getI18n, pageTitle } from "@/lib/i18n/server";
import { can } from "@/lib/permissions";
import { allow } from "@/lib/session";
import { yearFrom } from "@/lib/year";
import { inventory } from "@/services/inventory";

export const generateMetadata = pageTitle("Targets");
export default async function Targets() {
  const user = await allow("read"), { t, year: yr, percent, tonnes } = await getI18n(), list = await getDb().select().from(targets).orderBy(asc(targets.year)), { first, last } = await yearFrom(undefined), manage = can(user, "manage");
  const all = await Promise.all(Array.from({ length: last - first + 1 }, (_, i) => first + i).map((y) => inventory(y)));
  const fields = [{ key: "name", label: t("Name") }, { key: "baseYear", label: t("Base year"), kind: "decimal" as const, half: true }, { key: "year", label: t("Target year"), kind: "decimal" as const, half: true }, { key: "cut", label: t("Less by, percent"), kind: "decimal" as const, half: true }, { key: "scopes", label: t("Counts"), options: [["12", t("Scope 1 and 2")], ["123", t("Scope 1, 2 and 3")]] as [string, string][], half: true }];
  return <><Head title={t("Targets")} lead={t("The straight way from the base year to the target, and where you are.")}>{manage && <FormDialog job="saveTarget" title={t("Add target")} button={t("Add target")} start={{ name: "", baseYear: String(first), year: String(first + 6), cut: "42", scopes: "12" }} fields={fields} />}</Head>
    {list.length === 0 && <p className="empty">{t("No targets yet.")}</p>}{list.map((x) => { const value = (i: (typeof all)[number]) => i.scope[1] + i.scope[2] + (x.scopes === "123" ? i.scope[3] : 0), base = all.find((i) => i.year === x.baseYear), done = all.filter((i) => i.year >= x.baseYear && i.lines.length), whole = done.filter((i) => i.until >= `${i.year + 1}-01-01` || i.year < last), latest = whole.at(-1);
      const from = base ? value(base) : 0, goal = from * (1 - x.cut), should = latest ? from + ((goal - from) * (latest.year - x.baseYear)) / (x.year - x.baseYear) : 0, now = latest ? value(latest) : 0;
      return <section className="card" key={x.id}><div className="card-top"><div><h2>{x.name}</h2><p className="soft">{t("{cut} less than {base} by {year}, {scopes}", { cut: percent(x.cut), base: yr(x.baseYear), year: yr(x.year), scopes: x.scopes === "12" ? t("Scope 1 and 2") : t("Scope 1, 2 and 3") })}</p></div>{manage && <div className="actions"><FormDialog job="saveTarget" icon="edit" title={x.name} button={t("Edit")} shape={{ id: x.id }} start={{ name: x.name, baseYear: String(x.baseYear), year: String(x.year), cut: String(Math.round(x.cut * 1000) / 10), scopes: x.scopes }} fields={fields} /><Do job="dropTarget" input={x.id} className="btn quiet" ask={t("Remove it?")}>{t("Remove")}</Do></div>}</div>
        {!base?.lines.length ? <p className="soft">{t("There is nothing in the base year yet.")}</p> : <><Path base={{ year: x.baseYear, value: from / 1000 }} goal={{ year: x.year, value: goal / 1000 }} years={done.map((i) => ({ year: i.year, value: value(i) / 1000, whole: whole.includes(i) }))} unit="t" />{latest && latest.year > x.baseYear && <p className={now <= should ? "good" : "bad"}>{now <= should ? t("{year} was {n} t below the way.", { year: yr(latest.year), n: tonnes(should - now) }) : t("{year} was {n} t above the way.", { year: yr(latest.year), n: tonnes(now - should) })}</p>}<p className="soft">{t("Still to go: {n} t a year.", { n: tonnes(Math.max(0, now - goal)) })}</p></>}</section>; })}</>;
}
