import { describe, expect, it } from "vitest";
import { WHATSAPP_NUMBER, buildWhatsAppUrl } from "../contact";
import {
  COACHING_OFFERS,
  buildCoachingMessage,
  buildCoachingWhatsAppUrl,
  formatFcfa,
} from "../coaching";

function offer(id: "single" | "pack4") {
  const found = COACHING_OFFERS.find((o) => o.id === id);
  if (!found) throw new Error(`missing offer ${id}`);
  return found;
}

describe("buildWhatsAppUrl", () => {
  it("returns the bare chat link without a message", () => {
    expect(buildWhatsAppUrl()).toBe(`https://wa.me/${WHATSAPP_NUMBER}`);
    expect(buildWhatsAppUrl("   ")).toBe(`https://wa.me/${WHATSAPP_NUMBER}`);
  });

  it("URL-encodes the message", () => {
    const url = buildWhatsAppUrl("Bonjour & merci ? *gras* é");
    expect(url).toBe(
      `https://wa.me/${WHATSAPP_NUMBER}?text=Bonjour%20%26%20merci%20%3F%20*gras*%20%C3%A9`
    );
    expect(decodeURIComponent(new URL(url).searchParams.get("text") ?? "")).toBe(
      "Bonjour & merci ? *gras* é"
    );
  });

  it("uses the international number with the 237 prefix", () => {
    expect(WHATSAPP_NUMBER).toBe("237650241086");
  });
});

describe("coaching offers", () => {
  it("has the agreed prices", () => {
    expect(offer("single").price).toBe(7500);
    expect(offer("pack4").price).toBe(25000);
    expect(offer("pack4").sessions).toBe(4);
  });

  it("advertises a saving that matches the prices", () => {
    const saving = offer("single").price * offer("pack4").sessions - offer("pack4").price;
    expect(saving).toBe(5000);
    expect(offer("pack4").badge).toContain(formatFcfa(saving));
  });

  it("formats F CFA amounts with French grouping", () => {
    expect(formatFcfa(7500)).toBe("7 500");
    expect(formatFcfa(25000)).toBe("25 000");
    expect(formatFcfa(950)).toBe("950");
    expect(formatFcfa(1250000)).toBe("1 250 000");
  });

  it.each(["single", "pack4"] as const)("builds a WhatsApp booking link naming the %s option", (id) => {
    const o = offer(id);
    const url = new URL(buildCoachingWhatsAppUrl(o));
    expect(url.origin + url.pathname).toBe(`https://wa.me/${WHATSAPP_NUMBER}`);
    const text = url.searchParams.get("text") ?? "";
    expect(text).toBe(buildCoachingMessage(o));
    expect(text).toContain("coaching individuel");
    expect(text).toContain(o.title);
    expect(text).toContain(`${formatFcfa(o.price)} FCFA`);
  });
});
