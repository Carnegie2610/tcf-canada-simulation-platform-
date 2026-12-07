/**
 * Formats a duration in seconds as French exam wording: "2 min", "30 s",
 * "1 min 30 s". Rounds to the nearest second and never returns an empty string.
 */
export function formatDurationFr(totalSeconds: number): string {
  const safe = Number.isFinite(totalSeconds) ? Math.max(0, Math.round(totalSeconds)) : 0;
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;

  if (minutes === 0) return `${seconds} s`;
  if (seconds === 0) return `${minutes} min`;
  return `${minutes} min ${seconds} s`;
}

/** Tâche 2 is the task where students are told their preparation time up front. */
export const PREP_NOTICE_TASK_NUMBERS: readonly number[] = [2];

export function shouldShowPrepNotice(taskNumber: number, prepTimeSeconds: number): boolean {
  return PREP_NOTICE_TASK_NUMBERS.includes(taskNumber) && prepTimeSeconds > 0;
}
