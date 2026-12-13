// Unit tests for the pure logic of the schema-to-deployables pipeline (#6).
//
// These cover the seams that decide WHAT gets built and WHERE it lands — target
// parsing, triple→Go mapping, sidecar naming — without touching the filesystem
// or spawning compilers. Run: `node --test tooling/scripts/*.test.mjs`.

import { test } from "node:test";
import assert from "node:assert/strict";

import { parseTargets, goPairFor, sidecarName, TRIPLE_TO_GO } from "./lib.mjs";

test("parseTargets: no args and no env → empty (caller falls back to host)", () => {
  assert.deepEqual(parseTargets([], {}), []);
});

test("parseTargets: reads CLI args", () => {
  assert.deepEqual(parseTargets(["x86_64-apple-darwin"], {}), [
    "x86_64-apple-darwin",
  ]);
});

test("parseTargets: reads comma-separated POSVALE_TARGETS env", () => {
  assert.deepEqual(parseTargets([], { POSVALE_TARGETS: "a, b ,c" }), [
    "a",
    "b",
    "c",
  ]);
});

test("parseTargets: merges args + env and de-dupes, first-seen order", () => {
  assert.deepEqual(parseTargets(["a", "b"], { POSVALE_TARGETS: "b,c" }), [
    "a",
    "b",
    "c",
  ]);
});

test("parseTargets: trims whitespace and drops empties", () => {
  assert.deepEqual(parseTargets([" a ", ""], { POSVALE_TARGETS: " ,, b" }), [
    "a",
    "b",
  ]);
});

test("goPairFor: returns the GOOS/GOARCH pair for a known triple", () => {
  assert.deepEqual(goPairFor("aarch64-apple-darwin"), {
    GOOS: "darwin",
    GOARCH: "arm64",
  });
});

test("goPairFor: throws on an unknown triple, naming the supported set", () => {
  assert.throws(() => goPairFor("sparc-unknown-none"), /unknown target triple/);
});

test("sidecarName: appends .exe only for Windows targets", () => {
  assert.equal(
    sidecarName("x86_64-unknown-linux-gnu"),
    "server-x86_64-unknown-linux-gnu",
  );
  assert.equal(
    sidecarName("aarch64-apple-darwin"),
    "server-aarch64-apple-darwin",
  );
  assert.equal(
    sidecarName("x86_64-pc-windows-msvc"),
    "server-x86_64-pc-windows-msvc.exe",
  );
});

test("TRIPLE_TO_GO: every entry has a valid GOOS/GOARCH and a matching sidecar name", () => {
  const oses = new Set(["linux", "darwin", "windows"]);
  const arches = new Set(["amd64", "arm64"]);
  for (const [triple, { GOOS, GOARCH }] of Object.entries(TRIPLE_TO_GO)) {
    assert.ok(oses.has(GOOS), `${triple}: unexpected GOOS ${GOOS}`);
    assert.ok(arches.has(GOARCH), `${triple}: unexpected GOARCH ${GOARCH}`);
    // Windows triples (and only those) must carry the .exe extension.
    assert.equal(sidecarName(triple).endsWith(".exe"), GOOS === "windows");
  }
});
