// X0's chunk-size decision (week 3, brief B task 2): chunk and slot read times from C's three
// Experiment 3 variant bundles (chunk sizes 512, 1,024 and 2,048; C4), opened as local folders on the
// check page, in each engine.
//
// Needs C's chunk lists (`web/converter/docs/size-report-chunks.json` from C4, or the file named in
// CHUNK_LISTS) and the bundles they name. Skipped when either is missing, so it never runs in CI.
// Each result is logged as a line starting `X0 ` and attached; with CHUNK_READS_OUT set, also written
// there as JSON.
//
// Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23 (week 3, X0).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

/** One bundle's entry in C's chunk lists. */
interface BundleLists {
  bundle: string;
  chunk_size: number;
  chunks: number;
  selections: Record<string, { shapes: number; chunks: number[]; shape_indices?: number[] }>;
}

/** The page-side plan (see `ChunkReadPlan` in src/check/chunk-reads.ts). */
interface Plan {
  selections: { name: string; chunks: number[]; shapes?: number[]; stack?: number }[];
}

/** The page's global scope; the cast is written inside the `page.evaluate` callback (only its source is sent). */
type PageScope = { chunkReads: { measure(plan: Plan): Promise<unknown> } };

const LISTS = process.env.CHUNK_LISTS ?? join(import.meta.dirname, '..', '..', 'converter', 'docs', 'size-report-chunks.json');
const lists: BundleLists[] = existsSync(LISTS) ? (JSON.parse(readFileSync(LISTS, 'utf8')) as BundleLists[]) : [];
const OUT = process.env.CHUNK_READS_OUT;

/**
 * The plan for one bundle: whole-chunk reads for every selection; single-slot reads for the stack
 * (by its stack number) and for the random set (by C's shape indices), as C asked.
 */
function planFor(entry: BundleLists): Plan {
  return {
    selections: Object.entries(entry.selections).map(([name, sel]) => {
      const stack = /^stack (\d+)/.exec(name);
      if (stack !== null) return { name, chunks: sel.chunks, stack: Number(stack[1]) };
      if (sel.shape_indices !== undefined) return { name, chunks: sel.chunks, shapes: sel.shape_indices };
      return { name, chunks: sel.chunks };
    }),
  };
}

test.describe('chunk read times for X0', () => {
  test.skip(lists.length === 0, `needs C's chunk lists (${LISTS})`);

  for (const entry of lists) {
    test(`chunk size ${entry.chunk_size}`, async ({ page, browserName }, testInfo) => {
      test.skip(!existsSync(join(entry.bundle, 'manifest.json')), `needs the bundle ${entry.bundle}`);
      test.setTimeout(600_000);
      await page.goto('check-folder.html');
      await page.locator('#folder-input').setInputFiles(entry.bundle);
      await expect(page.locator('#status')).toHaveText('Done.', { timeout: 120_000 });

      const plan = planFor(entry);
      const result = (await page.evaluate((p) => (globalThis as unknown as PageScope).chunkReads.measure(p), plan)) as {
        chunkCount: number;
        selections: { name: string; slots?: { shapes: number } }[];
      };
      expect(result.chunkCount).toBe(entry.chunks);
      const stackSel = result.selections.find((s) => s.name.startsWith('stack'));
      const wantStack = Object.entries(entry.selections).find(([n]) => n.startsWith('stack'))?.[1].shapes;
      expect(stackSel?.slots?.shapes).toBe(wantStack); // the stack found in points/stack.u16 is C's

      const record = { browser: browserName, version: page.context().browser()?.version(), ...result };
      console.log(`X0 ${JSON.stringify({ browser: browserName, chunkSize: entry.chunk_size })}`);
      await testInfo.attach(`chunk reads ${entry.chunk_size}`, { body: JSON.stringify(record, null, 2), contentType: 'application/json' });
      if (OUT !== undefined) {
        mkdirSync(OUT, { recursive: true });
        writeFileSync(join(OUT, `${browserName}-${entry.chunk_size}.json`), JSON.stringify(record, null, 2));
      }
    });
  }
});
