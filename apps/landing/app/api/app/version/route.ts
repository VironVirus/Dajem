import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    appName: "DAJEM Group",
    appId: "com.dajemgroup.app",
    version: "1.0.4",
    versionCode: 104,
    minSupportedVersion: "1.0.0",
    apkUrl: "/downloads/dajem-app.apk",
    apkSize: "5.2 MB",
    releasedAt: "2026-11-29T15:30:00Z",
    releaseNotes: [
      "Instant tab switching across Group, Orbital, Homes & Farms with zero full-page reloads",
      "Added Nuakh Estate 13-court dropdown selector (Adullam, Dajem, Penuel & more) and 2,789 verified plots for lifting",
      "Open public browsing with guest checkout & instant PDF receipts on DAJEM Farms and smart login return memory",
      "Faster page loads via code-split subsidiary hubs, removed animation overhead, and hardened API rate limiting",
    ],
    mandatory: false,
  });
}
