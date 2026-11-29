import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { canonicalizeLiftingPlotInput, NUAKH_COURT_CONFIG } from "../packages/ui/src/lib/lifting-estates.ts";

const estates = JSON.parse(readFileSync(new URL("../packages/ui/src/lib/lifting-estates.json", import.meta.url), "utf8"));

test("CLIC aliases resolve to the approved canonical reference", () => {
  for (const value of ["1a", " 1 A ", "Plot 1A", "PLOT NO. 1A", "01A", "1-A"]) {
    assert.equal(canonicalizeLiftingPlotInput("clic-estate", value), "1A");
  }
  assert.equal(canonicalizeLiftingPlotInput("clic-estate", "1/B"), "1B");
  assert.equal(canonicalizeLiftingPlotInput("clic-estate", "UT / 1"), "UT/1");
  assert.equal(canonicalizeLiftingPlotInput("clic-estate", "Plot C/S-1"), "C/S 1");
});

test("invalid CLIC aliases cannot silently resolve", () => {
  for (const value of ["1", "11", "A1", "1C"]) {
    assert.equal(canonicalizeLiftingPlotInput("clic-estate", value), "");
  }
  assert.equal(canonicalizeLiftingPlotInput("clic-estate", "19B"), "19B");
  assert.equal(canonicalizeLiftingPlotInput("another-estate", " A - 1 "), "A - 1");
});

test("Nuakh courts resolve bare numbers, prefixed inputs, OAG I aliases, and secondary plots", () => {
  assert.equal(canonicalizeLiftingPlotInput("nuakh-estate", "1", "adullam"), "A-1");
  assert.equal(canonicalizeLiftingPlotInput("nuakh-estate", "a 1", "adullam"), "A-1");
  assert.equal(canonicalizeLiftingPlotInput("nuakh-estate", "1592", "dajem"), "DAJ-1592");
  assert.equal(canonicalizeLiftingPlotInput("nuakh-estate", "DAJ1592", "dajem"), "DAJ-1592");
  assert.equal(canonicalizeLiftingPlotInput("nuakh-estate", "1051", "oag-i"), "OAG I-1051");
  assert.equal(canonicalizeLiftingPlotInput("nuakh-estate", "OAG1-1051", "oag-i"), "OAG I-1051");
  assert.equal(canonicalizeLiftingPlotInput("nuakh-estate", "os 14", "cannan"), "O/S 14");
  assert.equal(canonicalizeLiftingPlotInput("nuakh-estate", "ut 1", "adullam"), "UT/1");
  assert.equal(canonicalizeLiftingPlotInput("capitol-hills-villa-resort", "B1"), "B-1");
});

test("lifting catalogue includes all 6 approved estates and 13 Nuakh courts with URL-safe IDs", () => {
  assert.equal(estates.length, 6);
  for (const estate of estates) {
    assert.match(estate.id, /^[a-z0-9-]+$/, `Unsafe estate id: ${estate.id}`);
    assert.equal(estate.approved, true);
    assert.ok(estate.plots.length > 0);
  }
  const nuakh = estates.find((entry) => entry.id === "nuakh-estate");
  assert.ok(nuakh);
  assert.equal(nuakh.subEstates.length, NUAKH_COURT_CONFIG.length);
  assert.equal(nuakh.subEstates.length, 13);
});
