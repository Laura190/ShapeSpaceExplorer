/**
 * Entry point: finds the page's #app element and mounts the viewer in it.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-21 (ticket F2).
 */
import { mount } from './app';

const root = document.querySelector<HTMLElement>('#app');
if (root === null) {
  throw new Error('index.html has no #app element');
}
mount(root);
