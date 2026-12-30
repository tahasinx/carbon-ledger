import type { factors } from "./schema";
/**
 * The factors every new ledger begins with. Fuels are worked out from the defaults of the 2006 IPCC Guidelines, volume 2:
 * net calorific values from table 1.2, carbon dioxide from table 1.4, methane and nitrous oxide for industry from table 2.3.
 */
const IPCC = "IPCC 2006 Guidelines, volume 2, tables 1.2, 1.4 and 2.3", LINK = "https://www.ipcc-nggip.iges.or.jp/public/2006gl/vol2.html";
/** MJ in one unit, and kilograms of each gas for one terajoule. */
const fuel = (key: string, name: string, unit: string, mj: number, co2: number, ch4: number, n2o: number, note = "", renewable = false) => ({ key, name, kind: "fuel" as const, scope: 1, unit, validFrom: "2015-01-01", co2: (co2 * mj) / 1e6, ch4: (ch4 * mj) / 1e6, n2o: (n2o * mj) / 1e6, kwh: mj / 3.6, renewable, source: IPCC + note, link: LINK });
const GWP = "IPCC AR6, working group I, table 7.SM.7", GWPLINK = "https://www.ipcc.ch/report/ar6/wg1/";
const leak = (key: string, name: string, gwp: number) => ({ key, name, kind: "leak" as const, scope: 1, unit: "kg", validFrom: "2015-01-01", other: gwp, source: GWP, link: GWPLINK });
const uk = (key: string, name: string, kind: "transport" | "waste", unit: string, validFrom: string, other: number, what: string) => ({ key, name, kind, scope: 3, unit, validFrom, other, source: `UK Government GHG Conversion Factors ${validFrom.slice(0, 4)}, ${what}`, link: `https://www.gov.uk/government/publications/greenhouse-gas-reporting-conversion-factors-${validFrom.slice(0, 4)}` });
export const FACTORS: (typeof factors.$inferInsert)[] = [
  { key: "grid-bd", name: "Grid electricity, Bangladesh", kind: "grid", scope: 2, unit: "kWh", validFrom: "2015-01-01", co2: 0.62, kwh: 1, source: "Department of Environment, Bangladesh, letter of 23 January 2025: 0.62 t CO2/MWh for 2020-21 and 2021-22. A combined margin, no average of the grid is published", link: "https://doe.gov.bd" },
  { key: "solar", name: "Own solar power", kind: "solar", scope: 2, unit: "kWh", validFrom: "2015-01-01", kwh: 1, renewable: true, source: "No fuel is burnt", link: "" },
  // 35.17 MJ is the net heat in a cubic metre of dry gas at 15 °C. The bill of the supplier may name another.
  fuel("natural-gas", "Natural gas", "m³", 35.17, 56_100, 1, 0.1, ". Heat of 35.17 MJ a cubic metre assumed"),
  fuel("diesel", "Diesel", "l", 43 * 0.84, 74_100, 3, 0.6, ". Density of 0.84 kg a litre assumed"),
  fuel("petrol", "Petrol", "l", 44.3 * 0.745, 69_300, 3, 0.6, ". Density of 0.745 kg a litre assumed"),
  fuel("lpg", "LPG", "kg", 47.3, 63_100, 1, 0.1),
  fuel("coal", "Coal, bituminous", "kg", 25.8, 94_600, 10, 1.5),
  leak("r410a", "Refrigerant R-410A", 2256), leak("r134a", "Refrigerant R-134a", 1530), leak("r32", "Refrigerant R-32", 771), leak("r22", "Refrigerant R-22", 1960),
  uk("truck", "Goods by truck", "transport", "t km", "2025-01-01", 0.10163, "freight, all HGVs, average laden"), uk("truck", "Goods by truck", "transport", "t km", "2026-01-01", 0.10356, "freight, all HGVs, average laden"),
  uk("ship", "Goods by container ship", "transport", "t km", "2025-01-01", 0.01612, "freight, average container ship"),
  uk("landfill", "Waste to landfill", "waste", "t", "2025-01-01", 520.5327, "commercial and industrial waste"), uk("landfill", "Waste to landfill", "waste", "t", "2026-01-01", 520.58023, "commercial and industrial waste"),
];
