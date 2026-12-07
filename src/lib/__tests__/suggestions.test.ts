import { describe, expect, it } from "vitest";
import {
  SUGGESTION_CATEGORIES,
  SUGGESTION_CATEGORY_LABEL,
  SUGGESTION_LIMITS,
  SUGGESTION_STATUSES,
  SUGGESTION_STATUS_LABEL,
  SUGGESTION_STATUS_LABEL_STUDENT,
  SuggestionCreateSchema,
  SuggestionListQuerySchema,
  SuggestionUpdateSchema,
  buildSuggestionUpdate,
  checkSuggestionQuota,
  isRateLimitDbError,
  suggestionWindowStart,
} from "../suggestions";

describe("SuggestionCreateSchema", () => {
  it("accepts a valid suggestion and trims the message", () => {
    const parsed = SuggestionCreateSchema.parse({
      category: "correction_ia",
      message: "   La correction IA pourrait citer mes phrases.   ",
      rating: 4,
    });
    expect(parsed.message).toBe("La correction IA pourrait citer mes phrases.");
    expect(parsed.rating).toBe(4);
  });

  it("makes the rating optional or null", () => {
    expect(SuggestionCreateSchema.safeParse({ category: "autre", message: "Dix caractères ok" }).success).toBe(true);
    expect(
      SuggestionCreateSchema.safeParse({ category: "autre", message: "Dix caractères ok", rating: null }).success
    ).toBe(true);
  });

  it.each([
    ["unknown category", { category: "spam", message: "Un message assez long" }],
    ["too short after trim", { category: "autre", message: "   court    " }],
    ["too long", { category: "autre", message: "x".repeat(SUGGESTION_LIMITS.messageMax + 1) }],
    ["rating 0", { category: "autre", message: "Un message assez long", rating: 0 }],
    ["rating 6", { category: "autre", message: "Un message assez long", rating: 6 }],
    ["rating decimal", { category: "autre", message: "Un message assez long", rating: 3.5 }],
    ["message not a string", { category: "autre", message: 12345678901 }],
    ["missing category", { message: "Un message assez long" }],
  ])("rejects %s", (_label, body) => {
    expect(SuggestionCreateSchema.safeParse(body).success).toBe(false);
  });

  it("accepts exactly the min and max lengths", () => {
    expect(
      SuggestionCreateSchema.safeParse({ category: "autre", message: "x".repeat(SUGGESTION_LIMITS.messageMin) }).success
    ).toBe(true);
    expect(
      SuggestionCreateSchema.safeParse({ category: "autre", message: "x".repeat(SUGGESTION_LIMITS.messageMax) }).success
    ).toBe(true);
  });

  it("ignores client-sent admin fields", () => {
    const parsed = SuggestionCreateSchema.parse({
      category: "autre",
      message: "Un message assez long",
      status: "done",
      admin_note: "hack",
      user_id: "someone-else",
    });
    expect(parsed).toEqual({ category: "autre", message: "Un message assez long" });
  });
});

describe("SuggestionUpdateSchema / buildSuggestionUpdate", () => {
  it("requires at least one field", () => {
    expect(SuggestionUpdateSchema.safeParse({}).success).toBe(false);
    expect(SuggestionUpdateSchema.safeParse({ status: "planned" }).success).toBe(true);
    expect(SuggestionUpdateSchema.safeParse({ admin_note: null }).success).toBe(true);
  });

  it("rejects an unknown status or an oversized note", () => {
    expect(SuggestionUpdateSchema.safeParse({ status: "archived" }).success).toBe(false);
    expect(SuggestionUpdateSchema.safeParse({ admin_note: "x".repeat(SUGGESTION_LIMITS.noteMax + 1) }).success).toBe(
      false
    );
  });

  it("records the reviewer when triaged and clears it when back to new", () => {
    expect(buildSuggestionUpdate({ status: "planned" }, "admin-1")).toEqual({
      status: "planned",
      reviewed_by: "admin-1",
    });
    expect(buildSuggestionUpdate({ status: "new" }, "admin-1")).toEqual({ status: "new", reviewed_by: null });
  });

  it("trims the note and turns blank into null", () => {
    expect(buildSuggestionUpdate({ admin_note: "  à voir  " }, "a")).toEqual({ admin_note: "à voir" });
    expect(buildSuggestionUpdate({ admin_note: "   " }, "a")).toEqual({ admin_note: null });
    expect(buildSuggestionUpdate({ admin_note: null }, "a")).toEqual({ admin_note: null });
  });
});

describe("SuggestionListQuerySchema", () => {
  it("coerces paging and applies defaults", () => {
    expect(SuggestionListQuerySchema.parse({})).toEqual({ page: 1, pageSize: 25 });
    expect(SuggestionListQuerySchema.parse({ page: "3", pageSize: "10", status: "new" })).toEqual({
      page: 3,
      pageSize: 10,
      status: "new",
    });
  });

  it("rejects bad filters", () => {
    expect(SuggestionListQuerySchema.safeParse({ status: "bogus" }).success).toBe(false);
    expect(SuggestionListQuerySchema.safeParse({ pageSize: "500" }).success).toBe(false);
    expect(SuggestionListQuerySchema.safeParse({ page: "0" }).success).toBe(false);
  });
});

describe("daily limit", () => {
  it("allows up to the limit and reports what's left", () => {
    expect(checkSuggestionQuota(0)).toEqual({ allowed: true, remaining: SUGGESTION_LIMITS.perDay });
    expect(checkSuggestionQuota(SUGGESTION_LIMITS.perDay - 1)).toEqual({ allowed: true, remaining: 1 });
    expect(checkSuggestionQuota(SUGGESTION_LIMITS.perDay)).toEqual({ allowed: false, remaining: 0 });
    expect(checkSuggestionQuota(SUGGESTION_LIMITS.perDay + 3)).toEqual({ allowed: false, remaining: 0 });
  });

  it("fails closed on a nonsense count", () => {
    expect(checkSuggestionQuota(Number.NaN).allowed).toBe(false);
    expect(checkSuggestionQuota(-2)).toEqual({ allowed: true, remaining: SUGGESTION_LIMITS.perDay });
  });

  it("uses a rolling 24 h window", () => {
    const now = new Date("2026-12-07T12:00:00Z");
    expect(suggestionWindowStart(now).toISOString()).toBe("2026-12-06T12:00:00.000Z");
  });

  it("matches the DB trigger's limit of 5", () => {
    expect(SUGGESTION_LIMITS.perDay).toBe(5);
  });

  it("recognises the trigger's error", () => {
    expect(isRateLimitDbError({ message: "suggestion_rate_limited" })).toBe(true);
    expect(isRateLimitDbError({ message: "duplicate key" })).toBe(false);
    expect(isRateLimitDbError(null)).toBe(false);
  });
});

describe("labels", () => {
  it("has a French label for every status and category", () => {
    for (const s of SUGGESTION_STATUSES) {
      expect(SUGGESTION_STATUS_LABEL[s]).toBeTruthy();
      expect(SUGGESTION_STATUS_LABEL_STUDENT[s]).toBeTruthy();
    }
    for (const c of SUGGESTION_CATEGORIES) expect(SUGGESTION_CATEGORY_LABEL[c]).toBeTruthy();
  });

  it("uses the agreed admin wording", () => {
    expect(SUGGESTION_STATUS_LABEL).toEqual({
      new: "Nouvelle",
      reviewed: "Lue",
      planned: "Prévue",
      done: "Réalisée",
      declined: "Non retenue",
    });
  });
});
