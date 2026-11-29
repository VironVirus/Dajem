import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";

const ALLOWED_SCOPES = new Set(["property", "farm", "brand"]);
const ALLOWED_EXT_MIME: Record<string, string> = {
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
};

export function getHostingerMediaDir(): string {
  const configured = process.env.DAJEM_MEDIA_DIR?.trim();
  if (configured) return resolve(configured);
  if (process.env.NODE_ENV === "production") {
    return join(homedir(), "dajem-media");
  }
  return join(process.cwd(), ".dajem", "media");
}

export function validateMediaSegments(segments: string[]): { relativePath: string; contentType: string } | null {
  if (!Array.isArray(segments) || segments.length < 2 || segments.length > 4) return null;
  if (!ALLOWED_SCOPES.has(segments[0] ?? "")) return null;

  for (const segment of segments) {
    if (!segment || segment === "." || segment === ".." || segment.includes("/") || segment.includes("\\") || segment.includes("\0")) {
      return null;
    }
    if (!/^[a-zA-Z0-9._-]+$/.test(segment)) {
      return null;
    }
  }

  const fileName = segments[segments.length - 1]!.toLowerCase();
  const extMatch = /\.(webp|jpg|jpeg|png)$/.exec(fileName);
  if (!extMatch) return null;
  const contentType = ALLOWED_EXT_MIME[`.${extMatch[1]}`];
  if (!contentType) return null;

  return {
    relativePath: segments.join("/"),
    contentType,
  };
}

export function resolveSafeMediaPath(relativePath: string): string | null {
  const segments = relativePath.split("/").filter(Boolean);
  const validated = validateMediaSegments(segments);
  if (!validated) return null;

  const root = resolve(getHostingerMediaDir());
  const fullPath = resolve(root, ...segments);
  if (!fullPath.startsWith(`${root}${sep}`)) return null;
  return fullPath;
}

export async function writeHostingerMediaFile(relativePath: string, bytes: Buffer): Promise<string> {
  const fullPath = resolveSafeMediaPath(relativePath);
  if (!fullPath) throw new Error("Invalid media storage path.");
  await mkdir(dirname(fullPath), { recursive: true });
  await writeFile(fullPath, bytes);
  return fullPath;
}

export async function readHostingerMediaFile(segments: string[]): Promise<{ bytes: Buffer; contentType: string } | null> {
  const validated = validateMediaSegments(segments);
  if (!validated) return null;
  const fullPath = resolveSafeMediaPath(validated.relativePath);
  if (!fullPath) return null;

  try {
    const bytes = await readFile(fullPath);
    return { bytes, contentType: validated.contentType };
  } catch {
    return null;
  }
}

export async function hostingerMediaExists(relativePath: string): Promise<boolean> {
  const fullPath = resolveSafeMediaPath(relativePath);
  if (!fullPath) return false;
  try {
    await access(fullPath);
    return true;
  } catch {
    return false;
  }
}
