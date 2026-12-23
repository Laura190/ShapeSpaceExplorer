/**
 * The L1 folder check page (`check-folder.html`).
 *
 * @remarks
 * Offers every way of opening a folder that the browser supports, runs {@link checkFolder} on the
 * folder opened, and shows the results as a table and as JSON to copy. It also counts the network
 * requests made after the page loaded, from the Resource Timing entries, so a tester can see that
 * opening a folder fetches nothing. The Playwright tests (`e2e/check-folder.spec.ts`) and the
 * client's browser check (`briefs/week-02/B-client-browser-check.md`) both use it.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-22 (ticket L1).
 * Updated by Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23 (week 3, X0): keeps the
 * last bundle checked, and offers `window.chunkReads` to time chunk reads on it.
 */
import { measureChunkReads, type ChunkReadPlan, type ChunkReadResult } from './chunk-reads';
import { checkFolder, type FolderCheckResult } from '../data/folder-check';
import {
  folderFromDrop,
  folderFromFileList,
  pickFolder,
  subfolder,
  supportsDirectoryInput,
  supportsDirectoryPicker,
  type LocalFolder,
} from '../data/local-folder';

/** Everything the page reports for one folder: the check's result plus the browser and requests. */
export interface PageReport extends FolderCheckResult {
  /** `navigator.userAgent`. */
  userAgent: string;
  /** Whether `showDirectoryPicker()` exists here. */
  directoryPicker: boolean;
  /** Whether `<input webkitdirectory>` is supported here. */
  directoryInput: boolean;
  /** Network requests (Resource Timing entries) that started while the folder was opened and checked. */
  requestsWhileChecking: number;
}

/** True while a check runs; a second one is refused until it ends. */
let busy = false;

/** The bundle found in the last folder checked, for {@link measureChunkReads}. */
let lastBundle: LocalFolder | null = null;

declare global {
  interface Window {
    /** Times chunk reads on the last bundle checked (X0; driven by `e2e/chunk-reads.spec.ts`). */
    chunkReads?: { measure(plan: ChunkReadPlan): Promise<ChunkReadResult> };
  }
}

window.chunkReads = {
  measure(plan) {
    if (lastBundle === null) return Promise.reject(new Error('Open a folder that holds a bundle first'));
    return measureChunkReads(lastBundle, plan);
  },
};

const root = document.querySelector<HTMLElement>('#check');
if (root === null) throw new Error('check-folder.html has no #check element');

render(root);

/**
 * Builds the page.
 *
 * @param main - The element to fill.
 */
function render(main: HTMLElement): void {
  const picker = supportsDirectoryPicker();
  const input = supportsDirectoryInput();
  main.innerHTML = `
    <h1>Folder check</h1>
    <p>This page opens a folder on your computer and times how fast the browser can list it and read
    one file from it. <strong>Nothing is uploaded</strong>: the folder never leaves your computer.
    Use any of the ways below that your browser offers.</p>
    <p>Browser: <code id="ua"></code></p>
    <div class="ways">
      <div class="way" id="way-picker">
        <strong>1. Folder picker</strong> (Chrome and Edge):
        ${picker ? '<button id="pick" type="button">Choose a folder…</button>' : '<em>not available in this browser</em>'}
      </div>
      <div class="way" id="way-input">
        <strong>2. Folder upload button</strong> (all browsers; the browser may say "upload", but nothing
        leaves your computer):
        ${input ? '<input id="folder-input" type="file" webkitdirectory />' : '<em>not available in this browser</em>'}
      </div>
      <div class="way">
        <strong>3. Drag and drop</strong> (all browsers):
        <div id="drop-zone">Drag a folder here</div>
      </div>
    </div>
    <p id="status" role="status"></p>
    <div id="results"></div>
  `;
  main.querySelector('#ua')!.textContent = navigator.userAgent;

  main.querySelector<HTMLButtonElement>('#pick')?.addEventListener('click', () => {
    void run(() => pickFolder());
  });

  main.querySelector<HTMLInputElement>('#folder-input')?.addEventListener('change', (event) => {
    const field = event.target as HTMLInputElement;
    const files = Array.from(field.files ?? []);
    // Cleared at once, so choosing the same folder again fires "change" again.
    field.value = '';
    if (files.length === 0) setStatus('That folder has no files (the browser gives none for an empty folder).', true);
    else void run(() => Promise.resolve(folderFromFileList(files)));
  });

  // A folder dropped anywhere on the page, not only on the zone, must not make the browser open it in
  // place of the page.
  document.addEventListener('dragover', (event) => event.preventDefault());
  document.addEventListener('drop', (event) => event.preventDefault());

  const zone = main.querySelector<HTMLElement>('#drop-zone')!;
  zone.addEventListener('dragover', (event) => {
    event.preventDefault();
    zone.classList.add('over');
  });
  zone.addEventListener('dragleave', () => zone.classList.remove('over'));
  zone.addEventListener('drop', (event) => {
    event.preventDefault();
    zone.classList.remove('over');
    // The items must be read inside this handler; folderFromDrop does that.
    const folder = event.dataTransfer === null ? null : folderFromDrop(event.dataTransfer);
    if (folder === null) setStatus('That was not a folder. Drag the folder itself, not files from it.', true);
    else void run(() => Promise.resolve(folder));
  });
}

/**
 * Opens a folder, checks it and shows the report.
 *
 * @param open - Opens the folder; called once.
 */
async function run(open: () => Promise<LocalFolder>): Promise<void> {
  if (busy) {
    setStatus('A check is already running; wait for it to finish.', true);
    return;
  }
  busy = true;
  setStatus('Checking…');
  const started = performance.now();
  try {
    const folder = await open();
    const result = await checkFolder(folder);
    lastBundle = result.bundleRoot === null ? null : result.bundleRoot === '' ? folder : subfolder(folder, result.bundleRoot);
    const report: PageReport = {
      ...result,
      userAgent: navigator.userAgent,
      directoryPicker: supportsDirectoryPicker(),
      directoryInput: supportsDirectoryInput(),
      requestsWhileChecking: performance.getEntriesByType('resource').filter((e) => e.startTime >= started).length,
    };
    showReport(report);
    setStatus('Done.');
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') setStatus('Cancelled.');
    else setStatus(`Failed: ${String(error)}`, true);
  } finally {
    busy = false;
  }
}

/**
 * Shows a report as a table and as JSON.
 *
 * @param report - What to show.
 */
function showReport(report: PageReport): void {
  const mb = (bytes: number): string => `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  const ms = (t: number): string => `${t.toFixed(1)} ms`;
  const rows: [string, string, boolean?][] = [
    ['Folder', report.folder],
    ['Opened with', report.method],
    ['Files', `${report.files} (${mb(report.totalBytes)})`],
    ['Time to list', ms(report.listMs)],
  ];
  if (report.bundleRoot !== null && report.bundleRoot !== '') {
    rows.push(['Bundle', `found in the subfolder ${report.bundleRoot}/; the rows below are for it`, true]);
  } else if (report.bundleRoot === null && report.bundleCandidates.length > 1) {
    rows.push(['Bundle', `several subfolders hold one (${report.bundleCandidates.join(', ')}): choose one of them`, false]);
  }
  if (report.read !== null) {
    rows.push(['File read', `${report.read.path} (first ${mb(report.read.bytes)})`]);
    rows.push(['Time to read', ms(report.read.readMs)]);
    if (report.read.sha256Matches !== null) {
      rows.push(['Checksum', report.read.sha256Matches ? 'matches the manifest' : 'DOES NOT MATCH', report.read.sha256Matches]);
    }
  }
  if (report.manifest !== null) {
    const { listed, missing, wrongSize } = report.manifest;
    const good = missing.length === 0 && wrongSize.length === 0;
    rows.push([
      'Bundle files',
      good ? `all ${listed} present with the right sizes` : `${missing.length} missing, ${wrongSize.length} wrong size`,
      good,
    ]);
  }
  rows.push([
    'Network requests',
    report.requestsWhileChecking === 0 ? 'none' : String(report.requestsWhileChecking),
    report.requestsWhileChecking === 0,
  ]);

  const results = document.querySelector<HTMLElement>('#results')!;
  results.replaceChildren();
  const table = document.createElement('table');
  for (const [label, value, ok] of rows) {
    const tr = table.insertRow();
    const th = document.createElement('th');
    th.textContent = label;
    tr.append(th);
    const td = tr.insertCell();
    td.textContent = value;
    if (ok !== undefined) td.className = ok ? 'ok' : 'fail';
  }
  const heading = document.createElement('h2');
  heading.textContent = 'Results to copy';
  const pre = document.createElement('pre');
  pre.id = 'report';
  pre.textContent = JSON.stringify(report, null, 2);
  results.append(table, heading, pre);
}

/**
 * Shows a status line.
 *
 * @param text - The message.
 * @param failed - Shows it as an error.
 */
function setStatus(text: string, failed = false): void {
  const status = document.querySelector<HTMLElement>('#status')!;
  status.textContent = text;
  status.className = failed ? 'fail' : '';
}
