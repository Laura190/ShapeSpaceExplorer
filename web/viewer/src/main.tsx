/**
 * Entry point: renders the viewer into the page's #app element.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-21 (F2), 2026-12-22 (V1).
 */
import { render } from 'preact';
import { App } from './app';
import './style.css';

const root = document.querySelector<HTMLElement>('#app');
if (root === null) {
  throw new Error('index.html has no #app element');
}
render(<App />, root);
