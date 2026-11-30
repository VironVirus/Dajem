#!/usr/bin/env node
// Hostinger cron: keep one encrypted, recovery-compatible copy outside the web root.
const { createCipheriv, createDecipheriv, randomBytes, scryptSync } = require('node:crypto');
const { constants } = require('node:fs');
const { chmod, copyFile, mkdir, readdir, readFile, rename, rm, stat, unlink, writeFile } = require('node:fs/promises');
const { homedir } = require('node:os');
const { join, resolve } = require('node:path');

const MAX_BYTES = 20 * 1024 * 1024;
const MAX_FILES = 2000;
const HOSTINGER_MEDIA_SCOPES = new Set(['property', 'farm', 'brand']);
const HOSTINGER_MEDIA_MIME = {
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
};

async function collectHostingerMedia(files, initialBytes) {
  const configured = process.env.DAJEM_MEDIA_DIR?.trim();
  const root = configured ? resolve(configured) : join(homedir(), 'dajem-media');
  let bytes = initialBytes;

  try {
    const info = await stat(root);
    if (!info.isDirectory()) return bytes;
  } catch (error) {
    if (error && error.code === 'ENOENT') return bytes;
    throw error;
  }

  const stack = [[]];
  while (stack.length > 0) {
    const relSegments = stack.pop();
    if (relSegments.length > 4) continue;
    const currentDir = relSegments.length > 0 ? resolve(root, ...relSegments) : root;
    const entries = await readdir(currentDir, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      if (!/^[a-zA-Z0-9._-]+$/.test(entry.name) || entry.name === '.' || entry.name === '..') continue;
      const nextSegments = [...relSegments, entry.name];
      if (entry.isDirectory()) {
        if (relSegments.length === 0 && !HOSTINGER_MEDIA_SCOPES.has(entry.name)) continue;
        if (nextSegments.length <= 3) stack.push(nextSegments);
        continue;
      }
      if (!entry.isFile() || nextSegments.length < 2) continue;

      const extMatch = /\.(webp|jpg|jpeg|png)$/i.exec(entry.name);
      if (!extMatch) continue;
      const contentType = HOSTINGER_MEDIA_MIME[`.${extMatch[1].toLowerCase()}`];
      if (!contentType) continue;

      if (files.length >= MAX_FILES) throw new Error('Storage backup limit exceeded');
      const data = await readFile(resolve(root, ...nextSegments));
      bytes += data.length;
      if (bytes > MAX_BYTES) throw new Error('Storage backup limit exceeded');
      files.push({
        bucket: 'hostinger-media',
        path: nextSegments.join('/'),
        contentType,
        data: data.toString('base64'),
      });
    }
  }

  return bytes;
}

function backupRetentionCount() {
  const value = Number.parseInt(process.env.DAJEM_BACKUP_RETENTION_COUNT || '7', 10);
  if (!Number.isSafeInteger(value) || value < 2 || value > 31) throw new Error('DAJEM_BACKUP_RETENTION_COUNT must be between 2 and 31');
  return value;
}

function healthcheckUrl() {
  const value = process.env.DAJEM_BACKUP_HEALTHCHECK_URL?.trim();
  if (!value) return null;
  const url = new URL(value);
  const local = ['localhost', '127.0.0.1', '::1'].includes(url.hostname);
  if ((url.protocol !== 'https:' && !local) || url.username || url.password) throw new Error('Invalid DAJEM_BACKUP_HEALTHCHECK_URL');
  return url;
}

async function healthcheck(url, suffix = '') {
  if (!url) return;
  const endpoint = new URL(url);
  endpoint.pathname = `${endpoint.pathname.replace(/\/$/, '')}${suffix}`;
  try {
    await fetch(endpoint, { method: 'POST', body: 'DAJEM backup job', signal: AbortSignal.timeout(10000) });
  } catch (error) {
    console.error(`Backup monitor ping failed: ${error instanceof Error ? error.message : 'unknown error'}`);
  }
}

async function sendFailureAlert(message) {
  const apiKey = process.env.DAJEM_RESEND_API_KEY?.trim();
  const from = process.env.DAJEM_EMAIL_FROM?.trim();
  const to = process.env.DAJEM_BACKUP_ALERT_EMAIL?.trim();
  if (!apiKey || !from || !to) return;
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [to], subject: 'DAJEM backup failed', text: `The DAJEM backup job failed at ${new Date().toISOString()}.\n\n${message}` }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) console.error(`Backup alert email failed (${response.status})`);
  } catch (error) {
    console.error(`Backup alert email failed: ${error instanceof Error ? error.message : 'unknown error'}`);
  }
}

async function retainBackups(directory, retention) {
  const entries = await readdir(directory, { withFileTypes: true });
  const archives = entries
    .filter((entry) => entry.isFile() && /^daily-\d{8}T\d{6}Z\.encrypted\.json$/.test(entry.name))
    .map((entry) => entry.name)
    .sort()
    .reverse();
  await Promise.all(archives.slice(retention).map((name) => unlink(join(directory, name))));
}

async function run() {
  const monitor = healthcheckUrl();
  await healthcheck(monitor, '/start');
  if (process.env.DAJEM_BACKUP_FORCE_FAILURE_TEST === '1') throw new Error('Forced backup failure test requested');
  const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
  const passphrase = process.env.DAJEM_AUTOMATED_BACKUP_PASSPHRASE;
  const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '');
  if (url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname)) throw new Error('Supabase requires HTTPS');
  if (!secret || !passphrase || passphrase.length < 16 || passphrase.length > 256) throw new Error('Backup credentials are not configured');
  const headers = { apikey: secret, Authorization: `Bearer ${secret}` };
  const api = async (path, options = {}) => {
    const response = await fetch(new URL(path, url.origin), { ...options, headers: { ...headers, ...options.headers }, signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new Error(`Backup source request failed (${response.status})`);
    return response;
  };
  const table = process.env.SUPABASE_DAJEM_STATE_TABLE || 'dajem_state';
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(table)) throw new Error('Invalid state table');
  const key = process.env.SUPABASE_DAJEM_STATE_KEY || 'platform';
  const statePath = `/rest/v1/${table}?select=value,updated_at&key=eq.${encodeURIComponent(key)}`;
  async function readState() {
    const rows = await (await api(statePath)).json();
    if (!Array.isArray(rows) || rows.length !== 1 || !rows[0].value || !Array.isArray(rows[0].value.users)) throw new Error('Platform state is unavailable');
    return rows[0];
  }
  const before = await readState();
  const files = [];
  let bytes = 0;
  for (const bucket of new Set([process.env.SUPABASE_MEDIA_BUCKET || 'dajem-media', process.env.SUPABASE_STORAGE_BUCKET || 'dajem-documents'])) {
    const directories = [''];
    while (directories.length) {
      const prefix = directories.pop();
      for (let offset = 0; ; offset += 100) {
        const list = await (await api(`/storage/v1/object/list/${encodeURIComponent(bucket)}`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prefix, limit: 100, offset, sortBy: { column: 'name', order: 'asc' } }),
        })).json();
        if (!Array.isArray(list)) throw new Error('Invalid storage listing');
        for (const item of list) {
          const path = prefix ? `${prefix}/${item.name}` : item.name;
          if (!item.id) {
            if (path.split('/').length > 32 || directories.length >= MAX_FILES) throw new Error('Storage directory limit exceeded');
            directories.push(path);
            continue;
          }
          if (files.length >= MAX_FILES || bytes + Number(item.metadata?.size || 0) > MAX_BYTES) throw new Error('Storage backup limit exceeded');
          const response = await api(`/storage/v1/object/${encodeURIComponent(bucket)}/${path.split('/').map(encodeURIComponent).join('/')}`);
          const data = Buffer.from(await response.arrayBuffer());
          bytes += data.length;
          if (bytes > MAX_BYTES) throw new Error('Storage backup limit exceeded');
          files.push({ bucket, path, contentType: item.metadata?.mimetype || response.headers.get('content-type') || 'application/octet-stream', data: data.toString('base64') });
        }
        if (list.length < 100) break;
      }
    }
  }
  bytes = await collectHostingerMedia(files, bytes);
  const after = await readState();
  if (before.updated_at !== after.updated_at || JSON.stringify(before.value) !== JSON.stringify(after.value)) throw new Error('Records changed during backup; retry later');
  const plaintext = Buffer.from(JSON.stringify({ format: 'dajem-platform-state', version: 2, createdAt: new Date().toISOString(), state: before.value, files }));
  const salt = randomBytes(16), iv = randomBytes(12), derived = scryptSync(passphrase, salt, 32);
  const cipher = createCipheriv('aes-256-gcm', derived, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  const archive = JSON.stringify({ format: 'dajem-encrypted-backup', version: 1, cipher: 'aes-256-gcm', kdf: 'scrypt', salt: salt.toString('base64'), iv: iv.toString('base64'), tag: tag.toString('base64'), ciphertext: encrypted.toString('base64') });
  if (Buffer.byteLength(archive) > 32 * 1024 * 1024) throw new Error('Encrypted archive limit exceeded');
  const verifier = createDecipheriv('aes-256-gcm', derived, iv);
  verifier.setAuthTag(tag);
  const verified = Buffer.concat([verifier.update(encrypted), verifier.final()]);
  if (!verified.equals(plaintext)) throw new Error('Backup verification failed');
  derived.fill(0); plaintext.fill(0); verified.fill(0);
  const directory = join(homedir(), '.dajem-private-backups');
  await mkdir(directory, { recursive: true, mode: 0o700 });
  await chmod(directory, 0o700);
  const temporary = join(directory, `.backup-${randomBytes(12).toString('hex')}.tmp`);
  const latestTemporary = join(directory, `.latest-${randomBytes(12).toString('hex')}.tmp`);
  const stamp = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z').replace(/[-:]/g, '');
  const dated = join(directory, `daily-${stamp}.encrypted.json`);
  try {
    await writeFile(temporary, archive, { mode: 0o600, flag: 'wx' });
    await rename(temporary, dated);
    await copyFile(dated, latestTemporary, constants.COPYFILE_EXCL);
    await rename(latestTemporary, join(directory, 'daily.encrypted.json'));
    await retainBackups(directory, backupRetentionCount());
  } finally {
    await rm(temporary, { force: true });
    await rm(latestTemporary, { force: true });
  }
  console.log(`DAJEM backup completed; ${files.length} files, ${bytes} bytes.`);
  await healthcheck(monitor);
}

run().catch(async (error) => {
  const message = error instanceof Error ? error.message : 'Unknown backup failure';
  console.error(`DAJEM backup failed: ${message}`);
  let monitor = null;
  try { monitor = healthcheckUrl(); } catch { /* The primary configuration error is already reported above. */ }
  await healthcheck(monitor, '/fail');
  await sendFailureAlert(message);
  process.exitCode = 1;
});
