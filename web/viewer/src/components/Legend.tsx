/**
 * The group legend (ticket U6): each group in the file's order with its colour and shape count, then
 * "no group" (MATLAB's grey) when some shapes are in none, as the Space Slicer's legend. Unlike
 * MATLAB's, an empty group is still listed (greyed, "0 shapes"), so the editor's groups and the legend
 * always match.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23 (ticket U6).
 * Updated by Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-25 (ticket R5): the palette, chosen
 * here and named in the legend: MATLAB's (the default) or Okabe-Ito's colour-blind-safe eight.
 */
import { effectivePalette, OKABE_ITO, PALETTE_LABELS, type GroupPaletteName } from '../groups/colours';
import { groupPalette, groups, membership, paletteName, updateSettings } from '../store/store';

const fmt = new Intl.NumberFormat('en-GB');

export function Legend() {
  const m = membership.value;
  const list = groups.value.groups;
  const palette = groupPalette.value;
  if (m === null) return null;
  if (list.length === 0) return <p class="legend muted">No groups. Add some with "Edit groups…".</p>;
  const wanted = paletteName.value;
  const shown = effectivePalette(wanted, list.length);
  return (
    <div class="legend-block">
      <label class="palette-choice">
        Palette{' '}
        <select value={wanted} onChange={(e) => setPalette(e.currentTarget.value as GroupPaletteName)}>
          <option value="matlab">{PALETTE_LABELS.matlab}</option>
          <option value="okabe-ito">{PALETTE_LABELS['okabe-ito']}</option>
        </select>
      </label>
      {shown !== wanted && (
        <span class="muted" data-testid="palette-note">
          {' '}
          Okabe-Ito has {OKABE_ITO.length} colours, so with {list.length} groups {PALETTE_LABELS.matlab} is shown.
        </span>
      )}
      <ul class="legend" aria-label={`Group colours: ${PALETTE_LABELS[shown]}`} data-palette={shown}>
        {list.map((g, k) => (
          <li key={k} class={m.counts[k] === 0 ? 'muted' : undefined}>
            <span class="swatch" style={{ background: palette[k] }} aria-hidden="true" />
            {g.name} <span class="muted">({fmt.format(m.counts[k])} shapes)</span>
          </li>
        ))}
        {m.nNoGroup > 0 && (
          <li>
            <span class="swatch" style={{ background: palette[palette.length - 1] }} aria-hidden="true" />
            no group <span class="muted">({fmt.format(m.nNoGroup)} shapes)</span>
          </li>
        )}
        {m.nInMoreThanOne > 0 && <li class="error">{fmt.format(m.nInMoreThanOne)} shapes are in more than one group</li>}
      </ul>
    </div>
  );
}

/** Chooses the group palette (a view setting, in the URL hash as `pal`). */
function setPalette(palette: GroupPaletteName): void {
  updateSettings((s) => ({ ...s, palette }));
}
