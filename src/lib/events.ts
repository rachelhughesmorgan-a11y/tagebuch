// Tell the sidebar (and anything else listening) that entries changed.
const ENTRIES_CHANGED = "tagebuch:entries-changed";

export function announceEntriesChanged() {
  window.dispatchEvent(new Event(ENTRIES_CHANGED));
}

export function onEntriesChanged(fn: () => void): () => void {
  window.addEventListener(ENTRIES_CHANGED, fn);
  return () => window.removeEventListener(ENTRIES_CHANGED, fn);
}
