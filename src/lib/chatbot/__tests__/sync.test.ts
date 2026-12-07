import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { syncKnowledgeBase } from "@/lib/chatbot/sync";
import { buildSeedDocuments, contentHash, embeddingInput } from "@/lib/chatbot/knowledge";

type SyncClient = Parameters<typeof syncKnowledgeBase>[0];

function fakeSupabase(existing: Array<{ id: string; seed_key: string; content_hash: string }>) {
  const calls = {
    inserted: [] as Array<Record<string, unknown>>,
    updated: [] as Array<{ id: unknown; values: Record<string, unknown> }>,
    deleted: [] as unknown[],
  };
  const client = {
    from: () => ({
      select: () => ({ not: async () => ({ data: existing, error: null }) }),
      insert: async (rows: Array<Record<string, unknown>>) => {
        calls.inserted.push(...rows);
        return { error: null };
      },
      update: (values: Record<string, unknown>) => ({
        eq: async (_c: string, id: unknown) => {
          calls.updated.push({ id, values });
          return { error: null };
        },
      }),
      delete: () => ({
        in: async (_c: string, ids: unknown[]) => {
          calls.deleted.push(...ids);
          return { error: null };
        },
      }),
    }),
  };
  return { client: client as unknown as SyncClient, calls };
}

const fetchMock = vi.fn<(input: string | URL | Request, init?: RequestInit) => Promise<Response>>();

describe("syncKnowledgeBase", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("OPENAI_API_KEY", "sk-test");
    fetchMock.mockReset();
    fetchMock.mockImplementation(async (_input, init) => {
      const { input } = JSON.parse(String(init?.body)) as { input: string[] };
      return Response.json({
        data: input.map((_, index) => ({ index, embedding: Array<number>(1536).fill(index / 1000) })),
      });
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("first sync embeds and inserts every generated chunk", async () => {
    const seeds = buildSeedDocuments();
    const { client, calls } = fakeSupabase([]);

    const result = await syncKnowledgeBase(client, "admin-1");

    expect(result).toEqual({ created: seeds.length, updated: 0, deleted: 0, unchanged: 0, total: seeds.length });
    expect(calls.inserted).toHaveLength(seeds.length);
    expect(calls.inserted[0]).toMatchObject({ seed_key: seeds[0].seedKey, updated_by: "admin-1" });
    expect((calls.inserted[0].embedding as number[]).length).toBe(1536);
    // batched: ≤ 64 inputs per embeddings request
    for (const [, init] of fetchMock.mock.calls) {
      expect((JSON.parse(String(init?.body)) as { input: string[] }).input.length).toBeLessThanOrEqual(64);
    }
  });

  it("re-embeds only the changed chunk and deletes chunks removed from the code", async () => {
    const seeds = buildSeedDocuments();
    const existing = seeds.map((s, i) => ({ id: `id-${i}`, seed_key: s.seedKey, content_hash: contentHash(s) }));
    existing[3] = { ...existing[3], content_hash: "outdated" };
    existing.push({ id: "id-removed", seed_key: "plan:PLAN_GONE", content_hash: "x" });
    const { client, calls } = fakeSupabase(existing);

    const result = await syncKnowledgeBase(client, "admin-1");

    expect(result).toMatchObject({ created: 0, updated: 1, deleted: 1, unchanged: seeds.length - 1 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect((JSON.parse(String(fetchMock.mock.calls[0][1]?.body)) as { input: string[] }).input).toEqual([
      embeddingInput(seeds[3]),
    ]);
    expect(calls.updated).toHaveLength(1);
    expect(calls.updated[0].id).toBe("id-3");
    expect(calls.updated[0].values.content_hash).toBe(contentHash(seeds[3]));
    expect(calls.deleted).toEqual(["id-removed"]);
    expect(calls.inserted).toHaveLength(0);
  });

  it("makes no OpenAI call when nothing changed", async () => {
    const seeds = buildSeedDocuments();
    const existing = seeds.map((s, i) => ({ id: `id-${i}`, seed_key: s.seedKey, content_hash: contentHash(s) }));
    const { client } = fakeSupabase(existing);

    const result = await syncKnowledgeBase(client, "admin-1");

    expect(result.unchanged).toBe(seeds.length);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
