import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { verifyEvidenceUrlToken } from "@/lib/crypto";
import { readEvidenceFile } from "@/lib/storage";
import { handleApiError } from "@/lib/api-response";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const url = new URL(req.url);
    const exp = Number(url.searchParams.get("exp") || "0");
    const sig = url.searchParams.get("sig") || "";

    const hasValidSignedUrl =
      exp > 0 && sig.length > 0 && verifyEvidenceUrlToken(id, exp, sig);

    if (!hasValidSignedUrl) {
      const user = await getSessionUser();
      if (!user) {
        return NextResponse.json(
          { error: "Valid signed link or authentication required." },
          { status: 401 }
        );
      }
    }

    const evidence = await prisma.evidenceObject.findUnique({ where: { id } });
    if (!evidence) {
      return NextResponse.json({ error: "Evidence not found." }, { status: 404 });
    }

    const fileBytes = await readEvidenceFile(evidence.storageKey);
    return new NextResponse(new Uint8Array(fileBytes), {
      status: 200,
      headers: {
        "Content-Type": evidence.mimeType,
        "Content-Disposition": `inline; filename="${evidence.fileName}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
