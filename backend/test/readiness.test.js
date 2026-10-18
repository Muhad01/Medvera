import { test } from "node:test";
import assert from "node:assert/strict";
import { readinessScore } from "../src/agents/readiness.js";

const policy = { criteria: [{ id: "C1", fixHint: "Attach PT notes" }, { id: "C2" }, { id: "C3" }] };
const r = (criterionId, status, required = true) => ({ criterionId, status, required, text: `Criterion ${criterionId}` });

test("all criteria met scores 100 and is READY", () => {
  const out = readinessScore([r("C1", "MET"), r("C2", "MET"), r("C3", "MET", false)], policy);
  assert.equal(out.score, 100);
  assert.equal(out.level, "READY");
  assert.deepEqual(out.fixes, []);
});

test("UNCLEAR earns half its weight and blocks READY when required", () => {
  // earned = 2 + 1 + 1 = 4 of 5 -> 80
  const out = readinessScore([r("C1", "MET"), r("C2", "UNCLEAR"), r("C3", "MET", false)], policy);
  assert.equal(out.score, 80);
  assert.equal(out.level, "NEEDS_WORK");
  assert.equal(out.fixes[0].points, 1);
});

test("a missing required criterion caps the score at 60", () => {
  // 4 required met + 1 missing: raw = 8/10 = 80, capped to 60
  const results = [r("C1", "MISSING"), r("A", "MET"), r("B", "MET"), r("C", "MET"), r("D", "MET")];
  const out = readinessScore(results, policy);
  assert.equal(out.rawScore, 80);
  assert.equal(out.score, 60);
  assert.equal(out.capped, true);
  assert.match(out.capReason, /Capped at 60/);
  assert.equal(out.fixes[0].fix, "Attach PT notes");
});

test("NOT_APPLICABLE criteria are excluded", () => {
  const out = readinessScore([r("C1", "MET"), r("C2", "NOT_APPLICABLE")], policy);
  assert.equal(out.total, 2);
  assert.equal(out.score, 100);
});

test("a fix falls back to the criterion text when the policy has no hint", () => {
  const out = readinessScore([r("C9", "MISSING", false)], policy);
  assert.equal(out.fixes[0].fix, "Document: Criterion C9");
});

test("a NOT_COVERED benefit caps the score at 40 unless overridden", () => {
  const coverage = { status: "NOT_COVERED", plan: "Plan X", blocker: { rule: "Outpatient MRI" }, override: null };
  const results = [r("C1", "MET"), r("C2", "MET")];
  const out = readinessScore(results, policy, { coverage });
  assert.equal(out.score, 40);
  assert.equal(out.level, "NOT_READY");
  assert.equal(out.fixes[0].criterionId, "COVERAGE");
  const overridden = readinessScore(results, policy, { coverage, decisions: { COVERAGE: "na" } });
  assert.equal(overridden.score, 100);
});

test("a CONDITIONAL benefit adds a non-blocking coverage note", () => {
  const coverage = { status: "CONDITIONAL", plan: "Plan Y", findings: [{ result: "CONDITION", detail: "Confirm unrelated to cancer." }] };
  const out = readinessScore([r("C1", "MET")], policy, { coverage });
  assert.equal(out.score, 100);
  assert.equal(out.fixes[0].status, "CONDITIONAL");
  assert.match(out.fixes[0].fix, /Confirm unrelated to cancer/);
});

test("an empty result list scores 100", () => {
  assert.equal(readinessScore([], policy).score, 100);
});
