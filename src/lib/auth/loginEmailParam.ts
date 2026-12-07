import { z } from "zod";

const EmailParamSchema = z.string().trim().toLowerCase().email().max(255);

/**
 * Reads the `?email=` query param used by the welcome email's sign-in link.
 * Returns a valid, normalized email or undefined — never trusts the raw value.
 */
export function parseLoginEmailParam(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return undefined;
  const parsed = EmailParamSchema.safeParse(raw);
  return parsed.success ? parsed.data : undefined;
}
