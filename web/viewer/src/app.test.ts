/**
 * Placeholder unit test, so `npm test` has something to run (ticket F2).
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-21.
 */
import { describe, expect, it } from 'vitest';
import { APP_NAME } from './app';

describe('app', () => {
  it('names the viewer', () => {
    expect(APP_NAME).toBe('ShapeSpaceExplorer viewer');
  });
});
