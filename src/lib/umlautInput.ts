import { UMLAUT_REVERSE, UMLAUT_SHORTCUTS } from "./text";

/** Replace [start, end) in a textarea, keeping the browser's undo history. */
export function insertAt(ta: HTMLTextAreaElement, start: number, end: number, insert: string) {
  ta.focus();
  ta.setSelectionRange(start, end);
  if (!document.execCommand?.("insertText", false, insert)) {
    ta.setRangeText(insert, start, end, "end");
    ta.dispatchEvent(new Event("input", { bubbles: true }));
  }
}

/**
 * Typing `"` straight after a, o, u (or A, O, U, s) turns it into ä, ö, ü (Ä, Ö, Ü, ß).
 * Pressing `"` again right away undoes it (ö → o"), so quotes still work.
 * Uses beforeinput rather than keydown so it works with any keyboard layout.
 * Returns a cleanup function.
 */
export function attachUmlautShortcuts(ta: HTMLTextAreaElement): () => void {
  let lastConversion: number | null = null;

  const onBeforeInput = (e: InputEvent) => {
    if (e.inputType !== "insertText" || e.data !== '"') {
      if (e.inputType !== "historyUndo") lastConversion = null;
      return;
    }
    const pos = ta.selectionStart;
    if (pos !== ta.selectionEnd || pos === 0) return;
    const prev = ta.value[pos - 1];

    if (lastConversion === pos && UMLAUT_REVERSE[prev]) {
      e.preventDefault();
      lastConversion = null;
      insertAt(ta, pos - 1, pos, UMLAUT_REVERSE[prev] + '"');
      return;
    }
    const umlaut = UMLAUT_SHORTCUTS[prev];
    if (umlaut) {
      e.preventDefault();
      insertAt(ta, pos - 1, pos, umlaut);
      lastConversion = pos;
    }
  };

  ta.addEventListener("beforeinput", onBeforeInput);
  return () => ta.removeEventListener("beforeinput", onBeforeInput);
}
