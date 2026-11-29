import { NextRequest, NextResponse } from "next/server";
import { listApprovedLiftingEstates, lookupApprovedLiftingPlot } from "@repo/ui/lib/server/platform-repository";
import { checkRateLimit, clientIpFromHeaders, rateLimitJsonResponse } from "@repo/ui/lib/server/rate-limit";
import { readSessionEmail } from "@repo/ui/lib/server/session";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const ip = clientIpFromHeaders(request.headers);
  const estateId = request.nextUrl.searchParams.get("estate")?.slice(0, 100);
  const plotNumber = request.nextUrl.searchParams.get("plot")?.slice(0, 40);
  const courtId = request.nextUrl.searchParams.get("court")?.slice(0, 100) || undefined;

  const limit = checkRateLimit(
    estateId && plotNumber ? "lifting-plot-lookup" : "lifting-estate-list",
    ip,
    estateId && plotNumber ? { limit: 45, windowMs: 60_000 } : { limit: 60, windowMs: 60_000 },
  );
  if (!limit.allowed) {
    return rateLimitJsonResponse(limit.retryAfterSeconds, "Too many plot lookups. Please pause briefly and try again.");
  }

  const sessionEmail = await readSessionEmail(request);
  if (estateId && plotNumber) {
    const plot = await lookupApprovedLiftingPlot(sessionEmail, estateId, plotNumber, courtId);
    return NextResponse.json({ plot }, { headers: { "Cache-Control": "private, no-store" } });
  }
  return NextResponse.json({ estates: await listApprovedLiftingEstates(sessionEmail) }, { headers: { "Cache-Control": "private, no-store" } });
}
