import { afterEach, describe, expect, it, vi } from "vitest";
import { saveDraft, submitAttempt } from "../submitAttempt";

const URL_ = "/api/student/combination-submissions/s1";
const mockFetch = (...steps: Array<number | Error>) => {
  const fn = vi.fn(async (_url: string, _init?: RequestInit) => {
    const step = steps.shift();
    if (step instanceof Error) throw step;
    return new Response("{}", { status: step });
  });
  vi.stubGlobal("fetch", fn);
  return fn;
};

afterEach(() => vi.unstubAllGlobals());

describe("submitAttempt", () => {
  it("saves the text, then locks the attempt", async () => {
    const fetchMock = mockFetch(200, 200);
    expect(await submitAttempt(URL_, { a: 1 })).toBe(true);
    expect(fetchMock.mock.calls.map(([url, init]) => [url, init?.method])).toEqual([
      [URL_, "PATCH"],
      [`${URL_}/submit`, "POST"],
    ]);
  });

  it("never locks an attempt whose text was not saved", async () => {
    for (const failure of [new TypeError("Failed to fetch"), 500]) {
      const fetchMock = mockFetch(failure);
      expect(await submitAttempt(URL_, {})).toBe(false);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    }
  });

  it("reports a failed lock instead of throwing", async () => {
    mockFetch(200, new TypeError("Load failed"));
    expect(await submitAttempt(URL_, {})).toBe(false);
    mockFetch(200, 500);
    expect(await submitAttempt(URL_, {})).toBe(false);
  });
});

describe("saveDraft", () => {
  it("resolves to whether the server accepted the draft", async () => {
    mockFetch(200);
    expect(await saveDraft(URL_, {})).toBe(true);
    mockFetch(new TypeError("Failed to fetch"));
    expect(await saveDraft(URL_, {})).toBe(false);
  });
});
