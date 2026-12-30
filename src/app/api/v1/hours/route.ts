import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, meters } from "@/db";
import { fail, withKey } from "@/lib/api";
import { transact } from "@/services/context";
import { addHours } from "@/services/meters";
const input = z.object({ meter: z.string().min(1).max(40), values: z.array(z.object({ day: z.iso.date(), hour: z.number().int().min(0).max(23), amount: z.number().min(0) })).min(1).max(20_000) });
/** An hour that is already known keeps its first value, so sending again does no harm. */
export const POST = (request: Request) => withKey(request, async (user) => {
  const r = input.parse(await request.json()), [meter] = await getDb().select().from(meters).where(eq(meters.number, r.meter));
  if (!meter) return fail(404, "There is no such meter.");
  await transact(user, (c) => addHours(c, meter.id, r.values));
  return Response.json({ meter: r.meter, received: r.values.length }, { status: 201 });
});
