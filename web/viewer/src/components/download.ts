/**
 * Offers a file to save, made in the browser (nothing is uploaded). One helper for every download in
 * the viewer: the group editor's `groups.json` (U6), the Explorer's CSV, SVG and PNG (U2) and the Space
 * Slicer's CSVs (U3).
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23 (U6); moved 2026-12-24 (U3).
 * Updated 2026-12-24 by Claude (Opus 5.5, claude-opus-5-5), working as B: merged with U2's
 * `explorer/save.ts` `download` (agreed in B's review of U2, point 2a): takes a `Blob`, and puts the
 * link in the document before clicking it, as Firefox wants.
 */

/**
 * Offers `data` as a download named `name`.
 *
 * @param data - The contents; its `type` is the MIME type.
 * @param name - The file name.
 */
export function download(data: Blob, name: string): void {
  const url = URL.createObjectURL(data);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  // Not at once: Safari and older Firefox can cancel a download whose URL is revoked straight after the
  // click (A's review of #87).
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Offers text as a download, written as UTF-8.
 *
 * @param text - The file's text.
 * @param name - The file name.
 * @param type - The MIME type.
 */
export const downloadText = (text: string, name: string, type: string): void => download(new Blob([text], { type }), name);
