// `node scripts/client-selections.mjs <bundle> <out>`: writes the client's three proposed Explorer
// selections (U2), `src/validate/client-selections.node.ts`. Same launcher as `validate.mjs`.
//
// The harness is TypeScript and uses the viewer's own engine code. Node cannot run that code as it
// is (it has constructor parameter properties and imports without extensions), so this launcher
// loads it with Vite's `runnerImport`, which the viewer already depends on: no extra package.
//
// Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-24 (ticket U2), from B's validate.mjs.
import console from 'node:console';
import process, { argv } from 'node:process';
import { URL, fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

// Exit 3 when the harness itself fails (loading or a crash), never 1, which means a failed case.
// Updated 2026-12-23 (A's review of #73, point 3).
try {
  const cli = fileURLToPath(new URL('../src/validate/client-selections.node.ts', import.meta.url));
  const { module } = await runnerImport(cli, { logLevel: 'error' });
  process.exitCode = await module.main(argv.slice(2));
} catch (error) {
  console.error('client-selections: crashed:', error);
  process.exitCode = 3;
}
