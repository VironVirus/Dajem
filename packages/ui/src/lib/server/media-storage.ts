import { access, mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";

export const HOSTINGER_MEDIA_BACKUP_BUCKET = "hostinger-media";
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

export interface BackupMediaFile {
  bucket: string;
  path: string;
  contentType: string;
  data: string;
}

export async function collectHostingerMediaFiles(options?: {
  maxFiles?: number;
  maxBytes?: number;
  currentFiles?: number;
  currentBytes?: number;
}): Promise<{ files: BackupMediaFile[]; bytes: number }> {
  const maxFiles = options?.maxFiles ?? 2000;
  const maxBytes = options?.maxBytes ?? 20 * 1024 * 1024;
  let totalFiles = options?.currentFiles ?? 0;
  let totalBytes = options?.currentBytes ?? 0;

  const root = resolve(getHostingerMediaDir());
  const collected: BackupMediaFile[] = [];
  let addedBytes = 0;

  try {
    const info = await stat(root);
    if (!info.isDirectory()) return { files: [], bytes: 0 };
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === "ENOENT") {
      return { files: [], bytes: 0 };
    }
    throw error;
  }

  const stack: string[][] = [[]];
  while (stack.length > 0) {
    const relSegments = stack.pop()!;
    if (relSegments.length > 4) continue;
    const currentDir = relSegments.length > 0 ? resolve(root, ...relSegments) : root;
    const entries = await readdir(currentDir, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const nextSegments = [...relSegments, entry.name];
      if (entry.isDirectory()) {
        // Only descend into valid media scopes at root level
        if (relSegments.length === 0 && !ALLOWED_SCOPES.has(entry.name)) continue;
        if (nextSegments.length <= 3) stack.push(nextSegments);
        continue;
      }
      if (!entry.isFile()) continue;

      const validated = validateMediaSegments(nextSegments);
      if (!validated) continue;

      if (totalFiles >= maxFiles) {
        throw new Error("The file storage is too large to back up in the app.");
      }

      const fullPath = resolveSafeMediaPath(validated.relativePath);
      if (!fullPath) continue;
      const fileBytes = await readFile(fullPath);
      if (totalBytes + fileBytes.length > maxBytes) {
        throw new Error("Uploaded files exceed the 20 MB in-app backup limit. Use a separate storage backup instead.");
      }

      totalFiles += 1;
      totalBytes += fileBytes.length;
      addedBytes += fileBytes.length;
      collected.push({
        bucket: HOSTINGER_MEDIA_BACKUP_BUCKET,
        path: validated.relativePath,
        contentType: validated.contentType,
        data: fileBytes.toString("base64"),
      });
    }
  }

  return { files: collected, bytes: addedBytes };
}
