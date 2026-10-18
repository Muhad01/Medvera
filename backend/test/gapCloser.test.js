import { test } from "node:test";
import assert from "node:assert/strict";
import { runGapCloser } from "../src/agents/gapCloser.js";

const policy = {
  criteria: [
    { id: "PT", gapQuestion: "How many weeks of PT?", assignedRole: "physician", denialClass: "INSUFFICIENT_CONSERVATIVE_THERAPY" },
    { id: "XR", gapQuestion: "Is there a prior X-ray?", assignedRole: "coordinator", denialClass: "NO_PRIOR_IMAGING" },
  ],
};
const r = (criterionId, status, required = true) => ({ criterionId, status, required, text: criterionId, reasoning: `${criterionId} ${status}` });

test("opens one gap per unmet required criterion", () => {
  const gaps = runGapCloser({ policy, results: [r("PT", "MISSING"), r("XR", "UNCLEAR")] });
  assert.equal(gaps.length, 2);
  assert.equal(gaps[0].question, "How many weeks of PT?");
  assert.equal(gaps[0].assignedRole, "physician");
  assert.equal(gaps[1].finding, "UNCLEAR");
  assert.ok(gaps.every((g) => g.status === "OPEN" && g.wouldBeDenied));
});

test("skips met, optional and already-decided criteria", () => {
  const gaps = runGapCloser({ policy, results: [r("PT", "MET"), r("XR", "MISSING", false)] });
  assert.equal(gaps.length, 0);
  const decided = runGapCloser({ policy, results: [r("PT", "MISSING")], decisions: { PT: "na" } });
  assert.equal(decided.length, 0);
});

test("reuses an existing open gap instead of creating a duplicate", () => {
  const existing = { id: "G-old", criterionId: "PT", status: "OPEN" };
  const gaps = runGapCloser({ policy, results: [r("PT", "MISSING")], existingGaps: [existing] });
  assert.equal(gaps.length, 1);
  assert.equal(gaps[0], existing);
});

test("suggests pending documents on new gaps", () => {
  const pendingDocs = [{ id: "D9", title: "Outside PT notes", date: "2026-09-01", text: "ignored" }];
  const [gap] = runGapCloser({ policy, results: [r("PT", "MISSING")], pendingDocs });
  assert.deepEqual(gap.suggestedDocs, [{ id: "D9", title: "Outside PT notes", date: "2026-09-01" }]);
});
