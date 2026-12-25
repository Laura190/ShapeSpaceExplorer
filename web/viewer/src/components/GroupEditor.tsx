/**
 * The group editor (ticket U6): list and edit groups (a name plus stack ranges such as `1-45`), with
 * each problem shown next to its field; apply, save in this browser, forget the saved groups, export
 * and import `groups.json`. Opens in a modal `<dialog>` (keyboard and Escape work natively). *R5, 2026-12-25
 * (B):* focus goes back to where it was when it closes, and its Escape doesn't also clear the selection.
 *
 * - **Apply** uses the groups for this visit. **Save** also keeps them in this browser for this
 *   dataset (`localStorage`, U6's data layer); they then open with the bundle next time.
 * - **Forget saved groups** goes back to the bundle's `groups.json`, or Experiment 1's defaults.
 * - **Export** downloads `groups.json`, which the converter reads (`sse-convert … --groups`).
 *   **Import** reads one into the editor; nothing changes until Apply or Save.
 * - Order matters: colours follow it, as in MATLAB. Rows move up and down.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23 (ticket U6).
 */
import { useSignal } from '@preact/signals';
import { useRef } from 'preact/hooks';
import { groupMembership, groupsToJson, parseGroupsJson, GroupError, type GroupsOrigin } from '../data/groups';
import { groupColours } from '../groups/colours';
import { swallowEscapeKeyUp } from './dialog-keys';
import { checkDraft, draftFromGroups, emptyRow, type DraftGroup } from '../groups/editor-model';
import { applyGroups, forgetSavedGroups, groups, hasSavedGroups, paletteName, ready, saveGroupsInBrowser } from '../store/store';
import { downloadText } from './download';

const fmt = new Intl.NumberFormat('en-GB');

/** Where the groups in use came from, for the editor's heading. */
export const ORIGIN_TEXT: Record<GroupsOrigin, string> = {
  saved: 'Saved in this browser',
  bundle: "From the bundle's groups.json",
  defaults: "Experiment 1's groups (siKif1C 1-45, siControl 46-88)",
  none: 'No groups yet',
  edited: 'Edited, not saved',
};

export function GroupEditor() {
  const dialog = useRef<HTMLDialogElement>(null);
  const rows = useSignal<DraftGroup[]>([]);
  const message = useSignal<{ text: string; error: boolean } | null>(null);
  const b = ready.value;
  if (b === null) return null;

  const open = (): void => {
    // Focus goes back where it was when the dialog closes (R5), however it closes.
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.current?.addEventListener('close', () => before?.focus(), { once: true });
    rows.value = draftFromGroups(groups.value.groups);
    message.value = groups.value.problem === null ? null : { text: `The saved groups could not be read: ${groups.value.problem}`, error: true };
    dialog.current?.showModal();
  };
  const check = checkDraft(rows.value);
  const counts = check.groups === null ? null : groupMembership(b.points.stack, check.groups);
  const colours = groupColours(rows.value.map((r) => ({ name: r.name, stacks: [], ...(r.colour === undefined ? {} : { colour: r.colour }) })), paletteName.value);
  const edit = (k: number, change: Partial<DraftGroup>): void => {
    rows.value = rows.value.map((r, i) => (i === k ? { ...r, ...change } : r));
  };
  const move = (k: number, by: -1 | 1): void => {
    const next = [...rows.value];
    [next[k], next[k + by]] = [next[k + by], next[k]];
    rows.value = next;
  };
  const done = (text: string): void => {
    message.value = { text, error: false };
  };
  const fail = (error: unknown): void => {
    message.value = { text: error instanceof Error ? error.message : String(error), error: true };
  };
  const importFile = async (file: File): Promise<void> => {
    try {
      rows.value = draftFromGroups(parseGroupsJson(await file.text(), file.name));
      done(`Read ${file.name}. Apply or save to use these groups.`);
    } catch (error) {
      fail(error instanceof GroupError ? error : new Error(`Could not read ${file.name}: ${String(error)}`));
    }
  };

  return (
    <>
      <button type="button" onClick={open}>
        Edit groups…
      </button>
      <dialog ref={dialog} class="group-editor" aria-labelledby="group-editor-title" onCancel={swallowEscapeKeyUp}>
        <h2 id="group-editor-title">Groups</h2>
        <p class="muted">
          {ORIGIN_TEXT[groups.value.origin]}. A group is a name and its stacks, such as <code>1-45</code> or <code>1-10, 12</code>. Colours follow
          the order, as in MATLAB.
        </p>
        <table>
          <thead>
            <tr>
              <th scope="col">Colour</th>
              <th scope="col">Name</th>
              <th scope="col">Stacks</th>
              <th scope="col">Shapes</th>
              <th scope="col">
                <span class="visually-hidden">Order and remove</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.value.map((row, k) => {
              const problem = check.rows[k];
              return (
                <tr key={row.id}>
                  <td>
                    <span class="swatch" style={{ background: colours[k] }} aria-hidden="true" />
                  </td>
                  <td>
                    <input
                      aria-label={`Group ${k + 1} name`}
                      value={row.name}
                      aria-invalid={problem.name !== null}
                      aria-describedby={problem.name === null ? undefined : `name-problem-${row.id}`}
                      onInput={(e) => edit(k, { name: e.currentTarget.value })}
                    />
                    {problem.name !== null && (
                      <div id={`name-problem-${row.id}`} class="error field-problem">
                        {problem.name}
                      </div>
                    )}
                  </td>
                  <td>
                    <input
                      aria-label={`Group ${k + 1} stacks`}
                      value={row.ranges}
                      placeholder="1-45"
                      aria-invalid={problem.ranges !== null}
                      aria-describedby={problem.ranges === null ? undefined : `ranges-problem-${row.id}`}
                      onInput={(e) => edit(k, { ranges: e.currentTarget.value })}
                    />
                    {problem.ranges !== null && (
                      <div id={`ranges-problem-${row.id}`} class="error field-problem">
                        {problem.ranges}
                      </div>
                    )}
                  </td>
                  <td class="number">{counts === null ? '—' : fmt.format(counts.counts[k])}</td>
                  <td class="row-actions">
                    <button type="button" aria-label={`Move group ${k + 1} up`} disabled={k === 0} onClick={() => move(k, -1)}>
                      ↑
                    </button>
                    <button type="button" aria-label={`Move group ${k + 1} down`} disabled={k === rows.value.length - 1} onClick={() => move(k, 1)}>
                      ↓
                    </button>
                    <button type="button" aria-label={`Remove group ${k + 1}`} onClick={() => (rows.value = rows.value.filter((_, i) => i !== k))}>
                      Remove
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p>
          <button type="button" onClick={() => (rows.value = [...rows.value, emptyRow()])}>
            Add group
          </button>{' '}
          {counts !== null && <span class="muted">{fmt.format(counts.nNoGroup)} shapes in no group.</span>}
        </p>
        {message.value !== null && (
          <p role="status" class={message.value.error ? 'error' : undefined}>
            {message.value.text}
          </p>
        )}
        <div class="dialog-actions">
          <button
            type="button"
            disabled={check.groups === null}
            onClick={() => {
              applyGroups(check.groups!);
              done('Applied for this visit. Save to keep them in this browser.');
            }}
          >
            Apply
          </button>
          <button
            type="button"
            disabled={check.groups === null}
            onClick={() => {
              try {
                saveGroupsInBrowser(check.groups!);
                done('Saved in this browser for this dataset.');
              } catch (error) {
                fail(error);
              }
            }}
          >
            Save in this browser
          </button>
          <button
            type="button"
            disabled={!hasSavedGroups()}
            onClick={() => {
              forgetSavedGroups();
              rows.value = draftFromGroups(groups.value.groups);
              done(`Saved groups forgotten. Now: ${ORIGIN_TEXT[groups.value.origin]}.`);
            }}
          >
            Forget saved groups
          </button>
          <button
            type="button"
            disabled={check.groups === null}
            onClick={() => {
              try {
                downloadText(groupsToJson(check.groups!), 'groups.json', 'application/json');
              } catch (error) {
                fail(error);
              }
            }}
          >
            Export groups.json
          </button>
          <label class="button-like">
            Import groups.json
            <input
              type="file"
              accept=".json,application/json"
              class="visually-hidden"
              onChange={(e) => {
                const file = e.currentTarget.files?.[0];
                e.currentTarget.value = '';
                if (file !== undefined) void importFile(file);
              }}
            />
          </label>
          <button type="button" onClick={() => dialog.current?.close()}>
            Close
          </button>
        </div>
      </dialog>
    </>
  );
}
