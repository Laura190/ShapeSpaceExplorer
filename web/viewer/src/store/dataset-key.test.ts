/**
 * Tests for the dataset key (ticket U1).
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23 (ticket U1).
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { datasetKey, fnv1a } from './dataset-key';

describe('datasetKey', () => {
  it('is the first 8 hex digits of SHA-256 of id, newline, revision', async () => {
    const want = createHash('sha256').update('sse-experiment-1\n1').digest('hex').slice(0, 8);
    expect(await datasetKey('sse-experiment-1', '1')).toBe(want);
  });

  it('tells revisions and datasets apart', async () => {
    const keys = await Promise.all([datasetKey('a', '1'), datasetKey('a', '2'), datasetKey('b', '1'), datasetKey('a\n1', '')]);
    expect(new Set(keys).size).toBe(4);
  });

  it('falls back to FNV-1a, marked f, without crypto.subtle or when it refuses', async () => {
    const key = await datasetKey('sse-experiment-1', '1', null);
    expect(key).toMatch(/^f[0-9a-f]{8}$/);
    const refusing = { digest: () => Promise.reject(new DOMException('insecure', 'NotSupportedError')) } as unknown as SubtleCrypto;
    expect(await datasetKey('sse-experiment-1', '1', refusing)).toBe(key);
  });

  it('has a standard FNV-1a', () => {
    expect(fnv1a(new Uint8Array(0))).toBe(0x811c9dc5);
    expect(fnv1a(new TextEncoder().encode('a'))).toBe(0xe40c292c);
  });
});
