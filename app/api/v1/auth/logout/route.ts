import { NextResponse } from "next/server";
import { clearSessionCookie, getSessionUser } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";

export async function POST(req: Request) {
  const user = await getSessionUser();
  await clearSessionCookie();
  if (user) {
    await writeAuditLog({
      actorUserId: user.id,
      action: "AUTH_LOGOUT",
      targetType: "User",
      targetId: user.id,
      req,
    });
  }
  return NextResponse.json({ ok: true });
}
