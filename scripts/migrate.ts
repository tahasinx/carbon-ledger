import { migrate } from "drizzle-orm/node-postgres/migrator";
import { company, factors, getDb, getPool, users } from "../src/db";
import { FACTORS } from "../src/db/factors";
import { transact } from "../src/services/context";
import { saveSite, saveUser } from "../src/services/people";

await migrate(getDb(), { migrationsFolder: "drizzle" });
const { ADMIN_EMAIL: email, ADMIN_PASSWORD: password } = process.env;
// A new ledger starts with one manager, one site and the published factors.
if (email && password && (await getDb().select().from(users).limit(1)).length === 0) {
  const setup = { id: 0, name: "Setup", role: "manager" as const };
  await transact(setup, (c) => saveUser(c, { name: "Manager", email, password, role: "manager", active: true }));
  await getDb().insert(company).values({ name: "Our company" });
  await getDb().insert(factors).values(FACTORS);
  await transact(setup, (c) => saveSite(c, { name: "Main site", place: "", active: true }));
  console.log(`Signed up ${email}.`);
}
await getPool().end();
console.log("Database is up to date.");
