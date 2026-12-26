import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { prisma } from "@/lib/prisma";
import { handleApiError } from "@/lib/api-response";

export async function GET(
  req: Request,
  context: { params: Promise<{ recheckId: string }> }
) {
  try {
    const { recheckId } = await context.params;
    const normalizedId = recheckId.trim().toUpperCase();

    const device = await prisma.device.findUnique({
      where: { recheckId: normalizedId },
      select: { recheckId: true },
    });

    if (!device) {
      return NextResponse.json({ error: "Device not found." }, { status: 404 });
    }

    const reqUrl = new URL(req.url);
    const origin =
      process.env.NEXT_PUBLIC_APP_URL ||
      `${reqUrl.protocol}//${reqUrl.host}`;
    const passportUrl = `${origin.replace(/\/$/, "")}/passport/${device.recheckId}`;

    const svg = await QRCode.toString(passportUrl, {
      type: "svg",
      margin: 2,
      width: 240,
      color: {
        dark: "#18131c",
        light: "#ffffff",
      },
    });

    return new NextResponse(svg, {
      status: 200,
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
