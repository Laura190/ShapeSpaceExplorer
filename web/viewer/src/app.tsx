/**
 * The viewer page (ticket V1 skeleton): open a bundle folder from disk, then draw its points.
 * The folder input is minimal; B's L1 module (`showDirectoryPicker`, drag and drop) replaces it
 * in E1. Nothing is uploaded: the files are read in the browser (Release 1 is local data only).
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-21 (F2), 2026-12-22 (V1).
 */
import { useSignal } from '@preact/signals';
import { Scatter } from './components/Scatter';
import { load, openFolder } from './state';

export const APP_NAME = 'ShapeSpaceExplorer viewer';

const fmt = new Intl.NumberFormat('en-GB');

export function App() {
  const drawMs = useSignal<number | null>(null);
  const drawError = useSignal<string | null>(null);
  const state = load.value;

  let status: string;
  if (state.kind === 'empty') status = 'Choose a bundle folder made by sse-convert. Nothing is uploaded.';
  else if (state.kind === 'loading') status = `Reading ${state.folder}…`;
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
              drawMs.value = null;
              drawError.value = null;
              void openFolder(e.currentTarget.files);
            }}
          />
        </label>
        <p role="status" class={state.kind === 'error' ? 'error' : undefined}>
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
