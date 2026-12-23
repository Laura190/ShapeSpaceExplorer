/**
 * The engine's worker (ticket E6): runs the jobs that are too slow for the main thread. For now, the
 * medoid; E4 and E5 add the averaging jobs.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-22 (ticket E6).
 */
import { serveTasks } from '../workers/worker-runtime';
import { medoid } from './medoid';
import type { MedoidPayload } from './medoid-job';

serveTasks({
  /** The medoid of a set's points; see `medoid()`. */
  medoid: (payload, ctx) => {
    const { x, y } = payload as MedoidPayload;
    return medoid(new Float64Array(x), new Float64Array(y), { onProgress: (f) => ctx.progress(f) });
  },
});
