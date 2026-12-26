// The viewer's third-party notices (plan P5; A's item from C's #128). The built app bundles preact,
// @preact/signals, regl-scatterplot and the packages they depend on, all MIT or ISC, whose licences
// ask that their copyright and licence text go with every copy. This file writes them, from each
// package's own licence file, into `dist/THIRD-PARTY-NOTICES.txt` when the app is built; the status
// strip links to it.
//
// Which packages: every package npm installs for production (the lockfile's entries not marked
// `dev`), which is what the built app can contain. The build also checks the other way round: a module
// in the bundle from any other package (a development dependency imported by mistake) fails it, as
// does a production package with no licence file. CI's licence report (`web/tools/check_licences.py`)
// still decides which licences are allowed; this only carries their texts.
//
// Why here and not in check_licences.py: the build runs in Node (`npm run build`, also in the Pages
// workflow, which has no Python step), and only the bundler knows which modules went into the app.
//
// Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-26 (week 9, P5 preparation).
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, sep } from 'node:path';
import type { Plugin } from 'vite';

/** The file's name in `dist/`, linked from the app. */
export const NOTICES_FILE = 'THIRD-PARTY-NOTICES.txt';

/** A package npm installs for production. */
export interface ProductionPackage {
  /** Its path in the lockfile, such as `node_modules/regl-scatterplot/node_modules/earcut`. */
  path: string;
  name: string;
  version: string;
  /** The licence the package declares (an SPDX expression), or `UNKNOWN`. */
  licence: string;
  /** Marked `optional` in the lockfile (such as a platform binding): npm may skip it on some systems. */
  optional: boolean;
}

/** The parts of `package-lock.json` read here. */
export interface Lockfile {
  lockfileVersion?: number;
  packages?: Record<string, LockEntry>;
}

interface LockEntry {
  name?: string;
  version?: string;
  license?: string;
  dev?: boolean;
  link?: boolean;
  optional?: boolean;
}

/**
 * The packages in a `package-lock.json` (version 2 or later) that npm installs for production.
 *
 * @param lock - the parsed lockfile.
 * @returns one entry per installed copy, sorted by name, then version. The root (the viewer itself)
 *   and workspace links are left out.
 */
export function productionPackages(lock: Lockfile): ProductionPackage[] {
  if ((lock.lockfileVersion ?? 1) < 2) throw new Error('package-lock.json must be lockfile version 2 or later');
  const out: ProductionPackage[] = [];
  for (const [path, entry] of Object.entries(lock.packages ?? {})) {
    if (path === '' || entry.dev === true || entry.link === true) continue;
    const name = entry.name ?? path.slice(path.lastIndexOf('node_modules/') + 'node_modules/'.length);
    out.push({ path, name, version: entry.version ?? '?', licence: entry.license?.trim() || 'UNKNOWN', optional: entry.optional === true });
  }
  return out.sort((a, b) => (a.name === b.name ? a.version.localeCompare(b.version) : a.name < b.name ? -1 : 1));
}

/** Licence file names, as packages spell them: LICENSE, LICENCE, LICENSE.md, license.txt, COPYING… */
const LICENCE_FILE = /^(licen[cs]e|copying)(\.(md|txt|markdown))?$/i;

/**
 * The text of a package's licence file(s).
 *
 * @param folder - the package's folder.
 * @returns the files' contents, joined, trimmed; `null` if the package has none.
 */
export function licenceText(folder: string): string | null {
  const files = readdirSync(folder)
    .filter((f) => LICENCE_FILE.test(f))
    .sort();
  if (files.length === 0) return null;
  return files.map((f) => readFileSync(join(folder, f), 'utf8').replace(/\r\n/g, '\n').trim()).join('\n\n');
}

/**
 * The notices file's text.
 *
 * @param packages - the packages, each with its licence text.
 * @returns the whole file: a header, then each package's name, version, licence and text.
 */
export function noticesText(packages: readonly (ProductionPackage & { text: string })[]): string {
  const rule = '-'.repeat(78);
  const parts = [
    'ShapeSpaceExplorer web viewer: third-party notices',
    '',
    'The web viewer is free software, licensed under the GNU General Public License, version 2 or',
    'later (the LICENSE file at https://github.com/Laura190/ShapeSpaceExplorer). It includes the',
    'packages below, each under its own licence, whose terms ask that this notice go with it.',
    '',
    `Packages: ${packages.map((p) => `${p.name} ${p.version}`).join(', ')}.`,
  ];
  for (const p of packages) parts.push('', rule, `${p.name} ${p.version} (${p.licence})`, rule, '', p.text);
  return `${parts.join('\n')}\n`;
}

/**
 * The package a bundled module comes from, from its file path.
 *
 * @param id - the module's id (an absolute path, possibly with a `?query` or a `\0` prefix).
 * @returns its folder below the last `node_modules`, such as `node_modules/@preact/signals`, with
 *   every enclosing `node_modules/<package>/` kept, so it matches a lockfile path; `null` for the
 *   viewer's own code.
 */
export function packagePathOf(id: string): string | null {
  const file = id.replace(/^\0/, '').split('?')[0].split(sep).join('/');
  const at = file.indexOf('/node_modules/');
  if (at < 0) return null;
  const parts = file.slice(at + 1).split('/');
  const out: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    if (parts[i] !== 'node_modules') break;
    const scoped = parts[i + 1]?.startsWith('@');
    out.push('node_modules', ...(scoped ? parts.slice(i + 1, i + 3) : parts.slice(i + 1, i + 2)));
    i += scoped ? 2 : 1;
  }
  return out.join('/');
}

/**
 * The Vite plugin: at build time, writes {@link NOTICES_FILE} into the output, and fails the build if
 * a bundled module comes from a package that isn't installed for production, or a production package
 * has no licence file.
 *
 * Vite builds workers in their own pass, with `worker.plugins`, and their output reaches the main
 * bundle as assets this plugin can't look into. So `vite.config.ts` also runs it there with
 * `checkOnly`, which does the bundled-package check and writes nothing (B's review of #141).
 *
 * @param root - the viewer's folder (holding `package-lock.json` and `node_modules`).
 * @param options - `checkOnly`: check the bundle's packages, but don't write the notices (for workers).
 */
export function thirdPartyNotices(root: string, options: { checkOnly?: boolean } = {}): Plugin {
  return {
    name: options.checkOnly ? 'sse-third-party-notices-check' : 'sse-third-party-notices',
    apply: 'build',
    generateBundle(_options, bundle) {
      const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8')) as Lockfile;
      const packages = productionPackages(lock);
      const known = new Set(packages.map((p) => p.path));
      const bundled = new Set<string>();
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk') continue;
        for (const id of Object.keys(chunk.modules)) {
          const path = packagePathOf(id);
          if (path !== null) bundled.add(path);
        }
      }
      const strays = [...bundled].filter((p) => !known.has(p)).sort();
      if (strays.length > 0) this.error(`the app bundles code from packages not installed for production (development dependencies?): ${strays.join(', ')}`);
      if (options.checkOnly) return;
      // An optional package npm skipped on this system isn't installed, so it can't be bundled
      // either: it is left out. Any other missing package means node_modules is incomplete.
      const absent = packages.filter((p) => !existsSync(join(root, p.path)));
      const notInstalled = absent.filter((p) => !p.optional).map((p) => `${p.name} ${p.version}`);
      if (notInstalled.length > 0) this.error(`not installed here: ${notInstalled.join(', ')}. Run npm ci first`);
      const missing: string[] = [];
      const withText = packages.filter((p) => !absent.includes(p)).map((p) => {
        const text = licenceText(join(root, p.path));
        if (text === null) missing.push(`${p.name} ${p.version}`);
        return { ...p, text: text ?? '' };
      });
      if (missing.length > 0) this.error(`no licence file in: ${missing.join(', ')}. Add its licence text by hand, or don't bundle it`);
      this.emitFile({ type: 'asset', fileName: NOTICES_FILE, source: noticesText(withText) });
    },
  };
}
