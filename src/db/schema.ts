import { sql } from "drizzle-orm";
import { boolean, check, customType, date, doublePrecision, index, integer, jsonb, pgTable, primaryKey, serial, text, timestamp, unique, uniqueIndex } from "drizzle-orm/pg-core";
import type { Edition } from "@/lib/carbon";
import type { Role } from "@/lib/permissions";
import type { Params } from "@/lib/i18n/message";
import type { Statement } from "@/services/report";

const at = (name: string) => timestamp(name, { withTimezone: true });
const bytes = customType<{ data: Buffer }>({ dataType: () => "bytea" });

export const users = pgTable("users", {
  id: serial().primaryKey(), name: text().notNull(), email: text().notNull().unique(), passwordHash: text("password_hash").notNull(),
  role: text().$type<Role>().notNull(), active: boolean().notNull().default(true),
  failedLogins: integer("failed_logins").notNull().default(0), lockedUntil: at("locked_until"), passwordChangedAt: at("password_changed_at"),
});
export const apiKeys = pgTable("api_keys", { id: serial().primaryKey(), name: text().notNull(), hash: text().notNull().unique(), createdAt: at("created_at").notNull().defaultNow(), usedAt: at("used_at") });
export const company = pgTable("company", { id: integer().primaryKey().default(1), name: text().notNull(), warming: text().$type<Edition>().notNull().default("AR6"), currency: text().notNull().default("BDT"), coolingBase: doublePrecision("cooling_base").notNull().default(24) }, (t) => [check("one_company", sql`${t.id} = 1`)]);
export const sites = pgTable("sites", { id: serial().primaryKey(), name: text().notNull(), place: text().notNull(), active: boolean().notNull().default(true) });

/** A named number with its origin. A new edition begins on a day and leaves the old one in place. */
export type Kind = "grid" | "solar" | "fuel" | "heat" | "leak" | "transport" | "travel" | "waste" | "goods" | "other";
export const factors = pgTable("factors", {
  id: serial().primaryKey(), key: text().notNull(), name: text().notNull(), kind: text().$type<Kind>().notNull(), scope: integer().notNull(), unit: text().notNull(), validFrom: date("valid_from").notNull(),
  co2: doublePrecision().notNull().default(0), ch4: doublePrecision().notNull().default(0), n2o: doublePrecision().notNull().default(0), other: doublePrecision().notNull().default(0),
  kwh: doublePrecision().notNull().default(0), renewable: boolean().notNull().default(false), source: text().notNull(), link: text().notNull().default(""),
}, (t) => [unique().on(t.key, t.validFrom), check("known_scope", sql`${t.scope} between 1 and 3`)]);

export const meters = pgTable("meters", {
  id: serial().primaryKey(), siteId: integer("site_id").notNull().references(() => sites.id), name: text().notNull(), number: text().notNull().unique(), factorKey: text("factor_key").notNull(), parentId: integer("parent_id"),
  digits: integer().notNull().default(6), multiplier: doublePrecision().notNull().default(1), everyDays: integer("every_days").notNull().default(31), active: boolean().notNull().default(true),
}, (t) => [index().on(t.siteId)]);
export const readings = pgTable("readings", {
  id: serial().primaryKey(), meterId: integer("meter_id").notNull().references(() => meters.id), day: date().notNull(), value: doublePrecision().notNull(), swap: boolean().notNull().default(false),
  note: text().notNull().default(""), userId: integer("user_id").references(() => users.id), createdAt: at("created_at").notNull(),
}, (t) => [uniqueIndex("one_reading_a_day").on(t.meterId, t.day, t.swap)]);
/** What a meter with its own memory reports for each hour. Used to see when energy is used, not how much is reported. */
export const hours = pgTable("hours", { meterId: integer("meter_id").notNull().references(() => meters.id), day: date().notNull(), hour: integer().notNull(), amount: doublePrecision().notNull() }, (t) => [primaryKey({ columns: [t.meterId, t.day, t.hour] })]);

export const files = pgTable("files", { id: serial().primaryKey(), name: text().notNull(), type: text().notNull(), size: integer().notNull(), sha: text().notNull(), content: bytes().notNull() });
export const bills = pgTable("bills", {
  id: serial().primaryKey(), meterId: integer("meter_id").notNull().references(() => meters.id), no: text().notNull(), from: date("from_day").notNull(), to: date("to_day").notNull(), amount: doublePrecision().notNull(), cost: integer().notNull(),
  fileId: integer("file_id").references(() => files.id), userId: integer("user_id").references(() => users.id), createdAt: at("created_at").notNull(),
}, (t) => [unique().on(t.meterId, t.no), check("bill_goes_forward", sql`${t.to} > ${t.from}`)]);
/** Everything without a meter: fuel by the litre, gas that leaked, goods moved, waste. */
export const entries = pgTable("entries", {
  id: serial().primaryKey(), siteId: integer("site_id").notNull().references(() => sites.id), factorKey: text("factor_key").notNull(), day: date().notNull(), amount: doublePrecision().notNull(), estimated: boolean().notNull().default(false),
  note: text().notNull().default(""), fileId: integer("file_id").references(() => files.id), userId: integer("user_id").references(() => users.id), createdAt: at("created_at").notNull(),
}, (t) => [index().on(t.day)]);
export const certificates = pgTable("certificates", { id: serial().primaryKey(), ref: text().notNull().unique(), source: text().notNull(), year: integer().notNull(), kwh: doublePrecision().notNull() });

export const products = pgTable("products", { id: serial().primaryKey(), siteId: integer("site_id").notNull().references(() => sites.id), name: text().notNull(), unit: text().notNull(), share: doublePrecision().notNull(), active: boolean().notNull().default(true) });
export const output = pgTable("output", { productId: integer("product_id").notNull().references(() => products.id), month: text().notNull(), amount: doublePrecision().notNull() }, (t) => [primaryKey({ columns: [t.productId, t.month] })]);
export const weather = pgTable("weather", { siteId: integer("site_id").notNull().references(() => sites.id), day: date().notNull(), mean: doublePrecision().notNull() }, (t) => [primaryKey({ columns: [t.siteId, t.day] })]);

export const targets = pgTable("targets", { id: serial().primaryKey(), name: text().notNull(), baseYear: integer("base_year").notNull(), year: integer().notNull(), cut: doublePrecision().notNull(), scopes: text().$type<"12" | "123">().notNull() });
export type MeasureStatus = "idea" | "planned" | "done" | "dropped";
export const measures = pgTable("measures", { id: serial().primaryKey(), meterId: integer("meter_id").notNull().references(() => meters.id), name: text().notNull(), promised: doublePrecision().notNull(), cost: integer().notNull(), status: text().$type<MeasureStatus>().notNull().default("idea"), since: date() });

/** A statement that was given out. It is never changed: a correction is a new version that names its reason. */
export const statements = pgTable("statements", {
  id: serial().primaryKey(), year: integer().notNull(), version: integer().notNull(), content: jsonb().$type<Statement>().notNull(), hash: text().notNull(), before: text(), reason: text().notNull().default(""),
  userId: integer("user_id").notNull().references(() => users.id), createdAt: at("created_at").notNull(),
}, (t) => [unique().on(t.year, t.version)]);
export const counters = pgTable("counters", { prefix: text().primaryKey(), last: integer().notNull() });
export const log = pgTable("log", { id: serial().primaryKey(), at: at("at").notNull(), userId: integer("user_id").references(() => users.id), doc: text().notNull(), action: text().notNull(), params: jsonb().$type<Params>().notNull() }, (t) => [index().on(t.doc)]);
