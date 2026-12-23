/**
 * The engine's worker (ticket E6): runs the jobs that are too slow for the main thread. For now, the
 * medoid, and E5's chunk sums for streamed averages.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-22 (ticket E6).
 * Updated by Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-23 (ticket E5): the
 * `shapemean-chunk` task.
 */
import { serveTasks } from '../workers/worker-runtime';
import { medoid } from './medoid';
import type { MedoidPayload } from './medoid-job';
import { SHAPEMEAN_CHUNK_TASK, shapeMeanChunk } from './stream-mean';

serveTasks({
  /** One chunk's aligned sums, for `streamShapeMean`. */
  [SHAPEMEAN_CHUNK_TASK]: shapeMeanChunk,
  /** The medoid of a set's points; see `medoid()`. */
  medoid: (payload, ctx) => {
    const { x, y } = payload as MedoidPayload;
    return medoid(new Float64Array(x), new Float64Array(y), { onProgress: (f) => ctx.progress(f) });
  },
});
