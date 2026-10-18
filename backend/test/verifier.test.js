import { test } from "node:test";
import assert from "node:assert/strict";
import { programmaticChecks } from "../src/agents/verifier.js";

const base = (name, docText, letter = `${name} M-1`) => ({
  packet: { letter, citations: [], criteriaCitations: {} },
  documents: [{ id: "d1", title: "Note", text: docText }],
  results: [],
  coding: { icd10: [{ code: "M17.11" }], family: "knee", memberId: "M-1", cpt: "73721", procedureShort: "Knee MRI" },
  patient: { name },
});
const identity = (out) => out.issues.filter((i) => i.type === "IDENTITY_MISMATCH").map((i) => i.message);

test("a three-word patient name matches its own documents", () => {
  const out = programmaticChecks(base("Muhammad Ali Khan", "Patient: Muhammad Ali Khan   DOB: 01/01/1980\nKnee pain."));
  assert.deepEqual(identity(out), []);
});

test("a similar but different name is still flagged", () => {
  const out = programmaticChecks(base("Kamran Ali", "Patient: Kamran Alvi   Therapist: J. Doe\nPT note."));
  assert.deepEqual(identity(out), ['Document "Note" names a different patient (Kamran Alvi).']);
});

test("name comparison ignores case", () => {
  const out = programmaticChecks(base("Maria Lopez", "Patient: MARIA lopez   DOB: 03/14/1972"));
  assert.deepEqual(identity(out), []);
});

test("a letter missing the patient name or member ID is flagged", () => {
  const out = programmaticChecks(base("Maria Lopez", "Knee pain.", "Letter with no identifiers"));
  assert.equal(identity(out).length, 2);
});

test("citation markers without a source are invalid", () => {
  const out = programmaticChecks(base("Maria Lopez", "Knee pain.", "Maria Lopez M-1\n## Findings\nPain for 8 weeks [3]"));
  assert.ok(out.issues.some((i) => i.type === "CITATION_INVALID" && i.n === 3));
});

test("a code outside the procedure family is a coding problem", () => {
  const ctx = base("Maria Lopez", "Knee pain.");
  ctx.coding = { ...ctx.coding, icd10: [{ code: "M54.16" }] };
  const out = programmaticChecks(ctx);
  assert.equal(out.checks.find((c) => c.id === "codes").pass, false);
});

test("uncited claims are found in a letter without section headings", () => {
  const letter = "**Patient:** Maria Lopez | Member ID M-1\n**Diagnoses:** M25.561 Pain in right knee\nPatient failed 8 weeks of physical therapy.\nSincerely";
  const out = programmaticChecks(base("Maria Lopez", "Knee pain.", letter));
  const uncited = out.issues.filter((i) => i.type === "UNCITED_CLAIM");
  assert.deepEqual(uncited.map((i) => i.line), ["Patient failed 8 weeks of physical therapy."]);
});
