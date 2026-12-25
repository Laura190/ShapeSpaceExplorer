/**
 * Tests for the URL hash (ticket U1): round trips, the dataset key, dataset-bound settings, bad
 * values falling back one by one, and nothing but view settings written.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23 (ticket U1).
 * Updated 2026-12-24 by Claude (Opus 5.5, claude-opus-5-5), working as A (ticket U5): the clamp.
 * Updated 2026-12-25 by Claude (Opus 5.5, claude-opus-5-5), working as B (ticket R5): the palette.
 * Updated 2026-12-25 by Claude (Opus 5.5, claude-opus-5-5), working as A (week 8): the selection tool.
 */
import { describe, expect, it } from 'vitest';
import { defaultSettings, OTHER_DATASET_NOTE, readHash, writeHash, type HashContext, type ViewSettings } from './hash';

const defaults = defaultSettings(true);
const context: HashContext = { key: 'ab12cd34', features: ['Area', 'Solidity', 'Dist_ratio'], defaults };
const changed = (): ViewSettings => ({
  tab: 'slicer',
  colourBy: { kind: 'feature', name: 'Solidity' },
  palette: 'okabe-ito',
  featureClamp: [2.5, 97.5],
  explorer: { camera: { x: 0.0012345678, y: -3.14159, zoom: 2.71828 }, axes: ['Area', 'Dist_ratio'], tool: 'rectangle' },
  slicer: { xSlices: 7, ySlices: 3, equalAxes: false },
  tracks: { track: 49, frame: 31 },
});

describe('writeHash and readHash', () => {
  it('writes only the defaults it must, and reads them back', () => {
    expect(writeHash(defaults, 'ab12cd34', defaults)).toBe('#v=1&b=ab12cd34&tab=explorer');
    expect(readHash('#v=1&b=ab12cd34&tab=explorer', context)).toEqual({ settings: defaults, note: null });
    expect(readHash('', context)).toEqual({ settings: defaults, note: null });
  });

  it('round-trips every setting, the camera centre to 3 + ⌈log10 zoom⌉ decimals and the zoom to 3 figures', () => {
    const hash = writeHash(changed(), 'ab12cd34', defaults);
    expect(hash).toBe('#v=1&b=ab12cd34&tab=slicer&colour=feature:Solidity&pal=okabe-ito&clamp=2.5,97.5&xs=7&ys=3&eq=0&cam=0.0012,-3.1416,2.72&ax=Area,Dist_ratio&sel=rect&trk=49,31');
    const back = readHash(hash, context).settings;
    expect(back).toEqual({ ...changed(), explorer: { camera: { x: 0.0012, y: -3.1416, zoom: 2.72 }, axes: ['Area', 'Dist_ratio'], tool: 'rectangle' } });
  });

  it('brings a camera centre back within 1/2,000 of the view, however far zoomed in (A\'s review of #81)', () => {
    for (const zoom of [1, 2.5, 37, 1000, 123456]) {
      for (const [x, y] of [
        [0.123456789, -0.987654321],
        [-0.00001234, 0.5],
      ]) {
        const camera = { x, y, zoom };
        const hash = writeHash({ ...defaults, explorer: { camera, axes: null, tool: 'lasso' } }, 'ab12cd34', defaults);
        const back = readHash(hash, context).settings.explorer.camera!;
        const view = 2 / back.zoom; // the normalised box is 2 wide
        expect(Math.abs(back.x - x), `${hash}`).toBeLessThanOrEqual(view / 2000);
        expect(Math.abs(back.y - y), `${hash}`).toBeLessThanOrEqual(view / 2000);
        expect(Math.abs(back.zoom - zoom) / zoom).toBeLessThan(5e-3);
      }
    }
    // No "-0" in the hash.
    expect(writeHash({ ...defaults, explorer: { camera: { x: -0.00001, y: 0, zoom: 1 }, axes: null, tool: 'lasso' } }, 'ab12cd34', defaults)).toContain('cam=0,0,1');
  });

  it('ignores a hash for another dataset, with a note', () => {
    const hash = writeHash(changed(), 'ffff0000', defaults);
    expect(readHash(hash, context)).toEqual({ settings: defaults, note: OTHER_DATASET_NOTE });
  });

  it('applies a hash with no dataset key, except the dataset-bound settings', () => {
    const read = readHash('#tab=slicer&xs=8&cam=1,2,3&trk=1,2&colour=feature:Area&ax=Area,Solidity', context);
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
    const read = readHash('#v=1&b=ab12cd34&tab=nonsense&xs=0&ys=51&eq=no&colour=purple&cam=1,2&trk=1,-2&sel=round&zz=9', context).settings;
    expect(read).toEqual(defaults);
    const partly = readHash('#tab=tracks&xs=abc&ys=4', context).settings;
    expect([partly.tab, partly.slicer.xSlices, partly.slicer.ySlices]).toEqual(['tracks', 5, 4]);
    expect(readHash('#b=ab12cd34&cam=1,2,0', context).settings.explorer.camera).toBeNull(); // zoom must be > 0
  });

  it('keeps Equal axes (on by default, eq=0 when off), with or without a dataset key (A\'s review of #98)', () => {
    expect(defaults.slicer.equalAxes).toBe(true);
    expect(readHash('#eq=0', context).settings.slicer.equalAxes).toBe(false);
    expect(readHash('#eq=1', context).settings.slicer.equalAxes).toBe(true);
    const off = { ...defaults, slicer: { ...defaults.slicer, equalAxes: false } };
    expect(writeHash(off, 'ab12cd34', defaults)).toBe('#v=1&b=ab12cd34&tab=explorer&eq=0');
  });

  it('keeps the selection tool (the lasso by default, sel=rect for the rectangle), with or without a dataset key', () => {
    expect(defaults.explorer.tool).toBe('lasso');
    expect(readHash('#sel=rect', context).settings.explorer.tool).toBe('rectangle');
    expect(readHash('#sel=lasso', context).settings.explorer.tool).toBe('lasso');
    expect(readHash('#sel=circle', context).settings.explorer.tool).toBe('lasso');
    const rect = { ...defaults, explorer: { ...defaults.explorer, tool: 'rectangle' as const } };
    expect(writeHash(rect, 'ab12cd34', defaults)).toBe('#v=1&b=ab12cd34&tab=explorer&sel=rect');
  });

  it('reads the clamp only as two percentiles with 0 ≤ low < high ≤ 100 (U5)', () => {
    expect(readHash('#clamp=5,95', context).settings.featureClamp).toEqual([5, 95]);
    expect(readHash('#clamp=0,100', context).settings.featureClamp).toEqual([0, 100]);
    for (const bad of ['95,5', '5,5', '-1,50', '50,101', '5', '5,95,99', 'a,b', '']) {
      expect(readHash(`#tab=slicer&clamp=${bad}`, context).settings.featureClamp, bad).toEqual([1, 99]);
    }
    // Not dataset-bound: a link without `b` applies it too; the default is left out.
    expect(writeHash({ ...defaults, featureClamp: [1, 99] }, 'k', defaults)).not.toContain('clamp');
  });

  it('reads trk as a track id and a frame; an old stack,cell,frame trk is ignored (U4)', () => {
    expect(readHash('#b=ab12cd34&trk=185,70', context).settings.tracks).toEqual({ track: 185, frame: 70 });
    expect(readHash('#b=ab12cd34&trk=12,4,31', context).settings.tracks).toBeNull();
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

  it('reads the palette (R5), also from a hand-written hash; an unknown name keeps the default', () => {
    expect(readHash('#pal=okabe-ito', context).settings.palette).toBe('okabe-ito');
    expect(readHash('#v=1&b=ab12cd34&pal=viridis', context).settings.palette).toBe('matlab');
    expect(writeHash({ ...defaults, palette: 'matlab' }, 'ab12cd34', defaults)).not.toContain('pal=');
  });
});
