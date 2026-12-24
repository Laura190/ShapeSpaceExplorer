/**
 * Offers text as a file to save, made in the browser (nothing is uploaded). Moved out of the group
 * editor (U6) so the Space Slicer's CSVs (U3) use the same code.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23 (U6); moved 2026-12-24 (U3).
 */

/**
 * Offers `text` as a download named `name`.
 *
 * @param name - The file name.
 * @param text - The file's text, written as UTF-8.
 * @param type - The MIME type.
 */
export function download(name: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  // Not at once: Safari and older Firefox can cancel a download whose URL is revoked straight after the
  // click (A's review of #87).
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
