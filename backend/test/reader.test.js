import { test } from "node:test";
import assert from "node:assert/strict";
import { patientNameOnDocument, namesMatch } from "../src/agents/reader.js";

test("patientNameOnDocument reads the name before the next column", () => {
  assert.equal(patientNameOnDocument("Patient: Maria Lopez   DOB: 03/14/1972"), "Maria Lopez");
  assert.equal(patientNameOnDocument("Patient Name: Muhammad Ali Khan DOB 01/01/1980"), "Muhammad Ali Khan");
  assert.equal(patientNameOnDocument("Patient's name - Sara O'Neil, MRN 4411"), "Sara O'Neil");
});

test("patientNameOnDocument returns null without a patient line", () => {
  assert.equal(patientNameOnDocument("Echocardiogram report. EF 55%."), null);
});

test("namesMatch compares name tokens and ignores titles", () => {
  assert.equal(namesMatch("Mr. Maria Lopez", "Maria Lopez"), true);
  assert.equal(namesMatch("John Smith", "Maria Lopez"), false);
  assert.equal(namesMatch(null, "Maria Lopez"), null);
  assert.equal(namesMatch("Dr", "Maria Lopez"), null);
});
