import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { Button } from "@/components/atoms/Button";

describe("Button loading state", () => {
  it("keeps its own label while loading instead of a hard-coded login text", () => {
    const html = renderToStaticMarkup(<Button loading>Supprimer</Button>);
    expect(html).toContain("Supprimer");
    expect(html).not.toContain("Connexion en cours");
  });

  it("shows loadingText when provided", () => {
    const html = renderToStaticMarkup(
      <Button loading loadingText="Connexion en cours…">
        Se connecter
      </Button>
    );
    expect(html).toContain("Connexion en cours…");
    expect(html).not.toContain("Se connecter");
  });

  it("is disabled and aria-busy while loading", () => {
    const html = renderToStaticMarkup(<Button loading>Envoyer</Button>);
    expect(html).toMatch(/<button[^>]*disabled=""/);
    expect(html).toMatch(/<button[^>]*aria-busy="true"/);
    expect(html).toContain('role="status"');
  });

  it("is enabled, not busy and has no spinner when idle", () => {
    const html = renderToStaticMarkup(<Button>Envoyer</Button>);
    expect(html).not.toMatch(/<button[^>]*disabled=""/);
    expect(html).toMatch(/<button[^>]*aria-busy="false"/);
    expect(html).not.toContain('role="status"');
  });
});
