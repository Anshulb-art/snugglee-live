/** User-facing numbering excludes the reserved host microphone. Actions retain server IDs. */
export function microphoneLabel(serverSeat: number, host = false): string {
  return host || serverSeat === 1 ? "Host microphone" : `Mic ${serverSeat - 1}`;
}
