/** "10 000" — French thousands grouping with a regular space. */
export function formatAmount(amount: number): string {
  return Math.round(amount)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

/** "30 jours (1 mois)", "60 jours (2 mois)", "15 jours". */
export function formatDays(days: number): string {
  if (days > 0 && days % 30 === 0) {
    const months = days / 30;
    return `${days} jours (${months} mois)`;
  }
  return `${days} jours`;
}

/** "+237 650 24 10 86" for a wa.me-style "237650241086". */
export function formatPhone(international: string): string {
  const digits = international.replace(/\D/g, "");
  if (digits.startsWith("237") && digits.length === 12) {
    const n = digits.slice(3);
    return `+237 ${n.slice(0, 3)} ${n.slice(3, 5)} ${n.slice(5, 7)} ${n.slice(7)}`;
  }
  return `+${digits}`;
}

/** Strips the "★ " highlight marker used by the pricing cards. */
export function cleanFeature(feature: string): string {
  return feature.replace(/^★\s*/, "").trim();
}

export function bulletList(items: readonly string[]): string {
  return items.map((i) => `- ${i}`).join("\n");
}
