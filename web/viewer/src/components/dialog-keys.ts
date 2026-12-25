/**
 * Keyboard rules shared by the viewer's modal dialogs (tickets R1 and R5): R1's cost dialog and the
 * group editor.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-25 (tickets R1, R5; moved here from
 * `AverageView.tsx` for the group editor).
 */

/**
 * Keeps the Escape that closed a dialog from also clearing the selection: regl-scatterplot deselects on
 * an Escape *keyup* on `window` (`deselectOnEscape`), and the dialog has closed on the keydown, so the
 * keyup would reach it. The next Escape keyup is stopped in the capture phase on `window`, which runs
 * before the plot's listener. Found by the R1 e2e test; the group editor had the same problem (week-8 log, R5).
 */
export function swallowEscapeKeyUp(): void {
  const swallow = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    stop();
  };
  const stop = (): void => {
    window.removeEventListener('keyup', swallow, true);
    clearTimeout(timer);
  };
  window.addEventListener('keyup', swallow, true);
  // A keyup that never comes (focus left the window) must not swallow a later Escape.
  const timer = setTimeout(stop, 1000);
}
