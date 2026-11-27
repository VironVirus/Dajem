const { createDecipheriv, createHash, randomBytes, scryptSync } = require("node:crypto");
const { mkdtemp, readFile, writeFile } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const path = require("node:path");
const readline = require("node:readline");
const { Writable } = require("node:stream");

async function readPassphrase() {
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error("A private terminal is required.");
  const muted = new Writable({ write(_chunk, _encoding, callback) { callback(); } });
  const prompt = readline.createInterface({ input: process.stdin, output: muted, terminal: true });
  process.stdout.write("Automated backup passphrase (input hidden): ");
  const value = await new Promise((resolve) => prompt.question("", resolve));
  prompt.close();
  process.stdout.write("\n");
  if (!value) throw new Error("No passphrase entered.");
  return value;
}

function buildStagingImport(data) {
  if (data.format !== "dajem-platform-state" || data.version !== 2 || !Array.isArray(data.state?.users) || !Array.isArray(data.state?.orders) || !Array.isArray(data.files)) throw new Error("Invalid or unsupported backup contents.");
  if (data.files.length !== 0) throw new Error("This helper cannot restore uploaded files; no import was created.");

  const stateJson = JSON.stringify(data.state);
  const stateHex = Buffer.from(stateJson, "utf8").toString("hex");
  const stateSha256 = createHash("sha256").update(stateJson).digest("hex");
  const stamp = new Date().toISOString().replace(/[-:T.Z]/g, "").slice(0, 14);
  const table = `dajem_recovery_${stamp}_${randomBytes(3).toString("hex")}`;
  const sql = `USE \`u999427255_dajemstage\`;\nCREATE TABLE \`${table}\` (state_key VARCHAR(191) NOT NULL PRIMARY KEY, value LONGTEXT NOT NULL, revision BIGINT UNSIGNED NOT NULL DEFAULT 0, updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;\nINSERT INTO \`${table}\` (state_key, value, revision) VALUES ('platform', CONVERT(0x${stateHex} USING utf8mb4), 0);\nSELECT state_key, SHA2(value, 256) AS state_sha256, JSON_LENGTH(JSON_EXTRACT(value, '$.users')) AS users, JSON_LENGTH(JSON_EXTRACT(value, '$.orders')) AS orders FROM \`${table}\`;\n`;
  return { table, sql, stateSha256, users: data.state.users.length, orders: data.state.orders.length };
}

async function main() {
  const input = process.argv[2];
  if (!input) throw new Error("Provide the encrypted backup file path.");
  const rawBackup = await readFile(input, "utf8");
  if (Buffer.byteLength(rawBackup) > 32 * 1024 * 1024) throw new Error("Backup file is too large.");
  const backup = JSON.parse(rawBackup);
  if (backup.format !== "dajem-encrypted-backup" || backup.version !== 1 || backup.cipher !== "aes-256-gcm" || backup.kdf !== "scrypt") throw new Error("Unsupported backup format.");
  const passphrase = await readPassphrase();
  const key = scryptSync(passphrase, Buffer.from(backup.salt, "base64"), 32);
  let data;
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(backup.iv, "base64"));
    decipher.setAuthTag(Buffer.from(backup.tag, "base64"));
    data = JSON.parse(Buffer.concat([decipher.update(Buffer.from(backup.ciphertext, "base64")), decipher.final()]).toString("utf8"));
  } catch {
    throw new Error("This passphrase does not unlock daily.encrypted.json. Use the exact DAJEM_AUTOMATED_BACKUP_PASSPHRASE value; do not use a manual admin-download passphrase.");
  } finally {
    key.fill(0);
  }
  const { table, sql, stateSha256, users, orders } = buildStagingImport(data);
  const directory = await mkdtemp(path.join(tmpdir(), "dajem-staging-recovery-"));
  const output = path.join(directory, "staging-import.sql");
  await writeFile(output, sql, { mode: 0o600, flag: "wx" });
  console.log(`Target database: u999427255_dajemstage; new table: ${table}`);
  console.log(`Expected records: ${users} users, ${orders} orders; state SHA-256: ${stateSha256}`);
  console.log(`Private staging import ready: ${output}`);
  console.log("This file contains unencrypted customer data. Do not share it; remove it after import and verification.");
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`Recovery preparation failed: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { buildStagingImport };
