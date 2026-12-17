/**
 * Every stored date is shown in this one time zone. Without it, the server
 * (UTC on Vercel) and the browser (the user's own zone) render different text
 * for the same instant, which React reports as hydration error #418.
 */
export const APP_TIME_ZONE = "Africa/Douala";

const dayKeyFormat = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: APP_TIME_ZONE,
});

/** Calendar day (YYYY-MM-DD) of an instant in APP_TIME_ZONE, for same-day checks. */
export function dayKey(date: Date): string {
  return dayKeyFormat.format(date);
}
