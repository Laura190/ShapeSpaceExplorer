/**
 * Entry point: renders the viewer into the page's #app element.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-21 (F2), 2026-12-22 (V1).
 * Updated 2026-12-23 by Claude (Opus 5.5, claude-opus-5-5), working as B (ticket U1): keeps the URL
 * hash in step with the view settings.
 * Updated 2026-12-24 by Claude (Opus 5.5, claude-opus-5-5), working as A (ticket U2): the open bundle's
 * engine (one worker pool for every view).
 * Updated 2026-12-25 by Claude (Opus 5.5, claude-opus-5-5), working as A (week 8): read-only figures on
 * `window.sseViewer` for the performance script.
 */
import { render } from 'preact';
import { App } from './app';
import { exposeDiagnostics } from './status/diagnostics';
import { followBundle } from './store/engine';
import { syncHash } from './store/store';
import './style.css';

const root = document.querySelector<HTMLElement>('#app');
if (root === null) {
  throw new Error('index.html has no #app element');
}
render(<App />, root);
syncHash();
followBundle();
exposeDiagnostics();
