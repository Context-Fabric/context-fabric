/** Tell the server that the interface runs in this page, or failed (for the log). */
export function reportPage(state: "started" | "error", message = ""): void {
  fetch("/api/page", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ state, message }),
  }).catch(() => {
    // only the log misses it
  });
}

/**
 * The address without the version the program's window adds to it (`/?_v=0.1.6`,
 * against pages kept from an earlier version; cfabric_browser/window.py).
 * Null when there is none.
 */
export function withoutVersion(location: { pathname: string; search: string }): string | null {
  const params = new URLSearchParams(location.search);
  if (!params.has("_v")) return null;
  params.delete("_v");
  const rest = params.toString();
  return location.pathname + (rest ? `?${rest}` : "");
}
