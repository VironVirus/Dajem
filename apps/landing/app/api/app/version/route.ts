import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    appName: "DAJEM Group",
    appId: "com.dajemgroup.app",
    version: "1.0.6",
    versionCode: 106,
    minSupportedVersion: "1.0.0",
    apkUrl: "/downloads/dajem-app.apk",
    apkSize: "4.3 MB",
    releasedAt: "2026-11-30T19:15:00Z",
    releaseNotes: [
      "Signed with the official permanent DAJEM Group release certificate (if upgrading from v1.0.5 or earlier, uninstall the old test build once before installing v1.0.6; all future updates install directly)",
      "Smaller, faster 4.3 MB optimized Android release build",
      "Admin Homes portal now supports inspecting, adding, reordering, setting covers, and removing up to 6 photos per listing",
      "Hostinger disk media (~/dajem-media) is now included in automated nightly backups, admin backup downloads, and staging restores",
    ],
    mandatory: false,
  });
}
