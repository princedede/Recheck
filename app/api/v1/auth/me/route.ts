import { NextResponse } from "next/server";
import { getSessionUser, sanitizeUserForClient } from "@/lib/auth";
import { handleApiError } from "@/lib/api-response";

export async function GET() {
  try {
    const user = await getSessionUser();
    return NextResponse.json({
      user: user ? sanitizeUserForClient(user) : null,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
