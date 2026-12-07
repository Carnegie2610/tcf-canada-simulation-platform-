// Public contact channel. wa.me only accepts the full international number
// (country code, no "+", no spaces); without the 237 prefix WhatsApp cannot
// resolve the chat.
export const WHATSAPP_NUMBER = "237650241086";

/** wa.me link, optionally with a prefilled message (URL-encoded here). */
export function buildWhatsAppUrl(message?: string, number: string = WHATSAPP_NUMBER): string {
  const base = `https://wa.me/${number}`;
  const text = message?.trim();
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}
