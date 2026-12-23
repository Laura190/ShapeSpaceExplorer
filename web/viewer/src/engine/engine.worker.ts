/**
 * The engine's worker (ticket E6): runs the jobs that are too slow for the main thread. Its tasks are
 * the table in `engine-tasks.ts`: the medoid, and E5's chunk sums for streamed averages.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-22 (ticket E6).
 * Updated by Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-23 (ticket E5): the
 * `shapemean-chunk` task; in week 5 the tasks moved to `engine-tasks.ts`.
 */
import { serveTasks } from '../workers/worker-runtime';
import { ENGINE_TASKS } from './engine-tasks';

serveTasks(ENGINE_TASKS);
