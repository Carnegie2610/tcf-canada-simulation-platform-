import { describe, expect, it } from "vitest";
import { formatDurationFr, shouldShowPrepNotice } from "@/lib/student/oralTiming";

describe("formatDurationFr", () => {
  it.each([
    [0, "0 s"],
    [30, "30 s"],
    [60, "1 min"],
    [90, "1 min 30 s"],
    [120, "2 min"],
    [330, "5 min 30 s"],
    [29.6, "30 s"],
    [-15, "0 s"],
    [Number.NaN, "0 s"],
    [Number.POSITIVE_INFINITY, "0 s"],
  ])("formats %s seconds as %s", (input, expected) => {
    expect(formatDurationFr(input)).toBe(expected);
  });

  it("does not show short prep times as minutes (old '30 min' bug)", () => {
    expect(formatDurationFr(30)).not.toContain("min");
  });
});

describe("shouldShowPrepNotice", () => {
  it("shows the notice for tâche 2 when it has prep time", () => {
    expect(shouldShowPrepNotice(2, 120)).toBe(true);
  });

  it("does not show the notice for tâches 1 and 3", () => {
    expect(shouldShowPrepNotice(1, 120)).toBe(false);
    expect(shouldShowPrepNotice(3, 120)).toBe(false);
  });

  it("does not show the notice when tâche 2 has no prep time", () => {
    expect(shouldShowPrepNotice(2, 0)).toBe(false);
  });
});
