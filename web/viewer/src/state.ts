/**
 * The bundle loading, for the check pages (`check-scatter.tsx`). The app's store is `store/store.ts`
 * (ticket U1); this file only re-exports the part the check pages use, under the names they use.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-22 (ticket V1).
 * Updated 2026-12-23 by Claude (Opus 5.5, claude-opus-5-5), working as A (ticket E1): opens any
 * of L1's folders through a DataSource; opening another bundle cancels the read in progress.
 * Updated 2026-12-23 by Claude (Opus 5.5, claude-opus-5-5), working as B (ticket U1): moved into
 * `store/store.ts`; re-exported here.
 */
export { bundle as load, describeError, openFolder, type LoadState } from './store/store';
