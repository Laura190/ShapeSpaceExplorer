/**
 * Builds the viewer's page. For now a placeholder heading; ticket V1 adds the scatter plot.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-21 (ticket F2).
 */

export const APP_NAME = 'ShapeSpaceExplorer viewer';

/** Replaces the contents of `root` with the viewer. */
export function mount(root: HTMLElement): void {
  const doc = root.ownerDocument;
  const heading = doc.createElement('h1');
  heading.textContent = APP_NAME;
  const status = doc.createElement('p');
  status.textContent = 'Scaffold only: the viewer arrives in ticket V1.';
  root.replaceChildren(heading, status);
}
