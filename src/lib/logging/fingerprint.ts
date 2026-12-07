import { createHash } from "node:crypto";
import type { ErrorSource } from "./errorTickets";

const UUID_RE = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
const EMAIL_RE = /\b[^\s@'"<>()]+@[^\s@'"<>()]+\.[a-z]{2,}\b/gi;
// 8+ hex chars mixing letters and digits (hashes, tokens, object ids) — the
// lookaheads keep plain words like "deadline" or "fallback" intact.
const LONG_HEX_RE = /\b(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{8,}\b/gi;
const NUMBER_RE = /\d+/g;
const WHITESPACE_RE = /\s+/g;

/**
 * Replaces the parts of an error message that change between occurrences of
 * the same bug (ids, emails, tokens, numbers, timestamps) with placeholders,
 * so "row 4f1c…-… not found" and "row 9a2b…-… not found" group together.
 */
export function normalizeErrorText(text: string): string {
  return text
    .replace(UUID_RE, ":id")
    .replace(EMAIL_RE, ":email")
    .replace(LONG_HEX_RE, ":hex")
    .replace(NUMBER_RE, ":n")
    .replace(WHITESPACE_RE, " ")
    .trim()
    .slice(0, 300);
}

/** Drops query string / hash and normalizes dynamic path segments. */
export function normalizeRoute(route: string | null | undefined): string {
  if (!route) return "";
  const path = route.split(/[?#]/)[0] ?? "";
  return normalizeErrorText(path).toLowerCase();
}

/**
 * Stable 64-char id for "the same bug": source + normalized route + normalized
 * message. Stack traces are deliberately excluded — they shift with every
 * deploy and would split one bug into many tickets.
 */
export function fingerprintError(
  source: ErrorSource,
  route: string | null | undefined,
  message: string
): string {
  const key = `${source}|${normalizeRoute(route)}|${normalizeErrorText(message)}`;
  return createHash("sha256").update(key).digest("hex");
}
