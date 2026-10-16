import { test } from "node:test";
import assert from "node:assert/strict";
import { splitSentences, findQuote, validateQuote, resolveQuote, isNegated, extractWeeks, maskName, hashString, mulberry32 } from "../src/utils/text.js";

test("splitSentences keeps decimals inside one sentence and reports offsets", () => {
  const text = "BMI 38.5 today. Hemoglobin 13.8 g/dL is normal.";
  const s = splitSentences(text);
  assert.equal(s.length, 2);
  assert.equal(s[0].text, "BMI 38.5 today.");
  assert.equal(s[1].text, "Hemoglobin 13.8 g/dL is normal.");
  for (const x of s) assert.equal(text.slice(x.start, x.end), x.text);
});

test("splitSentences drops fragments shorter than 4 characters", () => {
  assert.deepEqual(splitSentences("Ok.\nA longer line here.").map((x) => x.text), ["A longer line here."]);
});

test("findQuote matches exactly, then ignoring case and whitespace", () => {
  const doc = "Patient completed   8 weeks of\nphysical therapy.";
  assert.deepEqual(findQuote(doc, "8 weeks of"), { start: 20, end: 30, quote: "8 weeks of" });
  const loose = findQuote(doc, "completed 8 WEEKS of physical therapy");
  assert.ok(loose);
  assert.equal(doc.slice(loose.start, loose.end), loose.quote);
  assert.equal(loose.quote, "completed   8 weeks of\nphysical therapy");
});

test("findQuote rejects short or missing quotes", () => {
  assert.equal(findQuote("some chart text", "short"), null);
  assert.equal(findQuote("some chart text", ""), null);
  assert.equal(findQuote("", "long enough quote"), null);
  assert.equal(findQuote("some chart text", "not in the chart at all"), null);
});

test("validateQuote prefers the named document but searches all", () => {
  const docs = [
    { id: "a", title: "A", text: "Knee pain for six weeks." },
    { id: "b", title: "B", text: "X-ray shows mild degenerative change." },
  ];
  assert.equal(validateQuote(docs, "a", "mild degenerative change").docId, "b");
  assert.equal(validateQuote(docs, null, "Knee pain for six").docId, "a");
  assert.equal(validateQuote(docs, "a", "invented finding text"), null);
});

test("resolveQuote maps a paraphrase to the verbatim chart sentence", () => {
  const docs = [{ id: "d1", title: "Note", text: "Intro line here. Patient attended physical therapy for eight weeks without relief." }];
  const r = resolveQuote(docs, "d1", "patient physical therapy eight weeks relief");
  assert.equal(r.fuzzy, true);
  assert.equal(r.quote, "Patient attended physical therapy for eight weeks without relief.");
  assert.equal(resolveQuote(docs, "d1", "cardiology referral echo"), null);
});

test("isNegated detects negation shortly before the keyword", () => {
  const neg = "Patient has not attended PT.";
  assert.equal(isNegated(neg, neg.indexOf("PT")), true);
  const denies = "Denies prior imaging.";
  assert.equal(isNegated(denies, denies.indexOf("imaging")), true);
  const pos = "No improvement after 6 weeks of PT.";
  assert.equal(isNegated(pos, pos.indexOf("PT")), false);
});

test("extractWeeks returns the largest duration in weeks", () => {
  assert.equal(extractWeeks("8 weeks of PT"), 8);
  assert.equal(extractWeeks("three months of therapy"), 12);
  assert.equal(extractWeeks("a 6-week course, then 2 months more"), 8);
  assert.equal(extractWeeks("no duration stated"), 0);
});

test("maskName keeps the first letter of each part", () => {
  assert.equal(maskName("Maria Lopez"), "M**** L****");
  assert.equal(maskName("Al"), "A**");
  assert.equal(maskName(), "");
});

test("hashString and mulberry32 are deterministic", () => {
  assert.equal(hashString("abc"), hashString("abc"));
  assert.notEqual(hashString("abc"), hashString("abd"));
  const a = mulberry32(42);
  const b = mulberry32(42);
  const xs = [a(), a(), a()];
  assert.deepEqual(xs, [b(), b(), b()]);
  for (const x of xs) assert.ok(x >= 0 && x < 1);
});
