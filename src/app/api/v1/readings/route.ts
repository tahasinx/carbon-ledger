import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, meters } from "@/db";
import { fail, withKey } from "@/lib/api";
import { transact } from "@/services/context";
import { addReading } from "@/services/meters";
const input = z.object({ meter: z.string().min(1).max(40), day: z.iso.date(), value: z.number().min(0), newDevice: z.boolean().default(false) });
export const POST = (request: Request) => withKey(request, async (user) => {
  const r = input.parse(await request.json()), [meter] = await getDb().select().from(meters).where(eq(meters.number, r.meter));
  if (!meter) return fail(404, "There is no such meter.");
  await transact(user, (c) => addReading(c, { meterId: meter.id, day: r.day, value: r.value, swap: r.newDevice, note: "" }));
  return Response.json({ meter: r.meter, day: r.day, value: r.value }, { status: 201 });
});
