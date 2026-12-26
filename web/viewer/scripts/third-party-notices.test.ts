// Tests for the third-party notices (scripts/third-party-notices.ts). The e2e test in
// e2e/status-strip.spec.ts checks the file a real build writes.
// Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-26 (week 9, P5 preparation).
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { licenceText, noticesText, packagePathOf, productionPackages, thirdPartyNotices, type Lockfile } from './third-party-notices';

const root = join(import.meta.dirname, '..');
const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8')) as Lockfile;
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { dependencies: Record<string, string>; devDependencies: Record<string, string> };

describe('productionPackages', () => {
  const packages = productionPackages(lock);
  const names = new Set(packages.map((p) => p.name));

  it('lists every direct production dependency', () => {
    for (const name of Object.keys(pkg.dependencies)) expect(names, name).toContain(name);
  });

  it('lists the packages they depend on, nested copies included', () => {
    expect(names).toContain('regl'); // regl-scatterplot's
    expect(names).toContain('@preact/signals-core'); // @preact/signals'
    expect(packages.some((p) => p.path === 'node_modules/regl-scatterplot/node_modules/earcut')).toBe(true);
  });

  it('leaves out development dependencies and the viewer itself', () => {
    for (const name of Object.keys(pkg.devDependencies)) expect(names, name).not.toContain(name);
    expect(names).not.toContain('sse-viewer');
  });

  it('refuses an old lockfile', () => {
    expect(() => productionPackages({ lockfileVersion: 1, packages: {} })).toThrow(/version 2/);
  });

  it('every production package has a licence file', () => {
    const missing = packages.filter((p) => licenceText(join(root, p.path)) === null).map((p) => p.name);
    expect(missing).toEqual([]);
  });
});

describe('packagePathOf', () => {
  it('finds a package, a scoped package and a nested copy', () => {
    expect(packagePathOf('/r/web/viewer/node_modules/preact/dist/preact.module.js')).toBe('node_modules/preact');
    expect(packagePathOf('/r/node_modules/@preact/signals/dist/signals.mjs?v=1')).toBe('node_modules/@preact/signals');
    expect(packagePathOf('/r/node_modules/regl-scatterplot/node_modules/earcut/src/earcut.js')).toBe('node_modules/regl-scatterplot/node_modules/earcut');
    expect(packagePathOf('/r/node_modules/@a/b/node_modules/@c/d/x.js')).toBe('node_modules/@a/b/node_modules/@c/d');
  });

  it("returns null for the viewer's own code and virtual modules", () => {
    expect(packagePathOf('/r/web/viewer/src/app.tsx')).toBeNull();
    expect(packagePathOf('\0vite/modulepreload-polyfill.js')).toBeNull();
  });
});

describe('licenceText and noticesText', () => {
  it('reads LICENSE, LICENCE.md and COPYING alike, and nothing else', () => {
    const dir = mkdtempSync(join(tmpdir(), 'notices-'));
    writeFileSync(join(dir, 'LICENCE.md'), 'Copyright (c) A\r\n');
    writeFileSync(join(dir, 'README.md'), 'not a licence');
    expect(licenceText(dir)).toBe('Copyright (c) A');
    expect(licenceText(mkdtempSync(join(tmpdir(), 'notices-')))).toBeNull();
  });

  it('names each package, its version and licence, with its text', () => {
    const text = noticesText([
      { path: 'node_modules/a', name: 'a', version: '1.0.0', licence: 'MIT', text: 'MIT text of a' },
      { path: 'node_modules/b', name: 'b', version: '2.0.0', licence: 'ISC', text: 'ISC text of b' },
    ]);
    expect(text).toContain('Packages: a 1.0.0, b 2.0.0.');
    expect(text).toContain('a 1.0.0 (MIT)\n');
    expect(text).toContain('ISC text of b\n');
    expect(text).toMatch(/GNU General Public License, version 2 or\nlater/);
  });
});

describe('the build step', () => {
  /** Runs the plugin's generateBundle on a fake bundle; returns what it emitted, or throws its error. */
  function run(moduleIds: string[]): string {
    const plugin = thirdPartyNotices(root);
    let emitted = '';
    const context = {
      error: (message: string) => {
        throw new Error(message);
      },
      emitFile: (file: { source: string }) => {
        emitted = file.source;
        return 'id';
      },
    };
    const bundle = { 'main.js': { type: 'chunk', modules: Object.fromEntries(moduleIds.map((id) => [id, {}])) } };
    (plugin.generateBundle as unknown as (this: typeof context, o: unknown, b: unknown) => void).call(context, {}, bundle);
    return emitted;
  }

  it('writes a notice for every production package', () => {
    const text = run([join(root, 'node_modules/preact/dist/preact.module.js'), join(root, 'src/main.tsx')]);
    for (const p of productionPackages(lock)) expect(text, p.name).toContain(`${p.name} ${p.version} (${p.licence})`);
  });

  it('fails when the app bundles a development dependency', () => {
    expect(() => run([join(root, 'node_modules/ajv/dist/ajv.js')])).toThrow(/not installed for production.*node_modules\/ajv/);
  });
});
