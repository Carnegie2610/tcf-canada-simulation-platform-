/**
 * Sends a request the student's work depends on. Throws on a dropped connection
 * AND on an error status, so a caller can never mistake a refused save for a
 * successful one and delete the local copy.
 */
async function send(url: string, method: "PATCH" | "POST", body?: unknown): Promise<void> {
  const res = await fetch(url, {
    method,
    ...(body === undefined
      ? {}
      : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
  });
  if (!res.ok) throw new Error(`request_failed:${res.status}`);
}

/** Autosave. Resolves to false when nothing was saved; never throws. */
export async function saveDraft(attemptUrl: string, draft: unknown): Promise<boolean> {
  try {
    await send(attemptUrl, "PATCH", draft);
    return true;
  } catch {
    return false;
  }
}

/**
 * Saves the final text, then locks the attempt. Resolves to true only when the
 * server accepted both steps; never throws. Safe to call again after a failure.
 */
export async function submitAttempt(attemptUrl: string, draft: unknown): Promise<boolean> {
  if (!(await saveDraft(attemptUrl, draft))) return false;
  try {
    await send(`${attemptUrl}/submit`, "POST");
    return true;
  } catch {
    return false;
  }
}
