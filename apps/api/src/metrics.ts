// Bounded process counters only. No user identifiers, links or board contents.
const counters = { connections: 0, reconnects: 0, saves: 0, failures: 0 };
const samples: number[] = [];
export function connectionOpened() {
  counters.connections++;
}
export function reconnected() {
  counters.reconnects++;
}
export function saved(start: number, success: boolean) {
  const ms = Math.round(performance.now() - start);
  if (success) counters.saves++;
  else counters.failures++;
  samples.push(ms);
  if (samples.length > 128) samples.shift();
  if (!success || ms > 1000)
    console.warn(
      JSON.stringify({ event: success ? "slow-save" : "save-failed", ms }),
    );
}
export function metrics() {
  const sorted = samples.slice().sort((a, b) => a - b);
  return {
    ...counters,
    saveP95Ms: sorted[Math.ceil(sorted.length * 0.95) - 1] ?? null,
    reconnectRatio: counters.connections
      ? counters.reconnects / counters.connections
      : 0,
    uptimeSeconds: Math.floor(process.uptime()),
  };
}
