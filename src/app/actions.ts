"use server";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { RuleError } from "@/lib/errors";
import { isLocale, k, toLatin } from "@/lib/i18n";
import { asMessage, m, type Message, type Text } from "@/lib/i18n/message";
import { LANGUAGE_COOKIE } from "@/lib/i18n/server";
import { HOME } from "@/lib/permissions";
import { currentUser, endSession, startSession } from "@/lib/session";
import { signIn } from "@/services/auth";
import { transact, type Ctx } from "@/services/context";
import { takeTable } from "@/services/intake";
import * as book from "@/services/meters";
import * as people from "@/services/people";
import { give } from "@/services/report";

export type Result = { error?: Message; done?: Message; data?: unknown };

const id = z.number().int().positive();
const number = (v: unknown) => { const x = typeof v === "string" ? toLatin(v).replace(/[,\s]/g, "") : v; return x === "" || x === null ? NaN : Number(x); };
const amount = (least: number, most = 1e12) => z.preprocess(number, z.number(k("Enter a number.")).min(least, k("This number is too small.")).max(most, k("This number is too large.")));
const whole = (least: number, most = 1e9) => z.preprocess(number, z.number(k("Enter a number.")).int(k("Enter a whole number.")).min(least, k("This number is too small.")).max(most, k("This number is too large.")));
const text = (most = 200) => z.string().trim().max(most, k("This text is too long."));
const named = text(120).min(2, k("Fill in every name."));
const day = z.iso.date(k("Choose a date."));
const email = z.email(k("Enter an email address."));

/** A piece of work: what it accepts, what it does, and what it says afterwards. */
type Work = { in: z.ZodType; go: (c: Ctx, input: never) => Promise<unknown>; say?: Text | ((out: never) => Text | undefined) };
const work = <S extends z.ZodType, R>(input: S, go: (c: Ctx, v: z.output<S>) => Promise<R>, say?: Text | ((out: R) => Text | undefined)): Work => ({ in: input, go: go as Work["go"], say: say as Work["say"] });

const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, k("Choose a month."));
const year = whole(1990, 2100);
const file = z.object({ name: z.string().max(300), data: z.string().max(11_000_000) }).nullable();
/** Percent as people type it, kept as a share. */
const percent = amount(0, 100).transform((v) => v / 100);
const WORK = {
  saveMeter: work(z.object({ id: id.optional(), siteId: id, name: named, number: text(40).min(1, k("Fill in every name.")), factorKey: z.string(), parentId: id.nullable(), digits: whole(3, 12), multiplier: amount(0.000001, 1e6), everyDays: whole(1, 400), active: z.boolean() }), (c, { id: n, ...v }) => book.saveMeter(c, v, n), k("Saved.")),
  addReading: work(z.object({ meterId: id, day, value: amount(0), swap: z.boolean(), note: text() }), book.addReading, k("Saved.")),
  dropReading: work(id, book.dropReading),
  addBill: work(z.object({ meterId: id, no: text(60).min(1, k("Fill in every name.")), from: day, to: day, amount: amount(0), cost: whole(0, 2e9), file }), book.addBill, k("Saved.")),
  dropBill: work(id, book.dropBill),
  addEntry: work(z.object({ siteId: id, factorKey: z.string(), day, amount: amount(0.000001), estimated: z.boolean(), note: text(300), file }), book.addEntry, k("Saved.")),
  dropEntry: work(id, book.dropEntry),
  setOutput: work(z.object({ productId: id, month, amount: amount(0) }), book.setOutput, k("Saved.")),
  takeTable: work(z.object({ kind: z.enum(["readings", "hours", "output", "weather"]), text: z.string().max(5_000_000), siteId: id }), (c, v) => takeTable(c, v.kind, v.text, v.siteId), (n) => m("Rows taken in: {n}", { n })),
  saveCompany: work(z.object({ name: named, warming: z.enum(["AR5", "AR6"]), currency: text(5).min(1, k("Fill in every name.")), coolingBase: amount(5, 40) }), people.saveCompany, k("Saved.")),
  saveSite: work(z.object({ id: id.optional(), name: named, place: text(), active: z.boolean() }), (c, { id: n, ...v }) => people.saveSite(c, v, n), k("Saved.")),
  addFactor: work(z.object({ key: text(40), name: named, kind: z.enum(["grid", "solar", "fuel", "heat", "leak", "transport", "travel", "waste", "goods", "other"]), scope: whole(1, 3), unit: text(20).min(1, k("Fill in every name.")), validFrom: day, co2: amount(0), ch4: amount(0), n2o: amount(0), other: amount(0), kwh: amount(0), renewable: z.boolean(), source: text(400).min(3, k("Name the source. A number without one cannot be checked.")), link: text(400) }), people.addFactor, k("Saved.")),
  saveProduct: work(z.object({ id: id.optional(), siteId: id, name: named, unit: text(20).min(1, k("Fill in every name.")), share: amount(0.0001, 1e6), active: z.boolean() }), (c, { id: n, ...v }) => people.saveProduct(c, v, n), k("Saved.")),
  saveTarget: work(z.object({ id: id.optional(), name: named, baseYear: year, year, cut: percent, scopes: z.enum(["12", "123"]) }), (c, { id: n, ...v }) => people.saveTarget(c, v, n), k("Saved.")),
  dropTarget: work(id, people.dropTarget),
  saveMeasure: work(z.object({ id: id.optional(), meterId: id, name: named, promised: amount(0), cost: whole(0, 2e9), status: z.enum(["idea", "planned", "done", "dropped"]), since: day.nullable() }), (c, { id: n, ...v }) => people.saveMeasure(c, v, n), k("Saved.")),
  addCertificate: work(z.object({ ref: text(80).min(3, k("Fill in every name.")), source: named, year, kwh: amount(1) }), people.addCertificate, k("Saved.")),
  dropCertificate: work(id, people.dropCertificate),
  give: work(z.object({ year, reason: text(500) }), async (c, v) => (await give(c, v.year, v.reason)).id),
  saveUser: work(z.object({ id: id.optional(), name: named, email, role: z.enum(["manager", "recorder", "auditor"]), active: z.boolean(), password: text() }), (c, v) => people.saveUser(c, v, v.id), k("Saved.")),
  changePassword: work(z.object({ old: text(), next: text() }), (c, v) => people.changePassword(c, v.old, v.next), k("Your password is changed. Sign in again.")),
  createKey: work(named, people.createKey),
  removeKey: work(id, people.removeKey),
} satisfies Record<string, Work>;
export type Job = keyof typeof WORK;

/** The one door for everything a person does. Whether they may is decided by the service behind it. */
export async function act(job: Job, input: unknown): Promise<Result> {
  const user = await currentUser();
  const w: Work | undefined = Object.hasOwn(WORK, job) ? WORK[job] : undefined;
  if (!w) return { error: m("Something was missing. Check what you entered.") };
  try {
    const value = w.in.parse(input);
    const data = await transact(user, (c) => w.go(c, value as never));
    revalidatePath("/", "layout");
    const said = typeof w.say === "function" ? w.say(data as never) : w.say;
    return { done: said ? asMessage(said) : undefined, data };
  } catch (e) {
    if (e instanceof RuleError) return { error: e.text };
    if (e instanceof z.ZodError) { const said = e.issues[0]!.message; return { error: m(/^(Invalid|Too|Unrec|Expected)/.test(said) ? k("Something was missing. Check what you entered.") : said) }; }
    console.error(e);
    return { error: m("This could not be saved. Nothing was changed. Try again.") };
  }
}

export async function setLanguage(form: FormData) {
  const lang = form.get("lang");
  if (isLocale(lang)) (await cookies()).set(LANGUAGE_COOKIE, lang, { path: "/", maxAge: 31_536_000, sameSite: "lax" });
  revalidatePath("/", "layout");
}
export async function login(_: Result, form: FormData): Promise<Result> {
  let home: string;
  try {
    const user = await signIn(String(form.get("email") ?? "").slice(0, 200), String(form.get("password") ?? "").slice(0, 200));
    await startSession(user.id);
    home = HOME[user.role];
  } catch (e) {
    if (e instanceof RuleError) return { error: e.text };
    throw e;
  }
  redirect(home);
}
export async function logout() { await endSession(); redirect("/login"); }
