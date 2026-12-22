import { describe, it, expect } from "vitest";
import {
  computeOutstanding,
  describeOutstandingPeriod,
  formatFcfa,
  isEoCommissionPlan,
  mapSettleError,
  SettleCommissionsSchema,
  toPayoutHistoryRows,
  toPayoutPaymentRows,
  canRespondToPayout,
  computeReceiptSummary,
  mapReceiptError,
  PayoutReceiptSchema,
  toReceiptSummaryRows,
  type PayoutPaymentRow,
} from "@/lib/admin/payouts";
import { DEVELOPER_PAYOUT_EMAIL } from "@/lib/constants/payouts";

const ID = {
  a: "0b6f3a52-2a8e-4d47-9f5e-7d2f7c1a0001",
  b: "0b6f3a52-2a8e-4d47-9f5e-7d2f7c1a0002",
  c: "0b6f3a52-2a8e-4d47-9f5e-7d2f7c1a0003",
  d: "0b6f3a52-2a8e-4d47-9f5e-7d2f7c1a0004",
  payout: "9a1c0c33-5b7e-4c1f-8f6a-2e9d4b3c0001",
};

function row(overrides: Partial<PayoutPaymentRow>): PayoutPaymentRow {
  return {
    id: ID.a,
    plan: "PLAN_5000",
    commission: 1750,
    payment_status: "confirmed",
    payout_id: null,
    created_at: "2026-12-01T10:00:00.000Z",
    ...overrides,
  };
}

const spaces = (s: string) => s.replace(/\s/g, " ");

describe("isEoCommissionPlan", () => {
  it("treats only PLAN_EO_* as EO; EE and legacy Mix plans count as EE", () => {
    expect(isEoCommissionPlan("PLAN_EO_5000")).toBe(true);
    expect(isEoCommissionPlan("PLAN_5000")).toBe(false);
    expect(isEoCommissionPlan("PLAN_MIX_10000")).toBe(false);
    expect(isEoCommissionPlan("UNKNOWN_PLAN")).toBe(false);
  });
});

describe("computeOutstanding", () => {
  it("returns zeros when there is nothing to settle", () => {
    expect(computeOutstanding([])).toEqual({
      eoAmount: 0,
      eeAmount: 0,
      total: 0,
      paymentCount: 0,
      paymentIds: [],
      oldestUnsettledAt: null,
    });
  });

  it("sums EO-only payments into eoAmount", () => {
    const out = computeOutstanding([
      row({ id: ID.a, plan: "PLAN_EO_2000", commission: 600 }),
      row({ id: ID.b, plan: "PLAN_EO_10000", commission: 3000 }),
    ]);
    expect(out).toMatchObject({ eoAmount: 3600, eeAmount: 0, total: 3600, paymentCount: 2 });
  });

  it("sums EE-only payments into eeAmount", () => {
    const out = computeOutstanding([
      row({ id: ID.a, plan: "PLAN_5000", commission: 1750 }),
      row({ id: ID.b, plan: "PLAN_10000", commission: 3500 }),
    ]);
    expect(out).toMatchObject({ eoAmount: 0, eeAmount: 5250, total: 5250, paymentCount: 2 });
  });

  it("splits a mix of EO, EE and Mix payments (the 2 + 2 students scenario)", () => {
    const out = computeOutstanding([
      // Day 1: two students
      row({ id: ID.a, plan: "PLAN_EO_5000", commission: 1500, created_at: "2026-12-01T09:00:00.000Z" }),
      row({ id: ID.b, plan: "PLAN_5000", commission: 1750, created_at: "2026-12-01T09:30:00.000Z" }),
      // Day 2: two more
      row({ id: ID.c, plan: "PLAN_MIX_4000", commission: "1400.00", created_at: "2026-12-02T11:00:00.000Z" }),
      row({ id: ID.d, plan: "PLAN_EO_2000", commission: "600.00", created_at: "2026-12-02T12:00:00.000Z" }),
    ]);
    expect(out.eoAmount).toBe(2100);
    expect(out.eeAmount).toBe(3150);
    expect(out.total).toBe(5250);
    expect(out.paymentCount).toBe(4);
    expect(out.paymentIds).toEqual([ID.a, ID.b, ID.c, ID.d]);
    expect(out.oldestUnsettledAt).toBe("2026-12-01T09:00:00.000Z");
  });

  it("excludes payments that were already settled", () => {
    const out = computeOutstanding([
      row({ id: ID.a, commission: 1750, payout_id: ID.payout }),
      row({ id: ID.b, commission: 3500, created_at: "2026-12-05T08:00:00.000Z" }),
    ]);
    expect(out.total).toBe(3500);
    expect(out.paymentIds).toEqual([ID.b]);
    expect(out.oldestUnsettledAt).toBe("2026-12-05T08:00:00.000Z");
  });

  it("excludes payments that are not confirmed", () => {
    const out = computeOutstanding([
      row({ id: ID.a, commission: 1750, payment_status: "pending" }),
      row({ id: ID.b, commission: 700 }),
    ]);
    expect(out.total).toBe(700);
    expect(out.paymentIds).toEqual([ID.b]);
  });

  it("finds the oldest unsettled payment regardless of row order", () => {
    const out = computeOutstanding([
      row({ id: ID.a, created_at: "2026-12-03T00:00:00.000Z" }),
      row({ id: ID.b, created_at: "2026-11-28T00:00:00.000Z" }),
      row({ id: ID.c, created_at: "2026-12-01T00:00:00.000Z" }),
    ]);
    expect(out.oldestUnsettledAt).toBe("2026-11-28T00:00:00.000Z");
  });
});

describe("SettleCommissionsSchema", () => {
  const valid = {
    amount: 5250,
    paymentIds: [ID.a, ID.b],
    payeeEmail: DEVELOPER_PAYOUT_EMAIL,
    paymentMethod: "mtn_momo",
    transactionReference: "  MP241207.1532.A12345 ",
    note: "Règlement de la semaine",
  };

  it("accepts a valid payout and trims the reference", () => {
    const parsed = SettleCommissionsSchema.parse(valid);
    expect(parsed.transactionReference).toBe("MP241207.1532.A12345");
    expect(parsed.note).toBe("Règlement de la semaine");
  });

  it("normalizes the payee email and drops an empty note", () => {
    const parsed = SettleCommissionsSchema.parse({
      ...valid,
      payeeEmail: "  Ronsard44Djoumessi@Gmail.com ",
      note: "   ",
    });
    expect(parsed.payeeEmail).toBe("ronsard44djoumessi@gmail.com");
    expect(parsed.note).toBeUndefined();
  });

  it("accepts a payout without a note", () => {
    const { note: _note, ...withoutNote } = valid;
    expect(SettleCommissionsSchema.safeParse(withoutNote).success).toBe(true);
  });

  it.each([
    ["zero amount", { amount: 0 }],
    ["negative amount", { amount: -100 }],
    ["fractional amount", { amount: 10.5 }],
    ["amount as string", { amount: "5250" }],
    ["no payment ids", { paymentIds: [] }],
    ["non-uuid payment id", { paymentIds: ["123"] }],
    ["invalid email", { payeeEmail: "ronsard44djoumessi" }],
    ["unknown payment method", { paymentMethod: "paypal" }],
    ["blank reference", { transactionReference: "   " }],
    ["reference over 100 chars", { transactionReference: "x".repeat(101) }],
    ["note over 500 chars", { note: "x".repeat(501) }],
  ])("rejects %s", (_label, patch) => {
    expect(SettleCommissionsSchema.safeParse({ ...valid, ...patch }).success).toBe(false);
  });

  it("rejects a missing reference", () => {
    const { transactionReference: _ref, ...withoutRef } = valid;
    expect(SettleCommissionsSchema.safeParse(withoutRef).success).toBe(false);
  });
});

describe("toPayoutHistoryRows", () => {
  const base = {
    id: ID.payout,
    created_at: "2026-12-07T10:00:00.000Z",
    amount: 5250,
    eo_amount: "2100",
    ee_amount: 3150,
    payment_count: 4,
    payee_email: DEVELOPER_PAYOUT_EMAIL,
    payment_method: "orange_money",
    transaction_reference: "OM-123",
    note: null,
    period_start: "2026-12-01T09:00:00.000Z",
    period_end: "2026-12-02T12:00:00.000Z",
    created_by: "admin-1",
    receipt_status: "pending",
    receipt_comment: null,
    receipt_updated_at: null,
  };

  it("coerces numeric strings and reads the creator embed (object or array)", () => {
    const [fromObject] = toPayoutHistoryRows([{ ...base, creator: { full_name: "Admin" } }]);
    expect(fromObject.eo_amount).toBe(2100);
    expect(fromObject.created_by_name).toBe("Admin");

    const [fromArray] = toPayoutHistoryRows([{ ...base, creator: [{ full_name: "Admin 2" }] }]);
    expect(fromArray.created_by_name).toBe("Admin 2");

    const [noCreator] = toPayoutHistoryRows([{ ...base, creator: null }]);
    expect(noCreator.created_by_name).toBeNull();
  });

  it("drops rows that don't validate", () => {
    const rows = toPayoutHistoryRows([{ ...base, payment_method: "paypal" }, null, "x", base]);
    expect(rows).toHaveLength(1);
  });
});

describe("toPayoutPaymentRows", () => {
  it("keeps valid rows and drops malformed ones", () => {
    const rows = toPayoutPaymentRows([
      { id: ID.a, plan: "PLAN_5000", commission: "1750.00", payment_status: "confirmed", payout_id: null, created_at: "2026-12-01T00:00:00Z" },
      { id: ID.b, plan: "PLAN_5000" },
    ]);
    expect(rows).toHaveLength(1);
    expect(computeOutstanding(rows).total).toBe(1750);
  });
});

describe("formatting helpers", () => {
  it("formats FCFA amounts like the rest of the page", () => {
    expect(spaces(formatFcfa(5250))).toBe("5 250 F CFA");
    expect(spaces(formatFcfa(0))).toBe("0 F CFA");
  });

  it("describes the outstanding period", () => {
    expect(describeOutstandingPeriod(0, null)).toBe("Aucune inscription en attente de règlement");
    expect(describeOutstandingPeriod(1, "2026-12-02T12:00:00.000Z")).toBe(
      "1 inscription depuis le 02/12/2026"
    );
    expect(describeOutstandingPeriod(4, "2026-12-01T09:00:00.000Z")).toBe(
      "4 inscriptions depuis le 01/12/2026"
    );
  });
});

describe("mapSettleError", () => {
  it("maps a concurrent change to 409 payments_changed with the French message", () => {
    expect(mapSettleError("payments_changed")).toEqual({
      status: 409,
      code: "payments_changed",
      error: "De nouveaux paiements ont été enregistrés, veuillez rafraîchir.",
    });
    expect(mapSettleError("nothing_to_settle").code).toBe("payments_changed");
  });

  it("maps a reused transaction reference to 409 duplicate_reference", () => {
    expect(mapSettleError("duplicate key value", "23505").code).toBe("duplicate_reference");
    expect(
      mapSettleError('violates unique constraint "commission_payouts_reference_unique"').status
    ).toBe(409);
  });

  it("maps the remaining cases", () => {
    expect(mapSettleError("non_integer_amount").status).toBe(422);
    expect(mapSettleError("forbidden").status).toBe(403);
    expect(mapSettleError("connection reset")).toMatchObject({ status: 500, code: "unknown" });
    expect(mapSettleError(undefined).status).toBe(500);
  });
});

describe("canRespondToPayout", () => {
  const payout = {
    payee_email: DEVELOPER_PAYOUT_EMAIL,
    created_by: "admin-1",
    receipt_status: "pending" as const,
  };
  const payee = { userId: "dev-1", email: DEVELOPER_PAYOUT_EMAIL.toUpperCase() };

  it("lets the payee (other super admin) answer, ignoring email case", () => {
    expect(canRespondToPayout(payout, payee)).toBe(true);
  });

  it("never lets the admin who recorded the payout confirm it", () => {
    expect(canRespondToPayout(payout, { userId: "admin-1", email: DEVELOPER_PAYOUT_EMAIL })).toBe(false);
  });

  it("refuses someone who is not the payee, or has no email", () => {
    expect(canRespondToPayout(payout, { userId: "x", email: "other@example.com" })).toBe(false);
    expect(canRespondToPayout(payout, { userId: "x", email: null })).toBe(false);
    expect(canRespondToPayout(payout, null)).toBe(false);
  });

  it("treats 'received' as final but lets 'not received' become 'received'", () => {
    expect(canRespondToPayout({ ...payout, receipt_status: "received" }, payee)).toBe(false);
    expect(canRespondToPayout({ ...payout, receipt_status: "not_received" }, payee)).toBe(true);
  });
});

describe("computeReceiptSummary", () => {
  it("sums pending and not-received payouts and counts what the viewer must answer", () => {
    const rows = toReceiptSummaryRows([
      { amount: "5000", payee_email: DEVELOPER_PAYOUT_EMAIL, created_by: "admin-1", receipt_status: "pending" },
      { amount: 2000, payee_email: DEVELOPER_PAYOUT_EMAIL, created_by: "admin-1", receipt_status: "pending" },
      { amount: 700, payee_email: DEVELOPER_PAYOUT_EMAIL, created_by: "admin-1", receipt_status: "not_received" },
      { amount: 999, payee_email: DEVELOPER_PAYOUT_EMAIL, created_by: "admin-1", receipt_status: "received" },
      { amount: 1, payee_email: DEVELOPER_PAYOUT_EMAIL, created_by: null, receipt_status: "bogus" },
    ]);
    expect(rows).toHaveLength(4);
    const summary = computeReceiptSummary(rows, { userId: "dev-1", email: DEVELOPER_PAYOUT_EMAIL });
    expect(summary).toEqual({
      pendingAmount: 7000,
      pendingCount: 2,
      notReceivedAmount: 700,
      notReceivedCount: 1,
      awaitingViewerCount: 3,
    });
    expect(computeReceiptSummary(rows, { userId: "admin-1", email: DEVELOPER_PAYOUT_EMAIL }).awaitingViewerCount).toBe(0);
  });
});

describe("toPayoutHistoryRows receipt fields", () => {
  const raw = {
    id: ID.payout,
    created_at: "2026-12-07T10:00:00.000Z",
    amount: 5250,
    eo_amount: 2100,
    ee_amount: 3150,
    payment_count: 4,
    payee_email: DEVELOPER_PAYOUT_EMAIL,
    payment_method: "orange_money",
    transaction_reference: "OM-123",
    note: null,
    period_start: "2026-12-01T09:00:00.000Z",
    period_end: "2026-12-02T12:00:00.000Z",
    created_by: "admin-1",
    receipt_status: "not_received",
    receipt_comment: "Rien reçu",
    receipt_updated_at: "2026-12-08T10:00:00.000Z",
    creator: { full_name: "Admin" },
    responder: [{ full_name: "Dev" }],
  };

  it("maps the responder name and the viewer's can_respond flag", () => {
    const [asPayee] = toPayoutHistoryRows([raw], { userId: "dev-1", email: DEVELOPER_PAYOUT_EMAIL });
    expect(asPayee.receipt_updated_by_name).toBe("Dev");
    expect(asPayee.can_respond).toBe(true);
    const [asPayer] = toPayoutHistoryRows([raw], { userId: "admin-1", email: DEVELOPER_PAYOUT_EMAIL });
    expect(asPayer.can_respond).toBe(false);
    const [anonymous] = toPayoutHistoryRows([raw]);
    expect(anonymous.can_respond).toBe(false);
  });
});

describe("PayoutReceiptSchema", () => {
  it("requires a comment for 'not_received' only", () => {
    expect(PayoutReceiptSchema.safeParse({ status: "received" }).success).toBe(true);
    expect(PayoutReceiptSchema.safeParse({ status: "not_received" }).success).toBe(false);
    expect(PayoutReceiptSchema.safeParse({ status: "not_received", comment: "   " }).success).toBe(false);
    expect(PayoutReceiptSchema.safeParse({ status: "not_received", comment: "Rien" }).success).toBe(true);
    expect(PayoutReceiptSchema.safeParse({ status: "pending" }).success).toBe(false);
  });
});

describe("mapReceiptError", () => {
  it("maps database errors to stable codes", () => {
    expect(mapReceiptError("not_payee").status).toBe(403);
    expect(mapReceiptError("already_answered").status).toBe(409);
    expect(mapReceiptError("payout_not_found").status).toBe(404);
    expect(mapReceiptError("comment_required").status).toBe(400);
    expect(mapReceiptError("forbidden").code).toBe("forbidden");
    expect(mapReceiptError("boom").status).toBe(500);
  });
});
