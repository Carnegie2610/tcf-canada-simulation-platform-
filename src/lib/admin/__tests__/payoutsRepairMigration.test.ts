import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (file: string): string =>
  readFileSync(join(process.cwd(), "supabase/migrations", file), "utf8");

const repair = read("20240049000000_repair_commission_payouts.sql");

/** Bodies of the CREATE OR REPLACE FUNCTION statements, keyed by name. */
function functionBodies(sql: string): Map<string, string> {
  const pattern = /CREATE OR REPLACE FUNCTION public\.(\w+)\([\s\S]*?\n\$\$;/g;
  return new Map([...sql.matchAll(pattern)].map((m) => [m[1], m[0]]));
}

describe("commission payouts repair migration", () => {
  it("can be re-run on a database that already has the tables", () => {
    expect(repair).not.toMatch(/CREATE TABLE (?!IF NOT EXISTS)/);
    expect(repair).not.toMatch(/CREATE INDEX (?!IF NOT EXISTS)/);
    expect(repair).not.toMatch(/ADD COLUMN (?!IF NOT EXISTS)/);
    expect(repair).not.toMatch(/DROP (TABLE|COLUMN)/);
  });

  it("keeps the payout functions identical to the original migrations", () => {
    const originals = functionBodies(
      read("20240043000000_commission_payouts.sql") +
        read("20240047000000_payout_receipt_confirmation.sql")
    );
    expect([...originals.keys()]).toEqual(["settle_commissions", "respond_to_payout"]);
    expect(functionBodies(repair)).toEqual(originals);
  });
});
