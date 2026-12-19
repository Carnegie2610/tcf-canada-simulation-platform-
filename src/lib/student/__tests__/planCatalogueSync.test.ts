import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { getPlanMeta } from "@/lib/plans";
import { ORDERABLE_EE_PLANS, ORDERABLE_EO_PLANS, orderAmount, generateOrderReference } from "../planOrders";

// confirm_plan_order() prices packs from public.plan_meta() in SQL. Keep it
// identical to src/lib/plans.ts, or confirmed orders would grant/charge
// something different from what the student saw.
const sql = readFileSync(
  join(process.cwd(), "supabase/migrations/20240046000000_self_signup_plan_orders.sql"),
  "utf8"
);
const rows = new Map(
  Array.from(sql.matchAll(/\('(PLAN_[A-Z0-9_]+)',\s*(\d+),\s*(\d+),\s*(\d+),\s*(\d+),\s*(\d+),\s*'(ee|eo)'\)/g)).map((m) => [
    m[1],
    { price: +m[2], commission: +m[3], eeQuota: +m[4], eoQuota: +m[5], days: +m[6], skillType: m[7] },
  ])
);

describe("SQL plan catalogue", () => {
  const keys = [...Object.keys(ORDERABLE_EE_PLANS), ...Object.keys(ORDERABLE_EO_PLANS)];

  it("covers every orderable pack, and nothing else", () => {
    expect([...rows.keys()].sort()).toEqual([...keys].sort());
  });

  it.each(keys)("%s matches plans.ts", (key) => {
    const { label: _label, ...meta } = getPlanMeta(key);
    expect(rows.get(key)).toEqual(meta);
  });
});

describe("plan order helpers", () => {
  it("sums the packs' catalogue prices", () => {
    expect(orderAmount("PLAN_5000", "PLAN_EO_10000")).toBe(15000);
    expect(orderAmount(null, "PLAN_EO_2000")).toBe(2000);
  });
  it("makes WhatsApp-friendly references", () => {
    expect(generateOrderReference()).toMatch(/^4C2-[A-HJ-NP-Z2-9]{4}$/);
  });
});
