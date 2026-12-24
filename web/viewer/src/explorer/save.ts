/**
 * Saving the Explorer's exports in the browser (ticket U2): the PNG drawn from the SVG, and downloads.
 * Kept apart from `export.ts`, which also runs in Node.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-24 (ticket U2).
 */

/**
 * Draws an SVG document into a PNG (browser only).
 *
 * @param svg - From `figureSvg`.
 * @param width - Pixels.
 * @param height - Pixels.
 * @param scale - Device pixels per pixel (default 2, for print).
 * @returns The PNG.
 * @throws `Error` if the browser cannot draw it.
 */
export async function svgToPng(svg: string, width: number, height: number, scale = 2): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext('2d');
    if (ctx === null) throw new Error('This browser cannot draw a PNG here');
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob === null ? reject(new Error('The PNG could not be made')) : resolve(blob)), 'image/png'),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Saves a file through the browser's download.
 *
 * @param data - The contents.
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
  // 10 s, not 1: Safari and older Firefox can cancel a download whose URL is revoked sooner (A's review of #87).
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

