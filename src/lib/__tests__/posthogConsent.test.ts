import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CONSENT_COOKIE_NAME, createConsent, serializeConsent } from "@/lib/consent/consent";

const posthogMock = vi.hoisted(() => ({
  init: vi.fn(),
  capture: vi.fn(),
  identify: vi.fn(),
  has_opted_out_capturing: vi.fn(() => false),
  opt_in_capturing: vi.fn(),
  opt_out_capturing: vi.fn(),
  stopSessionRecording: vi.fn(),
}));

vi.mock("posthog-js", () => ({ default: posthogMock }));

function stubBrowser(cookie: string) {
  const store = new Map<string, string>();
  const storage = {
    get length() {
      return store.size;
    },
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
  vi.stubGlobal("document", { cookie });
  vi.stubGlobal("window", {
    location: { protocol: "https:", hostname: "objectif4c2.com" },
    localStorage: storage,
    sessionStorage: storage,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  });
}

async function loadModule() {
  vi.resetModules();
  return import("@/lib/posthog");
}

describe("PostHog consent gate", () => {
  const fetchMock = vi.fn(async () => ({ json: async () => ({ key: "phc_test", host: "https://eu.i.posthog.com" }) }));

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("does nothing on the server (no window)", async () => {
    const { initPostHog } = await loadModule();
    await expect(initPostHog()).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(posthogMock.init).not.toHaveBeenCalled();
  });

  it("does not load PostHog before the visitor answers", async () => {
    stubBrowser("theme=dark");
    const { initPostHog, capture } = await loadModule();
    await expect(initPostHog()).resolves.toBeNull();
    capture("simulation_started");
    await Promise.resolve();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(posthogMock.init).not.toHaveBeenCalled();
    expect(posthogMock.capture).not.toHaveBeenCalled();
  });

  it("does not load PostHog after a refusal", async () => {
    stubBrowser(`${CONSENT_COOKIE_NAME}=${serializeConsent(createConsent(false))}`);
    const { initPostHog } = await loadModule();
    await expect(initPostHog()).resolves.toBeNull();
    expect(posthogMock.init).not.toHaveBeenCalled();
  });

  it("loads PostHog once after an accept, and lifts an earlier opt-out", async () => {
    stubBrowser(`${CONSENT_COOKIE_NAME}=${serializeConsent(createConsent(true))}`);
    posthogMock.has_opted_out_capturing.mockReturnValueOnce(true);
    const { initPostHog } = await loadModule();
    const client = await initPostHog();
    await initPostHog();
    expect(client).not.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(posthogMock.init).toHaveBeenCalledTimes(1);
    expect(posthogMock.opt_in_capturing).toHaveBeenCalledWith({ captureEventName: false });
  });

  it("opts out and wipes ph_ storage when consent is withdrawn", async () => {
    stubBrowser(`${CONSENT_COOKIE_NAME}=${serializeConsent(createConsent(true))}`);
    const { initPostHog, disablePostHog } = await loadModule();
    await initPostHog();
    const win = globalThis.window as unknown as { localStorage: Storage };
    win.localStorage.setItem("ph_phc_test_posthog", "{}");
    win.localStorage.setItem("__ph_opt_in_out_phc_test", "0");
    win.localStorage.setItem("theme", "dark");

    disablePostHog();
    await new Promise((r) => setTimeout(r, 0));

    expect(posthogMock.opt_out_capturing).toHaveBeenCalledTimes(1);
    expect(posthogMock.stopSessionRecording).toHaveBeenCalledTimes(1);
    expect(win.localStorage.getItem("ph_phc_test_posthog")).toBeNull();
    expect(win.localStorage.getItem("__ph_opt_in_out_phc_test")).toBe("0");
    expect(win.localStorage.getItem("theme")).toBe("dark");
  });
});
