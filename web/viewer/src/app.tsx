/**
 * The viewer page: open a bundle folder from disk, then draw its points. Nothing is uploaded: the
 * files are read in the browser (Release 1 is local data only).
 *
 * Three ways to open a folder (L1, through E1's DataSource): the folder picker in Chrome and Edge,
 * the folder input in every browser, and dropping a folder anywhere on the page.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-21 (F2), 2026-12-22 (V1).
 * Updated 2026-12-23 by Claude (Opus 5.5, claude-opus-5-5), working as A (ticket E1): L1's three
 * ways in replace V1's minimal folder input.
 */
import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { Scatter } from './components/Scatter';
import { folderFromDrop, folderFromFileList, pickFolder, supportsDirectoryPicker } from './data/local-folder';
import { load, openFolder } from './state';

export const APP_NAME = 'ShapeSpaceExplorer viewer';

const fmt = new Intl.NumberFormat('en-GB');

export function App() {
  const drawMs = useSignal<number | null>(null);
  const drawError = useSignal<string | null>(null);
  const dropMessage = useSignal<string | null>(null);
  const state = load.value;

  const open = (folder: Parameters<typeof openFolder>[0]) => {
    drawMs.value = null;
    drawError.value = null;
    dropMessage.value = null;
    void openFolder(folder);
  };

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
      if (folder) open(folder);
      else dropMessage.value = 'Drop a folder, not single files: the bundle folder written by sse-convert.';
    };
    document.addEventListener('dragover', onDragOver);
    document.addEventListener('drop', onDrop);
    return () => {
      document.removeEventListener('dragover', onDragOver);
      document.removeEventListener('drop', onDrop);
    };
  }, []);

  let status: string;
  if (dropMessage.value) status = dropMessage.value;
  else if (state.kind === 'empty') {
    status = 'Choose or drop a bundle folder made by sse-convert. Nothing is uploaded.';
  } else if (state.kind === 'loading') status = `Reading ${state.folder}…`;
  else if (state.kind === 'error') status = state.message;
  else {
    const { manifest, n } = state.points;
    status =
      `${manifest.dataset.title}: ${fmt.format(n)} shapes in ${fmt.format(manifest.counts.stacks)} stacks, ` +
      `read in ${Math.round(state.readMs)} ms` +
      (drawError.value ? `. ${drawError.value}` : drawMs.value !== null ? `, drawn in ${Math.round(drawMs.value)} ms.` : '.');
  }

  return (
    <>
      <header>
        <h1>{APP_NAME}</h1>
        {supportsDirectoryPicker() && (
          <button
            type="button"
            onClick={() => {
              pickFolder().then(open, (error: unknown) => {
                // Cancelling the picker is not an error.
                if (!(error instanceof DOMException && error.name === 'AbortError')) {
                  dropMessage.value = `Could not open the folder: ${String(error)}`;
                }
              });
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
              if (files && files.length > 0) open(folderFromFileList(files));
            }}
          />
        </label>
        <p role="status" class={state.kind === 'error' || dropMessage.value ? 'error' : undefined}>
          {status}
        </p>
      </header>
      {state.kind === 'ready' && (
        <Scatter
          points={state.points}
          onDrawn={(ms) => (drawMs.value = ms)}
          onError={(message) => (drawError.value = message)}
        />
      )}
    </>
  );
}
