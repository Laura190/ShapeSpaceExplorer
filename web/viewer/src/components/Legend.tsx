/**
 * The group legend (ticket U6): each group in the file's order with its colour and shape count, then
 * "no group" (MATLAB's grey) when some shapes are in none, as the Space Slicer's legend. Unlike
 * MATLAB's, an empty group is still listed (greyed, "0 shapes"), so the editor's groups and the legend
 * always match.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23 (ticket U6).
 */
import { groupPalette, groups, membership } from '../store/store';

const fmt = new Intl.NumberFormat('en-GB');

export function Legend() {
  const m = membership.value;
  const list = groups.value.groups;
  const palette = groupPalette.value;
  if (m === null) return null;
  if (list.length === 0) return <p class="legend muted">No groups. Add some with "Edit groups…".</p>;
  return (
    <ul class="legend" aria-label="Group colours">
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
  );
}
