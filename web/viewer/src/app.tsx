/**
 * The viewer page (ticket U1, the app shell): open a bundle folder from disk, then the three tools in
 * tabs (Explorer, Space Slicer, Track Viewer) on one shared store (`store/store.ts`). Nothing is
 * uploaded: the files are read in the browser (Release 1 is local data only).
 *
 * Three ways to open a folder (L1, through E1's DataSource): the folder picker in Chrome and Edge,
 * the folder input in every browser, and dropping a folder anywhere on the page. Chrome and Edge also
 * list recently opened folders (`store/recent.ts`).
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-21 (F2), 2026-12-22 (V1).
 * Updated 2026-12-23 by Claude (Opus 5.5, claude-opus-5-5), working as A (ticket E1): L1's three
 * ways in replace V1's minimal folder input.
 * Updated 2026-12-23 by Claude (Opus 5.5, claude-opus-5-5), working as B (ticket U1): tabs, the shared
 * store, the URL hash and recently opened folders.
 * Updated 2026-12-23 by Claude (Opus 5.5, claude-opus-5-5), working as B (ticket U6): the group editor,
 * colour by stack or group, and the legend.
 * Updated 2026-12-24 by Claude (Opus 5.5, claude-opus-5-5), working as B (ticket U3): the Space Slicer tab.
 * Updated 2026-12-24 by Claude (Opus 5.5, claude-opus-5-5), working as A (ticket U2): the Explorer's
 * average panel beside the scatter, and the camera in the URL hash.
 * Updated 2026-12-24 by Claude (Opus 5.5, claude-opus-5-5), working as A: a message is shown beside the
 * status line, with Dismiss, rather than in its place (B's finding 3 on #48).
 * Updated 2026-12-24 by Claude (Opus 5.5, claude-opus-5-5), working as A (ticket R2): the status line says
 * when the scatter's WebGL context is lost, and when the plot is redrawn after it.
 * Updated 2026-12-24 by Claude (Opus 5.5, claude-opus-5-5), working as A (ticket U5): colour by any
 * feature in the bundle, with its legend.
 * Updated 2026-12-24 by Claude (Opus 5.5, claude-opus-5-5), working as B (ticket U4): the Track Viewer
 * tab, and the Explorer's "Open its track" for a single selected shape.
 * Updated 2026-12-24 by Claude (Opus 5.5, claude-opus-5-5), working as A (ticket R2): the status strip at
 * the foot of the page, and the capability check's notice in the header.
 * Updated 2026-12-25 by Claude (Opus 5.5, claude-opus-5-5), working as A (ticket R3): a bundle without
 * features says so in the colour-by menu.
 * Updated 2026-12-25 by Claude (Opus 5.5, claude-opus-5-5), working as A (week 8, §8 line 2): the
 * Explorer's selection tool, a lasso or a rectangle (the brush), both a shift-drag.
 */
import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { AverageView } from './components/AverageView';
import { FeatureLegend } from './components/FeatureLegend';
import { GroupEditor } from './components/GroupEditor';
import { Legend } from './components/Legend';
import { Scatter } from './components/Scatter';
import { SlicerPanel } from './components/SlicerPanel';
import { CapabilityNotice, StatusStrip } from './components/StatusStrip';
import { unitLabel } from './features/features';
import { OpenTrackButton } from './components/OpenTrack';
import { TrackPanel } from './components/TrackPanel';
import { folderFromDrop, folderFromFileList, folderFromHandle, pickDirectoryHandle, supportsDirectoryPicker, type LocalFolder } from './data/local-folder';
import { TABS, type ColourBy, type SelectTool, type TabId } from './store/hash';
import { listRecent, openRecentStore, rememberFolder, requestRead, type RecentFolder, type RecentStore } from './store/recent';
import {
  activeTab,
  bundle,
  clearSelection,
  hiddenSelected,
  groups,
  openFolder,
  pointColouring,
  ready,
  select,
  setColourBy,
  settings,
  selection,
  selectedVisible,
  setTab,
  tabProblems,
  updateSettings,
  viewNote,
} from './store/store';

export const APP_NAME = 'ShapeSpaceExplorer viewer';

/** The tabs' names, as the client knows the MATLAB tools. */
export const TAB_LABELS: Record<TabId, string> = { explorer: 'Explorer', slicer: 'Space Slicer', tracks: 'Track Viewer' };

const fmt = new Intl.NumberFormat('en-GB');

export function App() {
  const drawMs = useSignal<number | null>(null);
  const drawError = useSignal<string | null>(null);
  /** The time to redraw the plot after its WebGL context was lost (R2), once it has been. */
  const restoredMs = useSignal<number | null>(null);
  const message = useSignal<string | null>(null);
  const recentStore = useSignal<RecentStore | null>(null);
  const recent = useSignal<RecentFolder[]>([]);
  const state = bundle.value;

  const refreshRecent = async (store = recentStore.value): Promise<void> => {
    if (store !== null) recent.value = await listRecent(store);
  };

  const open = async (folder: LocalFolder, handle?: FileSystemDirectoryHandle): Promise<void> => {
    drawMs.value = null;
    drawError.value = null;
    restoredMs.value = null;
    message.value = null;
    const opened = await openFolder(folder);
    const store = recentStore.value;
    if (opened !== null && handle !== undefined && store !== null) {
      const { manifest, n } = opened.points;
      await rememberFolder(store, { key: opened.key, handle, title: manifest.dataset.title, shapes: n, openedAt: Date.now() });
      await refreshRecent(store);
    }
  };

  // Recently opened folders: only where folders come as handles (Chrome and Edge).
  useEffect(() => {
    if (!supportsDirectoryPicker()) return;
    void openRecentStore().then(async (store) => {
      recentStore.value = store;
      await refreshRecent(store);
    });
  }, []);

  // A folder dropped anywhere on the page opens like a chosen one.
  useEffect(() => {
    const onDragOver = (e: DragEvent) => {
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    };
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      // The items must be read inside the handler; the browser empties them afterwards.
      const folder = e.dataTransfer ? folderFromDrop(e.dataTransfer) : null;
      if (folder) void open(folder);
      else message.value = 'Drop a folder, not single files: the bundle folder written by sse-convert.';
    };
    document.addEventListener('dragover', onDragOver);
    document.addEventListener('drop', onDrop);
    return () => {
      document.removeEventListener('dragover', onDragOver);
      document.removeEventListener('drop', onDrop);
    };
  }, []);

  const reopen = async (entry: RecentFolder): Promise<void> => {
    // Must start inside the click: the browser asks the user's permission again each session.
    const problem = await requestRead(entry.handle);
    if (problem === null) {
      await open(folderFromHandle(entry.handle), entry.handle);
      return;
    }
    message.value =
      problem === 'gone'
        ? `"${entry.title}" is no longer where it was opened from. Open it again from its new place, or forget it.`
        : `The browser did not allow reading "${entry.title}". Open it again with "Choose bundle folder…", or forget it.`;
  };

  const forget = async (entry: RecentFolder): Promise<void> => {
    await recentStore.value?.remove(entry.key);
    await refreshRecent();
  };

  // A message (a drop of single files, a failed picker or recent folder) is shown beside the status,
  // not in its place, so a loaded bundle's line stays (B's finding 3 on #48; A, 2026-12-24).
  let status: string;
  if (state.kind === 'empty') status = 'Choose or drop a bundle folder made by sse-convert. Nothing is uploaded.';
  else if (state.kind === 'loading') status = `Reading ${state.folder}…`;
  else if (state.kind === 'error') status = state.message;
  else {
    const { manifest, n } = state.points;
    status =
      `${manifest.dataset.title}: ${fmt.format(n)} shapes in ${fmt.format(manifest.counts.stacks)} stacks, ` +
      (manifest.counts.tracks !== undefined ? `${fmt.format(manifest.counts.tracks)} tracks, ` : '') +
      `read in ${Math.round(state.readMs)} ms` +
      (drawError.value
        ? `. ${drawError.value}`
        : restoredMs.value !== null
          ? `, redrawn in ${Math.round(restoredMs.value)} ms after the graphics context was lost.`
          : drawMs.value !== null
            ? `, drawn in ${Math.round(drawMs.value)} ms.`
            : '.');
  }

  return (
    <>
      <header>
        <h1>{APP_NAME}</h1>
        {supportsDirectoryPicker() && (
          <button
            type="button"
            onClick={() => {
              pickDirectoryHandle().then(
                (handle) => open(folderFromHandle(handle), handle),
                (error: unknown) => {
                  // Cancelling the picker is not an error.
                  if (!(error instanceof DOMException && error.name === 'AbortError')) {
                    message.value = `Could not open the folder: ${String(error)}`;
                  }
                },
              );
            }}
          >
            Choose bundle folder…
          </button>
        )}
        <label class="open">
          Open bundle folder
          <input
            type="file"
            // Folder selection. Set as a property: Preact drops an empty-string attribute value.
            ref={(el) => {
              if (el) el.webkitdirectory = true;
            }}
            multiple
            onChange={(e) => {
              const files = e.currentTarget.files;
              if (files && files.length > 0) void open(folderFromFileList(files));
            }}
          />
        </label>
        {recent.value.length > 0 && (
          <details class="recent">
            <summary>Recent folders</summary>
            <ul aria-label="Recently opened bundle folders">
              {recent.value.map((entry) => (
                <li key={entry.key}>
                  <button type="button" onClick={() => void reopen(entry)}>
                    {entry.title}
                  </button>{' '}
                  <span class="muted">
                    {fmt.format(entry.shapes)} shapes, {new Date(entry.openedAt).toLocaleDateString('en-GB')}
                  </span>{' '}
                  <button type="button" class="link" onClick={() => void forget(entry)} aria-label={`Forget ${entry.title}`}>
                    Forget
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
        <p role="status" class={state.kind === 'error' ? 'error' : undefined}>
          {status}
        </p>
        {message.value !== null && (
          <p role="alert" class="error">
            {message.value}{' '}
            <button type="button" class="link" onClick={() => (message.value = null)}>
              Dismiss
            </button>
          </p>
        )}
        {viewNote.value !== null && (
          <p class="note" role="note">
            {viewNote.value}
          </p>
        )}
        <CapabilityNotice />
      </header>
      {state.kind === 'ready' && (
        <Tabs
          key={state.key + state.folder}
          onDrawn={(ms) => (drawMs.value = ms)}
          onRestored={(ms) => {
            drawError.value = null;
            restoredMs.value = ms;
          }}
          onDrawError={(m) => (drawError.value = m)}
        />
      )}
      <StatusStrip />
    </>
  );
}

/** The tab bar and the three panels. Every panel stays mounted (U1 view rule); only the active one shows. */
function Tabs({ onDrawn, onDrawError, onRestored }: { onDrawn: (ms: number) => void; onDrawError: (message: string) => void; onRestored: (ms: number) => void }) {
  const problems = tabProblems.value;
  const active = activeTab.value;
  const enabled = TABS.filter((t) => problems[t] === null);

  // The ARIA tabs pattern: Left and Right move round the enabled tabs, Home and End go to the first and
  // last (Home and End added for R5, 2026-12-25, B). A tab is shown as soon as it has focus.
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const at = enabled.indexOf(active);
    let next: TabId;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') next = enabled[(at + (e.key === 'ArrowRight' ? 1 : enabled.length - 1)) % enabled.length];
    else if (e.key === 'Home') next = enabled[0];
    else if (e.key === 'End') next = enabled[enabled.length - 1];
    else return;
    setTab(next);
    document.getElementById(`tab-${next}`)?.focus();
    e.preventDefault();
  };

  return (
    <>
      <nav class="tabs">
        <div role="tablist" aria-label="Tools" onKeyDown={onKeyDown}>
          {TABS.map((t) => (
            <button
              key={t}
              id={`tab-${t}`}
              type="button"
              role="tab"
              aria-selected={t === active}
              aria-controls={`panel-${t}`}
              tabIndex={t === active ? 0 : -1}
              disabled={problems[t] !== null}
              title={problems[t] ?? undefined}
              onClick={() => setTab(t)}
            >
              {TAB_LABELS[t]}
            </button>
          ))}
        </div>
        {TABS.filter((t) => problems[t] !== null).map((t) => (
          <span key={t} class="muted tab-reason">
            {TAB_LABELS[t]}: {problems[t]}
          </span>
        ))}
        <GroupEditor />
        <SelectionStatus />
      </nav>
      <section id="panel-explorer" role="tabpanel" aria-labelledby="tab-explorer" class="panel" hidden={active !== 'explorer'}>
        <ExplorerPanel onDrawn={onDrawn} onDrawError={onDrawError} onRestored={onRestored} />
      </section>
      <section id="panel-slicer" role="tabpanel" aria-labelledby="tab-slicer" class="panel" hidden={active !== 'slicer'}>
        <SlicerPanel active={active === 'slicer'} />
      </section>
      <section id="panel-tracks" role="tabpanel" aria-labelledby="tab-tracks" class="panel" hidden={active !== 'tracks'}>
        <TrackPanel active={active === 'tracks'} />
      </section>
    </>
  );
}

/** "N selected (M hidden by filters)", shared by every tab. */
function SelectionStatus() {
  const n = selection.value.indices.length;
  const hidden = hiddenSelected.value;
  return (
    <span class="selection" aria-live="polite" data-testid="selection-status">
      {n === 0 ? 'Nothing selected' : `${fmt.format(selectedVisible.value.length + hidden)} selected`}
      {hidden > 0 && ` (${fmt.format(hidden)} hidden by filters)`}
      {n > 0 && (
        <>
          {' '}
          <button type="button" class="link" onClick={clearSelection}>
            Clear
          </button>
        </>
      )}
    </span>
  );
}

/** Why there is no feature to colour by (R3). */
export const NO_FEATURES = 'This bundle has no features layer: it was converted without shape features.';

/** The colour-by menu's value for a setting: `stack`, `group` or `feature:<name>`. */
export function colourValue(c: ColourBy): string {
  return c.kind === 'feature' ? `feature:${c.name}` : c.kind;
}

/** The setting for a colour-by menu value. */
export function colourFromValue(value: string): ColourBy {
  if (value.startsWith('feature:')) return { kind: 'feature', name: value.slice('feature:'.length) };
  return { kind: value === 'group' ? 'group' : 'stack' };
}

/**
 * The Explorer's selection tool: a shift-drag draws a lasso or a rectangle. The rectangle is §8's
 * "brush" (MATLAB's data brush selects a rectangle), so its selections have origin `'brush'`.
 */
function SelectToolPicker() {
  const tool = settings.value.explorer.tool;
  const choose = (next: SelectTool) => updateSettings((s) => ({ ...s, explorer: { ...s.explorer, tool: next } }));
  return (
    <fieldset class="select-tool" title="Hold Shift and drag on the plot to select shapes">
      <legend>Select (shift-drag)</legend>
      <label>
        <input type="radio" name="select-tool" value="lasso" checked={tool === 'lasso'} onChange={() => choose('lasso')} /> Lasso
      </label>
      <label>
        <input type="radio" name="select-tool" value="rectangle" checked={tool === 'rectangle'} onChange={() => choose('rectangle')} /> Rectangle
      </label>
    </fieldset>
  );
}

/** The Explorer (U2): colour by stack, group or a feature (U5), the legend, the scatter linked to the shared selection (shift-drag for a lasso or a rectangle), and the average panel. */
function ExplorerPanel({ onDrawn, onDrawError, onRestored }: { onDrawn: (ms: number) => void; onDrawError: (message: string) => void; onRestored: (ms: number) => void }) {
  const b = ready.value;
  if (b === null) return null;
  const colourBy = settings.value.colourBy;
  return (
    <>
      <div class="toolbar">
        <label>
          Colour by{' '}
          <select value={colourValue(colourBy)} onChange={(e) => setColourBy(colourFromValue(e.currentTarget.value))}>
            <option value="stack">Stack</option>
            <option value="group" disabled={groups.value.groups.length === 0}>
              Group
            </option>
            {b.featureItems.length === 0 && (
              // A bundle without a features layer (R3): said, not an error.
              <option value="feature:" disabled title={NO_FEATURES}>
                Features: none in this bundle
              </option>
            )}
            {b.featureItems.length > 0 && (
              <optgroup label="Features">
                {b.featureItems.map((item) => (
                  <option key={item.name} value={`feature:${item.name}`}>
                    {item.name}
                    {item.unit !== '' ? ` (${unitLabel(item.unit)})` : ''}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </label>
        <SelectToolPicker />
        {colourBy.kind === 'group' && <Legend />}
        {colourBy.kind === 'feature' && <FeatureLegend />}
        <OpenTrackButton />
      </div>
      <div class="explorer">
        <Scatter
          points={b.points}
          selected={selection.value.indices}
          colouring={pointColouring.value ?? undefined}
          colourLabel={colourBy.kind === 'feature' ? colourBy.name : colourBy.kind}
          selectTool={settings.value.explorer.tool}
          onSelect={(indices) => (indices.length === 0 ? clearSelection() : select(indices, settings.value.explorer.tool === 'rectangle' ? 'brush' : 'lasso'))}
          onDrawn={onDrawn}
          onError={onDrawError}
          onContextLost={() => onDrawError('The graphics (WebGL) context was lost; redrawing…')}
          onRestored={onRestored}
          camera={settings.value.explorer.camera}
          onCamera={(camera) => updateSettings((s) => ({ ...s, explorer: { ...s.explorer, camera } }))}
        />
        <AverageView />
      </div>
    </>
  );
}
