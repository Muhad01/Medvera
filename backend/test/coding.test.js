import { test } from "node:test";
import assert from "node:assert/strict";
import { runCoding } from "../src/agents/coding.js";

const patient = { payer: "BlueRiver Health", planId: "BR-1", memberId: "M-1" };
const doc = (text) => [{ id: "d1", title: "Clinic note", text }];

test("codes a knee MRI from the assessment sentence", () => {
  const out = runCoding({ order: { cpt: "73721", reason: "Knee pain" }, patient, documents: doc("History of injury. Assessment: right knee medial meniscal tear with mechanical symptoms.") });
  assert.equal(out.cpt, "73721");
  assert.equal(out.family, "knee");
  assert.equal(out.icd10[0].code, "M23.91");
  assert.equal(out.payer, "BlueRiver Health");
  assert.equal(out.needsConfirmation, false);
});

test("does not code a suspected diagnosis", () => {
  const out = runCoding({ order: { cpt: "73721" }, patient, documents: doc("Assessment: suspected right knee osteoarthritis.") });
  assert.ok(!out.icd10.some((c) => c.code === "M17.11"));
});

test("only uses codes linked to the procedure family", () => {
  const out = runCoding({ order: { cpt: "72148" }, patient, documents: doc("Assessment: right knee osteoarthritis. Lumbar radiculopathy.") });
  assert.deepEqual(out.icd10.map((c) => c.code), ["M54.16"]);
});

test("asks for confirmation when no code can be supported", () => {
  const out = runCoding({ order: { cpt: "72148" }, patient, documents: doc("Patient seen today for follow-up.") });
  assert.equal(out.icd10.length, 0);
  assert.equal(out.needsConfirmation, true);
});

test("a typed procedure name becomes a custom general procedure", () => {
  const out = runCoding({ order: { cpt: "CUSTOM", procedureName: "Tonsillectomy", setting: "day_care" }, patient, documents: doc("Recurrent tonsillitis.") });
  assert.equal(out.custom, true);
  assert.equal(out.family, "general");
  assert.equal(out.benefit, "day_care");
  assert.equal(out.procedure, "Tonsillectomy");
});

test("returns at most three codes, specific ones first", () => {
  const out = runCoding({
    order: { cpt: "73721" },
    patient,
    documents: doc("Assessment: right knee pain. Right knee osteoarthritis. Right knee meniscal tear. Left knee pain."),
  });
  assert.ok(out.icd10.length <= 3);
  const firstGeneric = out.icd10.findIndex((c) => !c.specific);
  if (firstGeneric !== -1) assert.ok(out.icd10.slice(firstGeneric).every((c) => !c.specific));
});
