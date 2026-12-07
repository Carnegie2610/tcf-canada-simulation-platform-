import { describe, it, expect } from "vitest";
import { ALL_PLAN_CONFIGS } from "@/lib/plans";
import { FAQ_ITEMS } from "@/lib/constants/faq";
import { COACHING_OFFERS } from "@/lib/constants/coaching";
import { FORMATION_TIERS } from "@/lib/constants/pricingTiers";
import { SKILL_GUIDES } from "@/lib/constants/skillGuides";
import { CHATBOT_LIMITS } from "@/lib/chatbot/config";
import {
  buildSeedDocuments,
  contentHash,
  diffSeedDocuments,
  embeddingInput,
  type ExistingSeedRow,
  type SeedDocument,
} from "@/lib/chatbot/knowledge";
import { formatAmount, formatDays, formatPhone } from "@/lib/chatbot/knowledge/format";

const docs = buildSeedDocuments();
const byKey = new Map(docs.map((d) => [d.seedKey, d]));

describe("buildSeedDocuments", () => {
  it("has unique seed keys and only non-custom sources", () => {
    expect(new Set(docs.map((d) => d.seedKey)).size).toBe(docs.length);
    for (const d of docs) expect(d.source).not.toBe("custom");
  });

  it("keeps every chunk within the database limits", () => {
    for (const d of docs) {
      expect(d.title.length).toBeGreaterThan(0);
      expect(d.title.length).toBeLessThanOrEqual(CHATBOT_LIMITS.documentTitleMax);
      expect(d.content.length).toBeLessThanOrEqual(CHATBOT_LIMITS.documentContentMax);
    }
  });

  it("includes one document per plan in plans.ts, with the exact price, quotas and duration", () => {
    for (const config of ALL_PLAN_CONFIGS) {
      for (const [key, meta] of Object.entries(config)) {
        const doc = byKey.get(`plan:${key}`);
        expect(doc, `missing plan ${key}`).toBeDefined();
        expect(doc?.source).toBe("pricing");
        expect(doc?.content).toContain(meta.label);
        expect(doc?.content).toContain(`${formatAmount(meta.price)} FCFA`);
        expect(doc?.content).toContain(formatDays(meta.days));
        if (meta.eeQuota > 0) expect(doc?.content).toContain(`${meta.eeQuota} simulations d'expression écrite`);
        if (meta.eoQuota > 0) expect(doc?.content).toContain(`${meta.eoQuota} simulations d'expression orale`);
      }
    }
  });

  it("never quotes a plan price that differs from plans.ts in the per-plan documents", () => {
    for (const config of ALL_PLAN_CONFIGS) {
      for (const [key, meta] of Object.entries(config)) {
        const prices = [...(byKey.get(`plan:${key}`)?.content.matchAll(/Prix : ([\d ]+) FCFA/g) ?? [])];
        expect(prices).toHaveLength(1);
        expect(prices[0][1]).toBe(formatAmount(meta.price));
      }
    }
  });

  it("lists every plan of a family in its comparison document", () => {
    const mix = byKey.get("pricing-overview:mix")?.content ?? "";
    const ee = byKey.get("pricing-overview:ee")?.content ?? "";
    const eo = byKey.get("pricing-overview:eo")?.content ?? "";
    for (const config of ALL_PLAN_CONFIGS) {
      for (const meta of Object.values(config)) {
        const target = meta.skillType === "mix" ? mix : meta.skillType === "eo" ? eo : ee;
        expect(target).toContain(`${meta.label} : ${formatAmount(meta.price)} FCFA`);
      }
    }
  });

  it("covers the FAQ, the exam guides, the in-person formations and the coaching offers", () => {
    FAQ_ITEMS.forEach((item, i) => expect(byKey.get(`faq:${i}`)?.content).toContain(item.answer));
    for (const slug of Object.keys(SKILL_GUIDES)) {
      expect(byKey.has(`exam:${slug}:format`)).toBe(true);
      expect(byKey.has(`exam:${slug}:conseils`)).toBe(true);
    }
    FORMATION_TIERS.forEach((t, i) => expect(byKey.get(`formation:${i}`)?.content).toContain(`${t.price} FCFA`));
    const coaching = byKey.get("coaching:offers")?.content ?? "";
    for (const offer of COACHING_OFFERS) expect(coaching).toContain(`${formatAmount(offer.price)} FCFA`);
  });

  it("gives the WhatsApp contact number", () => {
    expect(byKey.get("platform:contact")?.content).toContain("+237 650 24 10 86");
    expect(byKey.get("platform:contact")?.content).toContain("https://wa.me/237650241086");
  });
});

describe("formatters", () => {
  it("formats amounts, durations and phone numbers", () => {
    expect(formatAmount(25000)).toBe("25 000");
    expect(formatAmount(2000)).toBe("2 000");
    expect(formatDays(30)).toBe("30 jours (1 mois)");
    expect(formatDays(60)).toBe("60 jours (2 mois)");
    expect(formatDays(15)).toBe("15 jours");
    expect(formatPhone("237650241086")).toBe("+237 650 24 10 86");
  });
});

describe("contentHash / diffSeedDocuments", () => {
  const a: SeedDocument = { seedKey: "faq:0", title: "Titre", content: "Contenu A", source: "faq" };
  const b: SeedDocument = { seedKey: "faq:1", title: "Titre B", content: "Contenu B", source: "faq" };

  it("hashes deterministically and changes with title, content or source", () => {
    expect(contentHash(a)).toBe(contentHash({ ...a }));
    expect(contentHash(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(contentHash({ ...a, content: "Contenu A." })).not.toBe(contentHash(a));
    expect(contentHash({ ...a, title: "Autre" })).not.toBe(contentHash(a));
    expect(contentHash({ ...a, source: "platform" })).not.toBe(contentHash(a));
  });

  it("embeds title + content", () => {
    expect(embeddingInput(a)).toBe("Titre\nContenu A");
  });

  it("creates new keys, skips unchanged ones, updates changed ones, deletes removed ones", () => {
    const existing: ExistingSeedRow[] = [
      { id: "row-a", seed_key: "faq:0", content_hash: contentHash(a) },
      { id: "row-b", seed_key: "faq:1", content_hash: "stale-hash" },
      { id: "row-old", seed_key: "plan:PLAN_REMOVED", content_hash: "x" },
    ];
    const c: SeedDocument = { seedKey: "faq:2", title: "Nouveau", content: "Nouveau contenu", source: "faq" };

    const diff = diffSeedDocuments([a, b, c], existing);

    expect(diff.unchanged).toBe(1);
    expect(diff.toCreate).toEqual([c]);
    expect(diff.toUpdate).toEqual([{ id: "row-b", doc: b }]);
    expect(diff.toDelete).toEqual(["row-old"]);
  });

  it("does nothing on a second sync of the same content", () => {
    const seeds = buildSeedDocuments();
    const existing = seeds.map((s, i) => ({ id: `id-${i}`, seed_key: s.seedKey, content_hash: contentHash(s) }));
    const diff = diffSeedDocuments(seeds, existing);
    expect(diff.toCreate).toHaveLength(0);
    expect(diff.toUpdate).toHaveLength(0);
    expect(diff.toDelete).toHaveLength(0);
    expect(diff.unchanged).toBe(seeds.length);
  });
});
