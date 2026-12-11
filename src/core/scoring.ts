export const ROUND_MS = 10 * 60 * 1000;
/** Points for a completed round. Rank 1 gets the full time-decayed value; later finishers get a share of it. */
export function points(elapsedMs: number, rank: number, durationMs = ROUND_MS): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0 || elapsedMs > durationMs || rank < 1) return 0;
  const decay = Math.max(0.2, 1 - elapsedMs / durationMs);
  const share = rank === 1 ? 1 : Math.max(0.25, 0.7 / rank);
  return Math.round(1000 * decay * share);
}
export const isWinner = (hasWinner: boolean) => !hasWinner;
