/**
 * Tests for recently opened folders (ticket U1): newest first, at most five, one per dataset, and the
 * permission check.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23 (ticket U1).
 */
import { describe, expect, it } from 'vitest';
import { listRecent, MAX_RECENT, MemoryRecentStore, rememberFolder, requestRead, type RecentFolder } from './recent';

const handle = (overrides: Partial<Record<'queryPermission' | 'requestPermission' | 'values', unknown>> = {}) =>
  ({
    name: 'bundle',
    queryPermission: () => Promise.resolve('prompt'),
    requestPermission: () => Promise.resolve('granted'),
    values: () => ({ next: () => Promise.resolve({ done: true, value: undefined }) }),
    ...overrides,
  }) as unknown as FileSystemDirectoryHandle;

const entry = (key: string, openedAt: number): RecentFolder => ({ key, handle: handle(), title: `T ${key}`, shapes: 10, openedAt });

describe('the recent list', () => {
  it('keeps the newest five, newest first', async () => {
    const store = new MemoryRecentStore();
    for (let k = 0; k < 7; k++) await rememberFolder(store, entry(`k${k}`, 1000 + k));
    const list = await listRecent(store);
    expect(list).toHaveLength(MAX_RECENT);
    expect(list.map((e) => e.key)).toEqual(['k6', 'k5', 'k4', 'k3', 'k2']);
    expect(await store.all()).toHaveLength(MAX_RECENT);
  });

  it('keeps one entry per dataset: the newest folder wins', async () => {
    const store = new MemoryRecentStore();
    await rememberFolder(store, { ...entry('same', 1), title: 'first copy' });
    await rememberFolder(store, { ...entry('same', 2), title: 'second copy' });
    expect((await listRecent(store)).map((e) => e.title)).toEqual(['second copy']);
  });
});

describe('requestRead', () => {
  it('asks for permission when needed, and checks the folder is still there', async () => {
    expect(await requestRead(handle())).toBeNull();
    expect(await requestRead(handle({ queryPermission: () => Promise.resolve('granted'), requestPermission: () => Promise.reject(new Error('not asked')) }))).toBeNull();
  });

  it('reports a refusal and a folder that has gone', async () => {
    expect(await requestRead(handle({ requestPermission: () => Promise.resolve('denied') }))).toBe('denied');
    const gone = handle({ values: () => ({ next: () => Promise.reject(new DOMException('gone', 'NotFoundError')) }) });
    expect(await requestRead(gone)).toBe('gone');
  });
});
