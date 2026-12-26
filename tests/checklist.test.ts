import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  deriveInspectionOutcome,
  deriveRecordStateFromOutcome,
  INSPECTION_CHECKLIST_V1,
} from "../lib/checklist";

describe("ReCheck inspection checklist derivation", () => {
  it("contains structured smartphone inspection categories", () => {
    assert.ok(INSPECTION_CHECKLIST_V1.length >= 6);
  });

  it("derives VERIFIED only when all tested checks pass with no NOT_TESTED or ISSUE_FOUND", () => {
    assert.equal(
      deriveInspectionOutcome(["PASS", "PASS", "NOT_APPLICABLE"]),
      "VERIFIED"
    );
    assert.equal(deriveRecordStateFromOutcome("VERIFIED"), "VERIFIED");
  });

  it("derives PARTIALLY_VERIFIED when any check is NOT_TESTED", () => {
    assert.equal(
      deriveInspectionOutcome(["PASS", "NOT_TESTED", "PASS"]),
      "PARTIALLY_VERIFIED"
    );
    assert.equal(
      deriveRecordStateFromOutcome("PARTIALLY_VERIFIED"),
      "PARTIALLY_VERIFIED"
    );
  });

  it("derives ISSUES_FOUND when any check reports ISSUE_FOUND", () => {
    assert.equal(
      deriveInspectionOutcome(["PASS", "ISSUE_FOUND", "NOT_TESTED"]),
      "ISSUES_FOUND"
    );
    assert.equal(
      deriveRecordStateFromOutcome("ISSUES_FOUND"),
      "PARTIALLY_VERIFIED"
    );
  });
});
