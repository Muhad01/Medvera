import { test } from "node:test";
import assert from "node:assert/strict";
import { decide, denialLetter } from "../src/agents/payerMock.js";
import { hashString } from "../src/utils/text.js";

const policy = (payer = "BlueRiver Health") => ({
  id: "POL-1",
  payer,
  criteria: [
    { id: "PT", required: true, ref: "3.2", text: "6 weeks of PT", denialClass: "INSUFFICIENT_CONSERVATIVE_THERAPY" },
    { id: "XR", required: true, ref: "3.3", text: "Prior X-ray", denialClass: "NO_PRIOR_IMAGING" },
    { id: "OPT", required: false, ref: "4.1", text: "Optional note", denialClass: "MISSING_CLINICAL_DOCUMENTATION" },
  ],
});
const allMet = [
  { criterionId: "PT", status: "MET" },
  { criterionId: "XR", status: "NOT_APPLICABLE" },
];

// Case ids that do and do not trigger Northstar's arbitrary denial (hash % 4 === 0).
const ids = Array.from({ length: 50 }, (_, i) => `C-${2000 + i}`);
const arbitraryId = ids.find((id) => hashString(id) % 4 === 0);
const fairId = ids.find((id) => hashString(id) % 4 !== 0);

test("approves when every required criterion is met or not applicable", () => {
  const out = decide({ caseObj: { id: fairId }, policy: policy(), results: allMet });
  assert.equal(out.decision, "APPROVED");
  assert.match(out.reference, /^BLUERIVER-\d{6}$/);
});

test("denies on the first unmet required criterion and lists all of them", () => {
  const out = decide({ caseObj: { id: fairId }, policy: policy(), results: [{ criterionId: "PT", status: "UNCLEAR" }] });
  assert.equal(out.decision, "DENIED");
  assert.equal(out.reasonClass, "INSUFFICIENT_CONSERVATIVE_THERAPY");
  assert.deepEqual(out.unmetCriteria, ["PT", "XR"]);
  assert.match(out.reasonText, /§3\.2/);
});

test("denies a non-covered benefit before clinical review unless overridden", () => {
  const coverage = { status: "NOT_COVERED", plan: "Plan X", blocker: { rule: "Age limit", detail: "Over 60." } };
  const out = decide({ caseObj: { id: fairId, coverage }, policy: policy(), results: allMet });
  assert.equal(out.reasonClass, "NOT_A_COVERED_BENEFIT");
  const overridden = decide({ caseObj: { id: fairId, coverage, decisions: { COVERAGE: "na" } }, policy: policy(), results: allMet });
  assert.equal(overridden.decision, "APPROVED");
});

test("Northstar sometimes denies a complete request, but not on appeal", () => {
  const first = decide({ caseObj: { id: arbitraryId }, policy: policy("Northstar Insurance"), results: allMet });
  assert.equal(first.reasonClass, "NOT_MEDICALLY_NECESSARY");
  const appeal = decide({ caseObj: { id: arbitraryId }, policy: policy("Northstar Insurance"), results: allMet, isAppeal: true });
  assert.equal(appeal.decision, "APPROVED");
  assert.notEqual(appeal.reference, first.reference);
});

test("the same case always gets the same reference", () => {
  const a = decide({ caseObj: { id: fairId }, policy: policy(), results: allMet });
  const b = decide({ caseObj: { id: fairId }, policy: policy(), results: allMet });
  assert.equal(a.reference, b.reference);
});

test("the denial letter names the member, service and reason", () => {
  const decision = decide({ caseObj: { id: fairId }, policy: policy(), results: [] });
  const letter = denialLetter({ patient: { name: "Maria Lopez" }, policy: policy(), decision, coding: { memberId: "M-1", procedure: "Knee MRI", cpt: "73721" } });
  assert.match(letter, /Member: Maria Lopez/);
  assert.match(letter, /CPT 73721/);
  assert.match(letter, new RegExp(decision.reference));
  assert.match(letter, /within 60 days/);
});
