/**
 * Tests for the URL hash (ticket U1): round trips, the dataset key, dataset-bound settings, bad
 * values falling back one by one, and nothing but view settings written.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23 (ticket U1).
 */
import { describe, expect, it } from 'vitest';
import { defaultSettings, OTHER_DATASET_NOTE, readHash, writeHash, type HashContext, type ViewSettings } from './hash';

const defaults = defaultSettings(true);
const context: HashContext = { key: 'ab12cd34', features: ['Area', 'Solidity', 'Dist_ratio'], defaults };
const changed = (): ViewSettings => ({
  tab: 'slicer',
  colourBy: { kind: 'feature', name: 'Solidity' },
  explorer: { camera: { x: 0.0012345678, y: -3.14159, zoom: 2.71828 }, axes: ['Area', 'Dist_ratio'] },
  slicer: { xSlices: 7, ySlices: 3 },
  tracks: { stack: 12, cell: 4, frame: 31 },
});

describe('writeHash and readHash', () => {
  it('writes only the defaults it must, and reads them back', () => {
    expect(writeHash(defaults, 'ab12cd34', defaults)).toBe('#v=1&b=ab12cd34&tab=explorer');
    expect(readHash('#v=1&b=ab12cd34&tab=explorer', context)).toEqual({ settings: defaults, note: null });
    expect(readHash('', context)).toEqual({ settings: defaults, note: null });
  });

  it('round-trips every setting, the camera rounded to 4 and 3 significant figures', () => {
    const hash = writeHash(changed(), 'ab12cd34', defaults);
    expect(hash).toBe('#v=1&b=ab12cd34&tab=slicer&colour=feature:Solidity&xs=7&ys=3&cam=0.001235,-3.142,2.72&ax=Area,Dist_ratio&trk=12,4,31');
    const back = readHash(hash, context).settings;
    expect(back).toEqual({ ...changed(), explorer: { camera: { x: 0.001235, y: -3.142, zoom: 2.72 }, axes: ['Area', 'Dist_ratio'] } });
  });

  it('ignores a hash for another dataset, with a note', () => {
    const hash = writeHash(changed(), 'ffff0000', defaults);
    expect(readHash(hash, context)).toEqual({ settings: defaults, note: OTHER_DATASET_NOTE });
  });

  it('applies a hash with no dataset key, except the dataset-bound settings', () => {
    const read = readHash('#tab=slicer&xs=8&cam=1,2,3&trk=1,2,3&colour=feature:Area&ax=Area,Solidity', context);
    expect(read.note).toBeNull();
    expect(read.settings.tab).toBe('slicer');
    expect(read.settings.slicer.xSlices).toBe(8);
    expect(read.settings.explorer.camera).toBeNull();
    expect(read.settings.tracks).toBeNull();
    // Feature names this bundle has apply; others don't.
    expect(read.settings.colourBy).toEqual({ kind: 'feature', name: 'Area' });
    expect(read.settings.explorer.axes).toEqual(['Area', 'Solidity']);
    expect(readHash('#colour=feature:Perimeter&ax=Area,Perimeter', context).settings).toEqual(defaults);
  });

  it('falls back one setting at a time for bad values, and ignores unknown keys', () => {
    const read = readHash('#v=1&b=ab12cd34&tab=nonsense&xs=0&ys=51&colour=purple&cam=1,2&trk=1,-2,3&zz=9', context).settings;
    expect(read).toEqual(defaults);
    const partly = readHash('#tab=tracks&xs=abc&ys=4', context).settings;
    expect([partly.tab, partly.slicer.xSlices, partly.slicer.ySlices]).toEqual(['tracks', 5, 4]);
    expect(readHash('#b=ab12cd34&cam=1,2,0', context).settings.explorer.camera).toBeNull(); // zoom must be > 0
  });

  it('refuses a newer format, with a note', () => {
    const read = readHash('#v=2&b=ab12cd34&tab=slicer', context);
    expect(read.settings).toEqual(defaults);
    expect(read.note).toContain('newer version');
  });

  it('colours by stack by default when the bundle has no groups', () => {
    const plain = defaultSettings(false);
    expect(plain.colourBy).toEqual({ kind: 'stack' });
    expect(writeHash({ ...plain, colourBy: { kind: 'group' } }, 'k', plain)).toContain('colour=group');
  });
});
