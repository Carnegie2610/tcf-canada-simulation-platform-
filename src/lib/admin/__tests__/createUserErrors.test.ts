import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createUser } from "../queries";
import { EmailAlreadyRegisteredError } from "../errors";
import type { CreateUserInput } from "../types";

const input = { email: "awa@example.com", password: "x", role: "student" } as CreateUserInput;

function clientFailingWith(error: { code: string; message: string }): SupabaseClient {
  return {
    auth: { admin: { createUser: async () => ({ data: { user: null }, error }) } },
  } as unknown as SupabaseClient;
}

describe("createUser auth errors", () => {
  it("turns email_exists into EmailAlreadyRegisteredError", async () => {
    const client = clientFailingWith({ code: "email_exists", message: "already registered" });
    await expect(createUser(client, input)).rejects.toBeInstanceOf(EmailAlreadyRegisteredError);
  });

  it("keeps the original message for any other error", async () => {
    const client = clientFailingWith({ code: "weak_password", message: "Password too short" });
    await expect(createUser(client, input)).rejects.toThrow("Password too short");
  });
});
