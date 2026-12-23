/**
 * The engine worker's tasks, as a table, so that the real worker (`engine.worker.ts`) and in-process
 * stand-ins (tests, the Node validation harness) serve exactly the same ones.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-23 (ticket E5, week 5). The tasks
 * were moved here from `engine.worker.ts` (B, ticket E6; A, ticket E5).
 */
import type { TaskHandler } from '../workers/worker-runtime';
import { medoid } from './medoid';
import type { MedoidPayload } from './medoid-job';
import { SHAPEMEAN_CHUNK_TASK, shapeMeanChunk } from './stream-mean';

/** Task name → handler, for `serveTasks`. */
export const ENGINE_TASKS: Readonly<Record<string, TaskHandler>> = {
  /** One chunk's aligned sums, one per set, for `streamShapeMeans`. */
  [SHAPEMEAN_CHUNK_TASK]: shapeMeanChunk,
  /** The medoid of a set's points; see `medoid()`. */
  medoid: (payload, ctx) => {
    const { x, y } = payload as MedoidPayload;
    return medoid(new Float64Array(x), new Float64Array(y), { onProgress: (f) => ctx.progress(f) });
  },
};
