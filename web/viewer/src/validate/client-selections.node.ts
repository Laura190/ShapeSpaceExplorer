/**
 * The three proposed selections for the client's Explorer check (U2's "done when"; week-6 brief A),
 * written as the Explorer's own selection CSVs, with the viewer's average of each as an SVG and its
 * reference in a summary, so the client can run `average_selection.m` on each and compare.
 *
 * ```
 * node scripts/client-selections.mjs <Experiment 1 bundle> <output folder>
 * ```
 *
 * The rules, all on `SCORE(:,1:2)` of Experiment 1 and fixed, so the files can be made again:
 * 1. **small region**: the shapes within a disc around the medoid of all shapes (the golden `all`
 *    set's reference), its radius the 60th-nearest shape's distance: 60 shapes, a small lasso;
 * 2. **one stack**: stack 46, the first siControl stack (the golden file already has stack 1);
 * 3. **large region**: the shapes left of the median of `SCORE(:,1)`, about half.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-24 (ticket U2).
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readPoints, readTrackColumns } from '../data/bundle';
import { openFsBundle } from '../data/fs-source.node';
import { readOutlineLayout } from '../data/outline-cache';
import { ENGINE_TASKS } from '../engine/engine-tasks';
import { medoid } from '../engine/medoid';
import { figureSvg, selectionCsv } from '../explorer/export';
import { averageSelection } from '../explorer/selection-average';
import { inProcessPool } from '../workers/in-process-worker';

/** The selections' file names and rules. */
export const SELECTIONS = ['1-small-region', '2-stack-46', '3-large-region'] as const;

/**
 * Writes the three selections' CSVs, the viewer's SVG of each average, and `summary.json`.
 *
 * @param args - The bundle folder and the output folder.
 * @returns The exit code: 0 done, 2 wrong arguments.
 */
export async function main(args: string[]): Promise<number> {
  if (args.length !== 2) {
    console.log('Usage: node scripts/client-selections.mjs <Experiment 1 bundle> <output folder>');
    return 2;
  }
  const [bundleDir, outDir] = args;
  const source = await openFsBundle(bundleDir);
  const points = await readPoints(source);
  const { n, score, dims, stack } = points;
  const x = Float64Array.from({ length: n }, (_, i) => score[i * dims]);
  const y = Float64Array.from({ length: n }, (_, i) => score[i * dims + 1]);

  const centre = medoid(x, y).position;
  const distances = Array.from({ length: n }, (_, i) => Math.hypot(x[i] - x[centre], y[i] - y[centre]));
  const radius = [...distances].sort((a, b) => a - b)[59];
  const median = [...x].sort((a, b) => a - b)[Math.floor(n / 2)];
  const pick = (keep: (i: number) => boolean) => Uint32Array.from({ length: n }, (_, i) => i).filter(keep);
  const sets = {
    '1-small-region': pick((i) => distances[i] <= radius),
    '2-stack-46': pick((i) => stack[i] === 46),
    '3-large-region': pick((i) => x[i] < median),
  };
  const rules = {
    '1-small-region': `SCORE(:,1:2) within ${radius.toPrecision(6)} of shape ${centre + 1} (the medoid of all shapes)`,
    '2-stack-46': 'stack 46',
    '3-large-region': `SCORE(:,1) < ${median.toPrecision(17)} (the median)`,
  };

  const tracks = await readTrackColumns(source, points.manifest);
  const layout = await readOutlineLayout(source, points.manifest);
  const pool = inProcessPool(ENGINE_TASKS);
  await mkdir(outDir, { recursive: true });
  const summary: Record<string, unknown> = {};
  try {
    for (const name of SELECTIONS) {
      const indices = sets[name];
      const csv = selectionCsv(indices, { stack, ...(tracks ?? {}) }, { dataset: points.manifest.dataset, filters: 'none', hidden: 0 });
      await writeFile(join(outDir, `${name}.csv`), csv);
      const average = await averageSelection({ pool, source, layout, score, dims }, indices);
      const title = `Viewer: average of ${average.n} shapes; reference shape ${average.reference + 1}`;
      await writeFile(join(outDir, `${name}-viewer.svg`), figureSvg({ overlay: [], reference: average.referenceOutline, mean: average.mean, title }));
      summary[name] = { rule: rules[name], shapes: average.n, viewer_reference_index: average.reference + 1, runner_up_gap: average.runnerUpGap };
      console.log(`${name}: ${average.n} shapes, reference ${average.reference + 1}`);
    }
  } finally {
    pool.terminate();
  }
  await writeFile(join(outDir, 'summary.json'), JSON.stringify({ dataset: points.manifest.dataset, index_base: 1, selections: summary }, null, 2) + '\n');
  return 0;
}
