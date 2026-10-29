import { test } from "node:test";
import assert from "node:assert/strict";
import { FEATURES, auc, featuresFromCase, generateHistory, trainModel, predict } from "../src/agents/denialPredictor.js";

const history = generateHistory(600, 42);
const model = trainModel(history);

const strong = { all_met: 1, met_ratio: 1, missing_required: 0, unclear: 0, verifier_pass: 1, dx_specific: 1, payer_northstar: 0, payer_blueriver: 0, lumbar: 0, evidence_docs: 1 };
const weak = { all_met: 0, met_ratio: 0.33, missing_required: 2, unclear: 1, verifier_pass: 0, dx_specific: 0, payer_northstar: 1, payer_blueriver: 0, lumbar: 1, evidence_docs: 0.5 };

test("synthetic history is reproducible for a seed", () => {
  const again = generateHistory(600, 42);
  assert.deepEqual(
    again.map((h) => [h.payer, h.decision, h.features]),
    history.map((h) => [h.payer, h.decision, h.features]),
  );
  assert.ok(history.some((h) => h.decision === "APPROVED"));
  assert.ok(history.some((h) => h.decision === "DENIED" && h.denialReason));
});

test("the trained model separates approvals from denials", () => {
  assert.equal(model.trainedOn, 480);
  assert.equal(model.testedOn, 120);
  assert.ok(model.auc > 0.7, `AUC ${model.auc}`);
  assert.equal(Object.keys(model.weights).length, FEATURES.length);
  assert.equal(model.calibration.reduce((s, b) => s + b.n, 0), 120);
});

test("a fully documented case is lower risk than a weak one", () => {
  const good = predict(model, strong);
  const bad = predict(model, weak);
  assert.ok(good.probability > bad.probability);
  assert.equal(bad.riskLevel, "HIGH");
  assert.ok(bad.topRisks.length > 0 && bad.topRisks.length <= 3);
  assert.ok(bad.topRisks.every((r) => r.impact < 0 && r.fix));
});

test("contributions are sorted by absolute size", () => {
  const { contributions } = predict(model, weak);
  for (let i = 1; i < contributions.length; i++) assert.ok(Math.abs(contributions[i - 1].contribution) >= Math.abs(contributions[i].contribution));
});

test("featuresFromCase derives features from matcher, verifier and coding output", () => {
  const results = [
    { required: true, status: "MET" },
    { required: true, status: "MISSING" },
    { required: false, status: "UNCLEAR" },
    { required: true, status: "NOT_APPLICABLE" },
  ];
  const f = featuresFromCase({
    results,
    verifier: { status: "PASS" },
    coding: { icd10: [{ specific: true }], payer: "Northstar Insurance", cpt: "72148" },
    packet: { citations: [{ docId: "a" }, { docId: "a" }] },
  });
  assert.deepEqual(f, { all_met: 0, met_ratio: 0.5, missing_required: 1, unclear: 1, verifier_pass: 1, dx_specific: 1, payer_northstar: 1, payer_blueriver: 0, lumbar: 1, evidence_docs: 0.5 });
});

test("featuresFromCase treats no required criteria as all met", () => {
  const f = featuresFromCase({ results: [], verifier: null, coding: { icd10: [], payer: "Medicare", cpt: "73721" }, packet: null });
  assert.equal(f.all_met, 1);
  assert.equal(f.met_ratio, 1);
  assert.equal(f.verifier_pass, 0);
  assert.equal(f.evidence_docs, 0);
});

test("auc gives tied scores half credit regardless of row order", () => {
  assert.equal(auc([0.5, 0.5], [1, 0]), 0.5);
  assert.equal(auc([0.5, 0.5], [0, 1]), 0.5);
  assert.equal(auc([0.1, 0.9], [0, 1]), 1);
  assert.equal(auc([0.9, 0.1], [0, 1]), 0);
  assert.equal(auc([0.3, 0.3], [1, 1]), 0.5);
});
