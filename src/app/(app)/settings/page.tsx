import { asc, desc, eq } from "drizzle-orm";
import { Do } from "@/components/act";
import { FormDialog, KeyForm, PasswordForm } from "@/components/plan-forms";
import { Head } from "@/components/ui";
import { apiKeys, getDb, log, sites, users } from "@/db";
import { k } from "@/lib/i18n";
import { getI18n, pageTitle } from "@/lib/i18n/server";
import { can } from "@/lib/permissions";
import { currentUser } from "@/lib/session";
import { theCompany } from "@/services/inventory";

export const generateMetadata = pageTitle("Settings");
const ROLE = { manager: k("Manager"), recorder: k("Recorder"), auditor: k("Auditor") };
export default async function Settings() {
  const me = await currentUser(), { t, moment } = await getI18n(), db = getDb(), history = await db.select({ l: log, name: users.name }).from(log).leftJoin(users, eq(users.id, log.userId)).orderBy(desc(log.id)).limit(20);
  const past = <section className="card"><h2>{t("What was changed")}</h2><ol className="history">{history.map(({ l, name }) => <li key={l.id}><b>{l.doc}: {t({ key: l.action, params: l.params })}</b><small>{moment(l.at)}{name && `, ${name}`}</small></li>)}</ol></section>;
  if (!can(me, "manage")) return <><Head title={t("Settings")} /><div className="two"><PasswordForm />{past}</div></>;
  const [house, places, people, keys] = await Promise.all([theCompany(), db.select().from(sites).orderBy(asc(sites.id)), db.select().from(users).orderBy(asc(users.name)), db.select().from(apiKeys).orderBy(asc(apiKeys.id))]);
  const roles = [["manager", t("Manager: may do everything")], ["recorder", t("Recorder: enters readings, bills and fuel")], ["auditor", t("Auditor: reads everything, changes nothing")]] as [string, string][];
  const person = (u?: (typeof people)[number]) => <FormDialog job="saveUser" icon={u ? "edit" : "person"} quiet title={u ? u.name : t("Add person")} button={u ? t("Edit") : t("Add person")} shape={{ id: u?.id, ...(u ? {} : { active: true }) }} start={{ name: u?.name ?? "", email: u?.email ?? "", role: u?.role ?? "recorder", password: "", active: u?.active ?? true }} fields={[{ key: "name", label: t("Name") }, { key: "email", label: t("Email"), kind: "email" }, { key: "role", label: t("What they do"), options: roles }, { key: "password", label: u ? t("New password, or empty to keep it") : t("Password"), kind: "password", optional: !!u }, ...(u ? [{ key: "active", label: t("May sign in"), kind: "tick" as const }] : [])]} />;
  const place = (s?: (typeof places)[number]) => <FormDialog job="saveSite" icon={s ? "edit" : "add"} quiet title={s ? s.name : t("Add site")} button={s ? t("Edit") : t("Add site")} shape={{ id: s?.id, ...(s ? {} : { active: true }) }} start={{ name: s?.name ?? "", place: s?.place ?? "", active: s?.active ?? true }} fields={[{ key: "name", label: t("Name") }, { key: "place", label: t("Town"), optional: true }, ...(s ? [{ key: "active", label: t("In use"), kind: "tick" as const }] : [])]} />;
  return <><Head title={t("Settings")} /><div className="two"><div className="stack"><section className="card"><div className="card-top"><h2>{house.name}</h2><FormDialog job="saveCompany" icon="edit" title={t("Company")} button={t("Edit")} start={{ name: house.name, warming: house.warming, currency: house.currency, coolingBase: String(house.coolingBase) }} fields={[{ key: "name", label: t("Name") }, { key: "warming", label: t("Weight of methane and nitrous oxide"), options: [["AR6", t("Sixth report of the IPCC (AR6)")], ["AR5", t("Fifth report of the IPCC (AR5)")]] }, { key: "currency", label: t("Currency"), half: true }, { key: "coolingBase", label: t("Cooling begins at, °C"), kind: "decimal", half: true }]} /></div><p className="soft">{t("{edition}, {currency}, cooling from {n} °C", { edition: house.warming, currency: house.currency, n: house.coolingBase })}</p></section>
    <section className="card"><div className="card-top"><h2>{t("Sites")}</h2>{place()}</div><ul className="rows">{places.map((s) => <li key={s.id} className={s.active ? "" : "faded"}><div><b>{s.name}</b><small>{s.place}</small></div>{place(s)}</li>)}</ul></section>
    <section className="card"><div className="card-top"><h2>{t("People")}</h2>{person()}</div><ul className="rows">{people.map((u) => <li key={u.id} className={u.active ? "" : "faded"}><div><b>{u.name}</b><small>{u.email}, {t(ROLE[u.role])}{!u.active && `, ${t("no access")}`}</small></div>{person(u)}</li>)}</ul></section></div>
    <div className="stack"><section className="card"><h2>{t("Keys for meters and other systems")}</h2><p className="soft">{t("A data logger sends readings to {address} with a key. The README has an example.", { address: "/api/v1/readings" })}</p><ul className="rows">{keys.map((x) => <li key={x.id}><div><b>{x.name}</b><small>{x.usedAt ? t("last used {time}", { time: moment(x.usedAt) }) : t("never used")}</small></div><Do job="removeKey" input={x.id} className="btn quiet" ask={t("Remove this key?")}>{t("Remove")}</Do></li>)}</ul><KeyForm /></section><PasswordForm />{past}</div></div></>;
}
