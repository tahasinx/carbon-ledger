import { writeCsv } from "@/lib/csv";
import { findUser } from "@/lib/session";
import { allFactors, inventory } from "@/services/inventory";
/** Every line of a year with the factor it was multiplied by, for anybody who wants to work it out again. */
export async function GET(_: Request, { params }: { params: Promise<{ year: string }> }) {
  const { year } = await params;
  if (!(await findUser())) return new Response("Sign in first.", { status: 401 });
  if (!/^(19|20)\d{2}$/.test(year)) return new Response("There is no such year.", { status: 404 });
  const [inv, all] = await Promise.all([inventory(Number(year)), allFactors()]), known = new Map(all.map((f) => [f.id, f]));
  const rows = inv.lines.map((l) => [l.month, l.site, l.name, l.scope, l.amount, l.unit, l.guessed, l.kg, l.kwh, l.amount ? l.kg / l.amount : 0, known.get(l.factorId)!.validFrom, known.get(l.factorId)!.source]);
  return new Response(writeCsv([["month", "site", "source", "scope", "amount", "unit", "of_it_estimated", "kg_co2e", "kwh", "kg_co2e_each", "factor_from", "factor_source"], ...rows]), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="emissions-${year}.csv"` } });
}
