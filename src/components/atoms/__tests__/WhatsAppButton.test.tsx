import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { WhatsAppButton, WHATSAPP_NUMBER, WHATSAPP_URL } from "@/components/atoms/WhatsAppButton";

describe("WhatsAppButton", () => {
  it("uses the full international number (Cameroon 237 prefix)", () => {
    expect(WHATSAPP_NUMBER).toBe("237650241086");
    expect(WHATSAPP_URL).toBe("https://wa.me/237650241086");
  });

  it("renders a link to the WhatsApp chat", () => {
    const html = renderToStaticMarkup(<WhatsAppButton />);
    expect(html).toContain('href="https://wa.me/237650241086"');
  });
});
