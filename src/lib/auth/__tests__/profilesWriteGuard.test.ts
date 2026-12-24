import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// Students must never be able to write to `profiles` with their own session.
// Replays the migrations' text in order and checks what is left at the end, so
// a later migration can't quietly undo the protection.
const dir = join(process.cwd(), "supabase/migrations");
const sql = readdirSync(dir)
  .filter((file) => file.endsWith(".sql"))
  .sort()
  .map((file) => readFileSync(join(dir, file), "utf8"))
  .join("\n")
  .replace(/--.*$/gm, "");

function remainingProfileWritePolicies(): Map<string, string> {
  const policies = new Map<string, string>();
  const statements = sql.matchAll(
    /(CREATE|DROP)\s+POLICY\s+(?:IF\s+EXISTS\s+)?"([^"]+)"\s+ON\s+(?:public\.)?profiles\b([^;]*);/gi
  );
  for (const [, action, name, body] of statements) {
    if (action.toUpperCase() === "DROP") policies.delete(name);
    else if (!/FOR\s+SELECT/i.test(body)) policies.set(name, body);
  }
  return policies;
}

describe("profiles write protection", () => {
  it("only leaves write policies that require a staff role", () => {
    const policies = remainingProfileWritePolicies();
    expect(policies.size).toBeGreaterThan(0);
    for (const [name, body] of policies) {
      expect(body, name).toMatch(/role IN \('admin', 'super_admin'\)/);
    }
  });

  it("keeps the guard trigger on inserts and updates", () => {
    expect(sql).toMatch(
      /CREATE TRIGGER trg_guard_profiles_write\s+BEFORE INSERT OR UPDATE ON public\.profiles/
    );
    const lastDrop = sql.lastIndexOf("DROP TRIGGER IF EXISTS trg_guard_profiles_write");
    expect(sql.lastIndexOf("CREATE TRIGGER trg_guard_profiles_write")).toBeGreaterThan(lastDrop);
    expect(sql).not.toMatch(/DISABLE TRIGGER/i);
  });

  it("runs the guard as the caller, so it can tell user sessions apart", () => {
    const guard = sql.slice(
      sql.lastIndexOf("CREATE OR REPLACE FUNCTION public.guard_profiles_write()")
    );
    expect(guard.slice(0, guard.indexOf("AS $$"))).toMatch(/SECURITY INVOKER/);
  });
});
