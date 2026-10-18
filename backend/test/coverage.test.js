import { test } from "node:test";
import assert from "node:assert/strict";
import { runCoverageCheck } from "../src/agents/coverage.js";

const kneeMri = { family: "knee", benefit: "outpatient_imaging", procedureShort: "Knee MRI" };
const bypass = { family: "bariatric", benefit: "inpatient", procedureShort: "Gastric bypass" };
const note = (text) => [{ id: "d1", title: "Note", text }];
const run = (payer, coding, age, text = "Knee pain.", order = {}) => runCoverageCheck({ payer, patient: { age }, coding, order, documents: note(text) });

test("mock payers have no plan terms to check", () => {
  assert.equal(run("BlueRiver Health", kneeMri, 40), null);
});

test("every finding cites its insurer source", () => {
  const out = run("EFU Life (Mukammal Sehat)", kneeMri, 40);
  assert.ok(out.findings.length > 0);
  for (const f of out.findings) assert.ok(f.source);
});

test("a patient over the claim age limit fails the age rule", () => {
  const out = run("Adamjee Insurance (Health)", kneeMri, 63);
  assert.equal(out.status, "NOT_COVERED");
  assert.equal(out.findings.find((f) => f.rule === "Age limit").result, "FAIL");
  assert.ok(out.blocker);
});

test("Jubilee excludes obesity surgery", () => {
  const out = run("Jubilee Life (Royale Plan)", bypass, 40, "BMI 42.", { setting: "inpatient" });
  assert.equal(out.status, "NOT_COVERED");
  assert.ok(out.findings.some((f) => f.rule === "Plan exclusion" && f.result === "FAIL"));
});

test("a cancer mention makes coverage conditional where cancer is inadmissible", () => {
  const out = run("EFU Life (Mukammal Sehat)", kneeMri, 40, "History of breast cancer, treated 2019.");
  const flag = out.findings.find((f) => f.rule === "Inadmissible conditions");
  assert.equal(flag.result, "CONDITION");
  assert.match(flag.detail, /cancer/);
  assert.notEqual(out.status, "COVERED");
});

test("a plan without inadmissible conditions ignores a cancer mention", () => {
  const out = run("Jubilee Life (Royale Plan)", kneeMri, 40, "History of breast cancer, treated 2019.");
  assert.equal(out.findings.find((f) => f.rule === "Inadmissible conditions").result, "PASS");
});
