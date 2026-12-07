// Commission payout settings — zero-dependency so both the server page and the
// client modal can import them.

/** Default recipient of the developer's principal commission (EO 30% + EE 35%). */
export const DEVELOPER_PAYOUT_EMAIL = "ronsard44djoumessi@gmail.com";

export const PAYOUT_METHODS = [
  "mtn_momo",
  "orange_money",
  "bank_transfer",
  "cash",
  "other",
] as const;

export type PayoutMethod = (typeof PAYOUT_METHODS)[number];

export const PAYOUT_METHOD_LABELS: Record<PayoutMethod, string> = {
  mtn_momo: "MTN Mobile Money",
  orange_money: "Orange Money",
  bank_transfer: "Virement bancaire",
  cash: "Espèces",
  other: "Autre",
};

export const PAYOUT_HISTORY_PAGE_SIZE = 10;
