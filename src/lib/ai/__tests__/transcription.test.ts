import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { callTranscription } from "../providers";

function respond(status: number, body: string) {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(body, { status })));
}
const run = () => callTranscription(new Blob(["x"]), "task-1.webm");

describe("callTranscription errors", () => {
  beforeEach(() => {
    vi.stubEnv("OPENAI_API_KEY", "test-key");
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("includes OpenAI's reason on a 400", async () => {
    respond(400, JSON.stringify({ error: { message: "Audio file might be corrupted" } }));
    await expect(run()).rejects.toThrow(
      "transcription_request_failed:400: Audio file might be corrupted"
    );
  });

  it("never includes the message of a 401, which can echo part of the key", async () => {
    respond(401, JSON.stringify({ error: { message: "Incorrect API key provided: abc***xyz" } }));
    await expect(run()).rejects.toThrow(/^transcription_request_failed:401$/);
  });

  it("falls back to the status when the 400 body is unreadable", async () => {
    respond(400, "<html>");
    await expect(run()).rejects.toThrow(/^transcription_request_failed:400$/);
  });

  it("retries audio rejected with a 400 on whisper-1", async () => {
    const sent: FormData[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: { body: FormData }) => {
        sent.push(init.body);
        return sent.length === 1
          ? new Response("{}", { status: 400 })
          : new Response(JSON.stringify({ text: "Bonjour" }), { status: 200 });
      })
    );
    vi.spyOn(console, "warn").mockImplementation(() => {});

    const result = await callTranscription(
      new Blob(["x"], { type: "audio/webm;codecs=opus" }),
      "task-1.webm"
    );

    expect(result).toMatchObject({ text: "Bonjour", model: "whisper-1" });
    expect(sent.map((f) => f.get("model"))).toEqual(["gpt-4o-mini-transcribe", "whisper-1"]);
    expect((sent[1].get("file") as File).type).toBe("audio/webm");
  });

  it("does not retry other failures", async () => {
    respond(500, "");
    await expect(run()).rejects.toThrow(/^transcription_request_failed:500$/);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
