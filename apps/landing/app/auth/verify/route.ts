import { NextRequest, NextResponse } from "next/server";
import { verifyUserEmail } from "@repo/ui/lib/server/platform-repository";
import { writeSessionCookie } from "@repo/ui/lib/server/session";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  try {
    const result = await verifyUserEmail({
      email: url.searchParams.get("email") ?? "",
      token: url.searchParams.get("token") ?? "",
    });
    const rawNext = url.searchParams.get("next") ?? "";
    let destination = new URL("/dashboard?verified=1", request.url);
    if (rawNext.startsWith("/") && !rawNext.startsWith("//") && !rawNext.startsWith("/\\")) {
      const candidate = new URL(rawNext, request.url);
      if (candidate.origin === url.origin && candidate.pathname !== "/access") {
        candidate.searchParams.set("verified", "1");
        destination = candidate;
      }
    }
    const redirect = NextResponse.redirect(destination);
    await writeSessionCookie(redirect, result.sessionEmail);
    return redirect;
  } catch {
    return NextResponse.redirect(new URL("/?verification=failed", request.url));
  }
}
