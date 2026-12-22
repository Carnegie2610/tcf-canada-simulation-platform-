import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {}, push: () => {} }),
}));

const { CommissionsPage } = await import("../CommissionsPage");
import { EMPTY_RECEIPT_SUMMARY } from "@/lib/admin/payouts";
const { CommissionPayoutPanel } = await import("../CommissionPayoutPanel");

const initialData = {
  totalCommission: 0,
  totalRevenue: 1_250_000,
  totalRegistrations: 0,
  totalStudents: 0,
  eePacksSold: 0,
  eoPacksSold: 0,
  previousDayCommission: 0,
  previousDayRevenue: 0,
  previousDayRegistrations: 0,
  lifetimeRevenue: 0,
  monthlyTrend: [],
  planDistribution: [],
  ledger: [],
  ledgerTotal: 0,
  totalCommissionEo: 0,
  totalRevenueEo: 0,
  previousDayCommissionEo: 0,
  previousDayRevenueEo: 0,
  totalCommissionEe: 0,
  totalRevenueEe: 0,
  previousDayCommissionEe: 0,
  previousDayRevenueEe: 0,
};

describe("commissions page layout", () => {
  it("puts the payout card in the same row as « Chiffre d'Affaires Total », right after it", () => {
    const html = renderToStaticMarkup(
      <CommissionsPage initialData={initialData} payoutPanel={<div data-testid="payout-stub" />} />
    );

    expect(html.split('data-testid="payout-stub"')).toHaveLength(2); // rendered once, not at the top
    expect(html).toMatch(
      /<div class="grid grid-cols-1 gap-4 lg:grid-cols-2"><div class="flex flex-col justify-center[^"]*"><p[^>]*>Chiffre d(?:&#x27;|')Affaires Total<\/p>(?:<p[^>]*>[^<]*<\/p>)*<\/div><div data-testid="payout-stub"><\/div><\/div>/
    );
  });

  it("keeps « Chiffre d'Affaires Total » full width when there is no payout panel", () => {
    const html = renderToStaticMarkup(<CommissionsPage initialData={initialData} />);
    expect(html).not.toContain("lg:grid-cols-2\"><div class=\"flex flex-col justify-center");
    expect(html).toContain("Chiffre d");
  });

  it("renders the payout card as a grid cell and the history across the whole row", () => {
    const html = renderToStaticMarkup(
      <CommissionPayoutPanel
        initialOverview={{
          outstanding: {
            eoAmount: 600,
            eeAmount: 1750,
            total: 2350,
            paymentCount: 2,
            paymentIds: ["a", "b"],
            oldestUnsettledAt: "2026-12-07T08:10:03.095Z",
          },
          receipts: EMPTY_RECEIPT_SUMMARY,
          history: [],
          historyTotal: 1,
          historyPage: 1,
        }}
      />
    );

    // No wrapper element: the card itself is the first grid item.
    expect(html.startsWith('<section aria-labelledby="outstanding-title"')).toBe(true);
    expect(html).toContain("Montant à régler");
    expect(html).toContain('<div class="space-y-4 lg:col-span-2"><button');
  });
});
