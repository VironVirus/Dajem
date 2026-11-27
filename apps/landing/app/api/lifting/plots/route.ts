import { NextRequest, NextResponse } from "next/server";
import { listApprovedLiftingEstates, lookupApprovedLiftingPlot } from "@repo/ui/lib/server/platform-repository";
import { readSessionEmail } from "@repo/ui/lib/server/session";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const sessionEmail = await readSessionEmail(request);
  const estateId = request.nextUrl.searchParams.get("estate")?.slice(0, 100);
  const plotNumber = request.nextUrl.searchParams.get("plot")?.slice(0, 40);
  const courtId = request.nextUrl.searchParams.get("court")?.slice(0, 100) || undefined;
  if (estateId && plotNumber) {
    const plot = await lookupApprovedLiftingPlot(sessionEmail, estateId, plotNumber, courtId);
    return NextResponse.json({ plot }, { headers: { "Cache-Control": "private, no-store" } });
  }
  return NextResponse.json({ estates: await listApprovedLiftingEstates(sessionEmail) }, { headers: { "Cache-Control": "private, no-store" } });
}
