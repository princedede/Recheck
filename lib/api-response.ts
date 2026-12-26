import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";
import { HttpError } from "./auth";

export function handleApiError(err: unknown) {
  if (err instanceof HttpError) {
    return NextResponse.json(
      { error: err.message, code: err.code },
      { status: err.status }
    );
  }
  if (err instanceof ZodError) {
    return NextResponse.json(
      {
        error: "Validation failed.",
        code: "VALIDATION_ERROR",
        issues: err.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
        })),
      },
      { status: 400 }
    );
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      return NextResponse.json(
        {
          error: "A matching record already exists.",
          code: "DUPLICATE_RECORD",
        },
        { status: 409 }
      );
    }
    if (err.code === "P2025") {
      return NextResponse.json(
        { error: "Requested record was not found.", code: "NOT_FOUND" },
        { status: 404 }
      );
    }
  }
  console.error("[ReCheck API Error]", err);
  return NextResponse.json(
    {
      error:
        err instanceof Error && err.message.includes("Can't reach database")
          ? "Database is not connected yet. Configure DATABASE_URL in .env."
          : "An unexpected server error occurred.",
      code: "INTERNAL_ERROR",
    },
    { status: 500 }
  );
}
