const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const test = require("node:test");
const { buildStagingImport } = require("./prepare-staging-recovery.cjs");

test("staging import creates an isolated table and an integrity query", () => {
  const state = { users: [{ id: "DAJ-TEST", name: "A\u00edda" }], orders: [{ id: "ORDER-1" }] };
  const result = buildStagingImport({ format: "dajem-platform-state", version: 2, state, files: [] });

  assert.match(result.table, /^dajem_recovery_\d{14}_[a-f0-9]{6}$/);
  assert.match(result.sql, /^USE `u999427255_dajemstage`;/);
  assert.ok(result.sql.includes(`CREATE TABLE \`${result.table}\``));
  assert.ok(result.sql.includes(`FROM \`${result.table}\``));
  assert.ok(result.sql.includes(Buffer.from(JSON.stringify(state)).toString("hex")));
  assert.doesNotMatch(result.sql, /\b(?:DROP|UPDATE|DELETE|REPLACE)\b/i);
  assert.equal(result.stateSha256, createHash("sha256").update(JSON.stringify(state)).digest("hex"));
  assert.equal(result.users, 1);
  assert.equal(result.orders, 1);
});

test("staging import refuses uploaded files it cannot restore", () => {
  assert.throws(() => buildStagingImport({
    format: "dajem-platform-state",
    version: 2,
    state: { users: [], orders: [] },
    files: [{ bucket: "dajem-documents", path: "test.pdf", data: "AA==" }],
  }), /cannot restore uploaded files/);
});

test("staging import rejects incomplete records", () => {
  assert.throws(() => buildStagingImport({
    format: "dajem-platform-state",
    version: 2,
    state: { users: [] },
    files: [],
  }), /Invalid or unsupported backup contents/);
});
