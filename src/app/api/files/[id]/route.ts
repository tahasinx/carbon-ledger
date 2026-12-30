import { eq } from "drizzle-orm";
import { files, getDb } from "@/db";
import { toId } from "@/lib/params";
import { findUser } from "@/lib/session";
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await findUser())) return new Response("Sign in first.", { status: 401 });
  const [f] = await getDb().select().from(files).where(eq(files.id, toId((await params).id)));
  if (!f) return new Response("There is no such file.", { status: 404 });
  return new Response(new Uint8Array(f.content), { headers: { "content-type": f.type, "content-disposition": `inline; filename*=UTF-8''${encodeURIComponent(f.name)}`, "content-security-policy": "sandbox; default-src 'none'; img-src 'self'; style-src 'unsafe-inline'", "cache-control": "private, max-age=3600" } });
}
