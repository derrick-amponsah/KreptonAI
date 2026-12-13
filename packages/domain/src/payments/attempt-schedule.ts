// Reconciliation schedule for pending payments (design review 9.3):
// about 1, 5, 15 and 60 minutes, then hourly, for up to 48 hours.
const STEPS_MIN = [1, 5, 15, 60];

export function nextCheckAt(checksDone: number, createdAt: Date): Date | null {
  const minutes = checksDone < STEPS_MIN.length ? STEPS_MIN[checksDone] : 60 * (checksDone - STEPS_MIN.length + 2);
  if (minutes > 48 * 60) return null;
  return new Date(createdAt.getTime() + minutes * 60_000);
}
