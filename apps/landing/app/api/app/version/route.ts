import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    appName: "DAJEM Group",
    appId: "com.dajemgroup.app",
    version: "1.0.5",
    versionCode: 105,
    minSupportedVersion: "1.0.0",
    apkUrl: "/downloads/dajem-app.apk",
    apkSize: "5.2 MB",
    releasedAt: "2026-11-29T16:40:00Z",
    releaseNotes: [
      "External links (WhatsApp, phone calls, email, maps & social) now open natively in Android apps instead of trapping the WebView",
      "Added a branded DAJEM offline screen with one-tap Retry Connection instead of browser error pages",
      "DAJEM Homes now supports 1–6 property photos with a touch-swipeable gallery carousel and Verified listing badges",
      "Uploaded images now save directly to Hostinger persistent disk with fast WebP caching",
    ],
    mandatory: false,
  });
}
