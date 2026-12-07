import { describe, it, expect } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createUser, updateUser } from "../queries";
import { getPlanMeta } from "@/lib/plans";
import type { CreateUserInput } from "../types";

// createUser()/updateUser() must never drop a failed `payments` insert: the
// account is kept, and the failure is handed back so the route can report it.

const STUDENT_ID = "0b6f3a52-2a8e-4d47-9f5e-7d2f7c1a0009";

type DbError = { message: string; code?: string } | null;

const studentInput: CreateUserInput = {
  email: "awa@example.com",
  full_name: "Awa Ngono",
  password: "motdepasse123",
  role: "student",
  assigned_plan_ee: "PLAN_5000",
  assigned_plan_eo: "PLAN_EO_2000",
  ee_simulations_quota: 40,
  eo_simulations_quota: 10,
  ai_corrections_enabled: true,
  expires_at: "2027-01-15T12:00:00.000Z",
  cohort_tag: null,
};

/** Service-role client for createUser(): auth user + profile insert + payments insert. */
function fakeCreateClient(paymentError: DbError) {
  const paymentInserts: unknown[] = [];
  const client = {
    auth: {
      admin: {
        createUser: async () => ({ data: { user: { id: STUDENT_ID } }, error: null }),
      },
    },
    from(table: string) {
      return {
        insert(rows: unknown) {
          if (table === "profiles") {
            const row = rows as Record<string, unknown>;
            return { select: () => ({ single: async () => ({ data: { ...row }, error: null }) }) };
          }
          paymentInserts.push(rows);
          return Promise.resolve({ error: paymentError });
        },
      };
    },
  };
  return { client: client as unknown as SupabaseClient, paymentInserts };
}

describe("createUser — payment recording", () => {
  it("records one payment per pack and reports no failure", async () => {
    const { client, paymentInserts } = fakeCreateClient(null);

    const result = await createUser(client, studentInput);

    expect(result.profile.id).toBe(STUDENT_ID);
    expect(result.paymentFailure).toBeNull();
    expect(paymentInserts).toHaveLength(1);
    const rows = paymentInserts[0] as { plan: string; commission: number }[];
    expect(rows.map((r) => r.plan)).toEqual(["PLAN_5000", "PLAN_EO_2000"]);
    expect(rows.map((r) => r.commission)).toEqual([
      getPlanMeta("PLAN_5000").commission,
      getPlanMeta("PLAN_EO_2000").commission,
    ]);
  });

  it("keeps the account and hands back the failure when the payment insert fails", async () => {
    const { client } = fakeCreateClient({ message: "new row violates check constraint", code: "23514" });

    const result = await createUser(client, studentInput);

    expect(result.profile.id).toBe(STUDENT_ID);
    expect(result.paymentFailure).toEqual({
      plans: ["PLAN_5000", "PLAN_EO_2000"],
      message: "new row violates check constraint",
      code: "23514",
    });
  });

  it("records nothing for staff accounts", async () => {
    const { client, paymentInserts } = fakeCreateClient(null);

    const result = await createUser(client, {
      ...studentInput,
      role: "admin",
      assigned_plan_ee: null,
      assigned_plan_eo: null,
    });

    expect(result.paymentFailure).toBeNull();
    expect(paymentInserts).toHaveLength(0);
  });
});

/** RLS client for updateUser(): reads the packs before, then updates the profile. */
function fakeUpdateClient(before: Record<string, unknown>, after: Record<string, unknown>) {
  const client = {
    from: () => ({
      select: () => ({ eq: () => ({ single: async () => ({ data: before, error: null }) }) }),
      update: () => ({
        eq: () => ({ select: () => ({ single: async () => ({ data: after, error: null }) }) }),
      }),
    }),
  };
  return client as unknown as SupabaseClient;
}

function fakePaymentsClient(paymentError: DbError) {
  const inserts: unknown[] = [];
  const client = {
    from: () => ({
      insert(rows: unknown) {
        inserts.push(rows);
        return Promise.resolve({ error: paymentError });
      },
    }),
  };
  return { client: client as unknown as SupabaseClient, inserts };
}

describe("updateUser — billed plan change", () => {
  const before = { assigned_plan_ee: "PLAN_5000", assigned_plan_eo: null };
  const after = {
    id: STUDENT_ID,
    email: "awa@example.com",
    full_name: "Awa Ngono",
    assigned_plan_ee: "PLAN_10000",
    assigned_plan_eo: null,
  };

  it("records the sale and reports no failure", async () => {
    const payments = fakePaymentsClient(null);

    const result = await updateUser(
      fakeUpdateClient(before, after),
      STUDENT_ID,
      { assigned_plan_ee: "PLAN_10000", bill_plan_change: true },
      payments.client
    );

    expect(result.profile.assigned_plan_ee).toBe("PLAN_10000");
    expect(result.paymentFailure).toBeNull();
    expect(payments.inserts).toHaveLength(1);
  });

  it("keeps the update and hands back the failure when the sale isn't recorded", async () => {
    const payments = fakePaymentsClient({ message: "fetch failed" });

    const result = await updateUser(
      fakeUpdateClient(before, after),
      STUDENT_ID,
      { assigned_plan_ee: "PLAN_10000", bill_plan_change: true },
      payments.client
    );

    expect(result.profile.assigned_plan_ee).toBe("PLAN_10000");
    expect(result.paymentFailure).toEqual({ plans: ["PLAN_10000"], message: "fetch failed", code: null });
  });

  it("records nothing when the change isn't billed", async () => {
    const payments = fakePaymentsClient(null);

    const result = await updateUser(
      fakeUpdateClient(before, after),
      STUDENT_ID,
      { assigned_plan_ee: "PLAN_10000", bill_plan_change: false },
      payments.client
    );

    expect(result.paymentFailure).toBeNull();
    expect(payments.inserts).toHaveLength(0);
  });
});
