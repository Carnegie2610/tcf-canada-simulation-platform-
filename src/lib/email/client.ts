import { Resend } from "resend";

// SERVER ONLY — reads the Resend API key. Never import from a client component.

const DEFAULT_FROM = "Objectif 4C2 <support@objectif4c2.com>";
const DEFAULT_REPLY_TO = "support@objectif4c2.com";
const DEFAULT_APP_URL = "https://objectif4c2.com";

export interface EmailConfig {
  from: string;
  replyTo: string;
  /** Public site origin used to build links in emails, without trailing slash. */
  appUrl: string;
}

export function getEmailConfig(): EmailConfig {
  const appUrl = (process.env.APP_URL?.trim() || DEFAULT_APP_URL).replace(/\/+$/, "");
  return {
    from: process.env.EMAIL_FROM?.trim() || DEFAULT_FROM,
    replyTo: process.env.EMAIL_REPLY_TO?.trim() || DEFAULT_REPLY_TO,
    appUrl,
  };
}

let cachedClient: Resend | null = null;
let cachedKey: string | null = null;
let warnedMissingKey = false;

/**
 * Lazily builds the Resend client. Returns null (with a one-time warning) when
 * RESEND_API_KEY is not set, so local development without email still works.
 */
export function getResendClient(): Resend | null {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) {
    if (!warnedMissingKey) {
      console.warn("[email] RESEND_API_KEY is not set — emails are skipped.");
      warnedMissingKey = true;
    }
    return null;
  }
  if (!cachedClient || cachedKey !== key) {
    cachedClient = new Resend(key);
    cachedKey = key;
  }
  return cachedClient;
}
