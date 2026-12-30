import { createHash } from "node:crypto";
/** The same content always gives the same text, whatever order its fields were written in. */
export function plain(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(plain).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.entries(value).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${JSON.stringify(k)}:${plain(v)}`).join(",")}}`;
  return JSON.stringify(value) ?? "null";
}
export const seal = (content: unknown, before: string | null) => createHash("sha256").update(`${before ?? ""}\n${plain(content)}`).digest("hex");
