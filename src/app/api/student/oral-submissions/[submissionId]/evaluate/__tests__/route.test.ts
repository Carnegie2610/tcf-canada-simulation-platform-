import { beforeEach, describe, expect, it, vi } from "vitest";

const tables: Record<string, unknown> = {
  oral_submissions: {
    id: "sub-1",
    user_id: "user-1",
    oral_combination_id: "combo-1",
    is_completed: true,
    audio_path_task_1: "user-1/sub-1/task-1.webm",
    audio_path_task_2: "user-1/sub-1/task-2.webm",
    audio_path_task_3: "user-1/sub-1/task-3.webm",
  },
  oral_evaluations: null,
  profiles: { ai_corrections_enabled: true },
  oral_combinations: {
    id: "combo-1",
    title: "Combinaison 1",
    exam_type: "TCF",
    tasks: Object.fromEntries(
      ["tache_1", "tache_2", "tache_3"].map((k) => [
        k,
        { question: `Question ${k}`, prepTimeSeconds: 0, speakingTimeSeconds: 120 },
      ])
    ),
  },
  ai_prompts: null,
};
const inserts: Record<string, unknown> = {};

function fakeFrom(table: string) {
  let row: unknown = tables[table];
  const query = {
    select: () => query,
    eq: () => query,
    update: () => query,
    insert: (value: unknown) => {
      inserts[table] = value;
      row = value;
      return query;
    },
    single: async () => ({ data: row, error: null }),
    maybeSingle: async () => ({ data: row, error: null }),
    then: (resolve: (v: { error: null }) => unknown) => resolve({ error: null }),
  };
  return query;
}

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "user-1" } } }) },
    from: fakeFrom,
  }),
}));

let audio: Record<string, Blob>;
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    from: fakeFrom,
    storage: {
      from: () => ({
        download: async (path: string) => ({ data: audio[path.split("/").pop()!], error: null }),
      }),
    },
  }),
}));

const callTranscription = vi.fn(async (_blob: Blob, _filename: string) => ({
  text: "Bonjour",
  provider: "openai",
  model: "stt",
  durationMs: 1,
}));
const SCORES: Record<string, string> = { "1": "3/4", "2": "5/7", "3": "6/9" };
const callAI = vi.fn(async (_system: string, user: string) => {
  const n = /UNIQUEMENT la Tâche (\d)/.exec(user)![1];
  return {
    text: JSON.stringify({
      score: SCORES[n],
      consigne: "c",
      transcript: "t",
      comprehension_du_sujet: "x",
      respect_de_methodologie: "x",
      niveau_linguistique: "x",
      fluidite: "x",
      prononciation_et_intonation: "x",
      appreciation_generale: "x",
      pertinence_verdict: "x",
      points_forts: [],
      priorites_a_travailler: [],
      erreurs_recurrentes: [],
      registre_et_tonalite: "x",
      connecteurs_logiques: { utilises: [], manquants: [] },
      exercice_recommande: "x",
      comparaison_niveau_vise: "x",
    }),
    provider: "openai",
    model: "llm",
    durationMs: 1,
  };
});
vi.mock("@/lib/ai/providers", () => ({
  callTranscription: (blob: Blob, filename: string) => callTranscription(blob, filename),
  callAI: (system: string, user: string) => callAI(system, user),
}));
const logPipelineError = vi.fn(async (_input: Record<string, unknown>) => {});
vi.mock("@/lib/logging/pipelineErrorLog", () => ({
  logPipelineError: (input: Record<string, unknown>) => logPipelineError(input),
}));

const { POST } = await import("../route");
const evaluate = () =>
  POST(new Request("https://x.test", { method: "POST" }), {
    params: Promise.resolve({ submissionId: "sub-1" }),
  });

describe("POST oral evaluate", () => {
  beforeEach(() => {
    audio = {
      "task-1.webm": new Blob(["a"]),
      "task-2.webm": new Blob(["b"]),
      "task-3.webm": new Blob(["c"]),
    };
    for (const key of Object.keys(inserts)) delete inserts[key];
    callTranscription.mockClear();
    callAI.mockClear();
    logPipelineError.mockClear();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("scores an empty recording 0 without calling OpenAI and still grades the others", async () => {
    audio["task-2.webm"] = new Blob([]);

    const res = await evaluate();

    expect(res.status).toBeLessThan(300);
    expect(callTranscription.mock.calls.map(([, name]) => name)).toEqual([
      "task-1.webm",
      "task-3.webm",
    ]);
    expect(callAI).toHaveBeenCalledTimes(2);
    expect(inserts.oral_evaluations).toMatchObject({
      global_score: 9,
      task_2_evaluation: { score: "0/7" },
    });
    // Only real calls are logged: 2 transcriptions + 2 scorings.
    expect(inserts.ai_api_calls).toHaveLength(4);
    expect(logPipelineError).not.toHaveBeenCalled();
  });

  it("does not score a rejected non-empty recording: the evaluation stays retryable", async () => {
    callTranscription.mockImplementation(async (_blob, name) => {
      if (name === "task-2.webm") throw new Error("transcription_request_failed:400: corrupted");
      return { text: "Bonjour", provider: "openai", model: "stt", durationMs: 1 };
    });

    expect((await evaluate()).status).toBe(502);
    expect(inserts.oral_evaluations).toBeUndefined();
    expect(logPipelineError.mock.calls[0][0]).toMatchObject({
      errorMessage: "transcription_request_failed:400: corrupted",
    });
  });
});
