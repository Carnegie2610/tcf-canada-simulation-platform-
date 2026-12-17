import { afterEach, describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QuotaStatusBar } from "@/components/molecules/student/QuotaStatusBar";
import { APP_TIME_ZONE, dayKey } from "@/lib/dates";
import { formatExpiryFr } from "@/lib/email/templates/welcome";

const originalTz = process.env.TZ;
afterEach(() => {
  if (originalTz === undefined) delete process.env.TZ;
  else process.env.TZ = originalTz;
});

// 23:30 UTC is already the next day in Douala, and still the same evening in Toronto.
const NEAR_MIDNIGHT = "2026-12-16T23:30:00.000Z";

describe("dates are independent of the machine's time zone", () => {
  it.each(["UTC", "America/Toronto", "Asia/Tokyo"])("renders the same under TZ=%s", (tz) => {
    process.env.TZ = tz;
    // Guard: proves the TZ switch really takes effect in this process.
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(tz);

    expect(dayKey(new Date(NEAR_MIDNIGHT))).toBe("2026-12-17");
    expect(formatExpiryFr(NEAR_MIDNIGHT)).toBe("17 décembre 2026");
    expect(
      renderToStaticMarkup(
        createElement(QuotaStatusBar, { used: 1, total: 10, expiresAt: NEAR_MIDNIGHT })
      )
    ).toContain("17 décembre 2026");
  });

  it("separates the days on each side of midnight in the app zone", () => {
    expect(APP_TIME_ZONE).toBe("Africa/Douala");
    expect(dayKey(new Date("2026-12-16T22:59:59.000Z"))).toBe("2026-12-16");
    expect(dayKey(new Date("2026-12-16T23:00:00.000Z"))).toBe("2026-12-17");
  });
});
