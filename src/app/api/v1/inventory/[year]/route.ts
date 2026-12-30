import { fail, withKey } from "@/lib/api";
import { draft } from "@/services/report";
export const GET = (request: Request, { params }: { params: Promise<{ year: string }> }) => withKey(request, async () => { const { year } = await params; return /^(19|20)\d{2}$/.test(year) ? Response.json(await draft(Number(year))) : fail(404, "There is no such year."); });
