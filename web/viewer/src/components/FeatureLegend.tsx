/**
 * The legend for colouring by a feature (ticket U5):
 * - a colour bar over the values' whole range, with the clamp marked on it: values below the low
 *   percentile all get the first colour, values above the high one the last;
 * - the clamp's two percentiles, which the user can change;
 * - for a cyclic feature (Orientation), the map over one period, saying that both ends are the same;
 * - the missing-value colour, with its count.
 *
 * The bar is drawn with `colourOf`, the function that colours the points, so the two always agree.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-24 (ticket U5).
 */
import { colourOf, MISSING_COLOUR, sortedFinite, type FeatureScale } from '../features/colour-scale';
import { unitLabel } from '../features/features';
import { featureColumn, featureName, featureView, setFeatureClamp, settings } from '../store/store';

const count = new Intl.NumberFormat('en-GB');

/** Colour stops along the bar: enough that the gradient looks smooth. */
const STOPS = 32;

/** A value as short text: four significant figures, without exponent for everyday sizes. */
export function formatValue(v: number): string {
  if (!Number.isFinite(v)) return '–';
  const a = Math.abs(v);
  if (a !== 0 && (a < 1e-3 || a >= 1e6)) return v.toExponential(2);
  return String(Number(v.toPrecision(4)));
}

/** A CSS gradient from `from` to `to`, coloured as the points are. */
function gradient(scale: FeatureScale, from: number, to: number): string {
  const stops = Array.from({ length: STOPS + 1 }, (_, k) => {
    const v = from + ((to - from) * k) / STOPS;
    return `${colourOf(scale, v)} ${((100 * k) / STOPS).toFixed(2)}%`;
  });
  return `linear-gradient(to right, ${stops.join(', ')})`;
}

export function FeatureLegend() {
  const name = featureName.value;
  const column = featureColumn.value;
  const view = featureView.value;
  if (name === null) return null;
  if (view === null) {
    if (column?.name === name && column.state === 'error') return <p class="legend error" data-testid="feature-legend">{column.message}</p>;
    return (
      <p class="legend muted" data-testid="feature-legend" data-state="loading">
        Reading {name}…
      </p>
    );
  }
  const { item, scale, colouring, values } = view;
  const unit = unitLabel(item.unit);
  const withUnit = (v: number) => `${formatValue(v)}${unit === '' || unit === '°' ? unit : ` ${unit}`}`;
  const sorted = sortedFinite(values);
  const min = sorted.length > 0 ? sorted[0] : NaN;
  const max = sorted.length > 0 ? sorted[sorted.length - 1] : NaN;
  const [pLo, pHi] = settings.value.featureClamp;

  let bar;
  if (scale.kind === 'cyclic') {
    const end = scale.start + scale.period;
    bar = (
      <>
        <div class="colour-bar" style={{ background: gradient(scale, scale.start, end) }} data-testid="colour-bar" />
        <div class="colour-bar-labels">
          <span>{withUnit(scale.start)}</span>
          <span>{withUnit(scale.start + scale.period / 2)}</span>
          <span>{withUnit(end)}</span>
        </div>
        <p class="muted small" data-testid="cyclic-note">
          Cyclic: {withUnit(scale.start)} and {withUnit(end)} are the same direction, so they get the same colour.
        </p>
      </>
    );
  } else {
    // The bar spans the data; the clamp's two values are marked where they fall.
    const span = max - min;
    const at = (v: number) => (span > 0 ? (100 * (v - min)) / span : 50);
    bar = (
      <>
        <div class="colour-bar" style={{ background: gradient(scale, min, max) }} data-testid="colour-bar">
          <span class="clamp-mark" style={{ left: `${at(scale.lo)}%` }} title={`${pLo}th percentile: ${withUnit(scale.lo)}`} />
          <span class="clamp-mark" style={{ left: `${at(scale.hi)}%` }} title={`${pHi}th percentile: ${withUnit(scale.hi)}`} />
        </div>
        <div class="colour-bar-labels">
          <span>{withUnit(min)}</span>
          <span data-testid="clamp-values">
            clamped to {withUnit(scale.lo)} – {withUnit(scale.hi)}
          </span>
          <span>{withUnit(max)}</span>
        </div>
        <ClampControl lo={pLo} hi={pHi} />
      </>
    );
  }

  return (
    <div class="legend feature-legend" data-testid="feature-legend" data-state="ready" aria-label={`Colours for ${item.name}`}>
      <div>
        <strong>{item.name}</strong>
        {unit !== '' && <span class="muted"> ({unit})</span>}
      </div>
      {bar}
      <div data-testid="missing-count">
        <span class="swatch" style={{ background: MISSING_COLOUR }} aria-hidden="true" />
        missing <span class="muted">({count.format(colouring.missing)} shapes)</span>
      </div>
    </div>
  );
}

/** The clamp's two percentiles. A pair that isn't 0 ≤ low < high ≤ 100 is not applied. */
function ClampControl({ lo, hi }: { lo: number; hi: number }) {
  const apply = (nextLo: number, nextHi: number) => {
    if (nextLo >= 0 && nextLo < nextHi && nextHi <= 100) setFeatureClamp([nextLo, nextHi]);
  };
  return (
    <div class="clamp-control">
      Clamp to percentiles{' '}
      <input
        type="number"
        min={0}
        max={100}
        step={0.5}
        value={lo}
        aria-label="Low percentile"
        onChange={(e) => apply(Number(e.currentTarget.value), hi)}
      />{' '}
      to{' '}
      <input
        type="number"
        min={0}
        max={100}
        step={0.5}
        value={hi}
        aria-label="High percentile"
        onChange={(e) => apply(lo, Number(e.currentTarget.value))}
      />{' '}
      <button type="button" class="link" onClick={() => setFeatureClamp([1, 99])} disabled={lo === 1 && hi === 99}>
        Reset
      </button>
    </div>
  );
}
