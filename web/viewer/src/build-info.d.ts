// The build's version and commit, set by vite.config.ts's `define` and shown in the status strip.
// Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-26 (week 9, P5 preparation).
interface ImportMetaEnv {
  readonly VITE_SSE_VERSION: string;
  readonly VITE_SSE_COMMIT: string;
}
