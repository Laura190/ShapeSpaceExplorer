// Tests for the frame-time monitor, the long-task log and the capability notices (ticket R2). No DOM.
// Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-24.
import { describe, expect, it } from 'vitest';
import { capabilityNotices, describeDevice, FrameMonitor, LongTaskLog, monitorText, SCATTER_EXTENSIONS, type Capabilities } from './monitor';

/** Feeds `n` frames `ms` apart, starting after `from`; returns the last timestamp. */
function feed(m: FrameMonitor, n: number, ms: number, from = 0): number {
  let t = from;
  for (let k = 0; k < n; k++) m.frame((t += ms));
  return t;
}

describe('FrameMonitor', () => {
  it('has no frame rate before two frames', () => {
    const m = new FrameMonitor();
    expect(m.summary()).toEqual({ fps: null, slow: false });
    m.frame(10);
    expect(m.summary().fps).toBeNull();
  });

  it('gives the frame rate over the last 2 s', () => {
    const m = new FrameMonitor();
    const t = feed(m, 200, 1000 / 60);
    expect(m.summary()).toEqual({ fps: 60, slow: false });
    // Then 2 s at 30 fps: the 60 fps frames have left the window.
    feed(m, 60, 1000 / 30, t);
    expect(m.summary().fps).toBe(30);
  });

  it('says slow only when frames over 50 ms last at least a second', () => {
    const m = new FrameMonitor();
    let t = feed(m, 120, 1000 / 60);
    t = feed(m, 15, 60, t); // 0.9 s of slow frames: the window's median is still fast.
    expect(m.summary().slow).toBe(false);
    feed(m, 30, 60, t);
    expect(m.summary()).toEqual({ fps: 17, slow: true });
  });

  it('ignores one long frame among fast ones', () => {
    const m = new FrameMonitor();
    let t = feed(m, 120, 1000 / 60);
    m.frame((t += 400));
    feed(m, 30, 1000 / 60, t);
    expect(m.summary().slow).toBe(false);
  });

  it('stays slow between 40 and 50 ms, and recovers below 40 ms', () => {
    const m = new FrameMonitor();
    let t = feed(m, 40, 60);
    expect(m.summary().slow).toBe(true);
    t = feed(m, 60, 45, t);
    expect(m.summary().slow).toBe(true);
    feed(m, 120, 1000 / 60, t);
    expect(m.summary().slow).toBe(false);
  });

  it('starts again after a reset (the page was hidden)', () => {
    const m = new FrameMonitor();
    const t = feed(m, 40, 60);
    expect(m.summary().slow).toBe(true);
    m.reset();
    expect(m.summary()).toEqual({ fps: null, slow: false });
    // The first interval after the page is shown again is from its first frame, not from before.
    feed(m, 70, 1000 / 60, t + 30_000);
    expect(m.summary()).toEqual({ fps: 60, slow: false });
  });

  it('counts a frozen page as slow once its frames span a second', () => {
    const m = new FrameMonitor();
    m.frame(0);
    m.frame(3000);
    expect(m.summary().slow).toBe(true);
  });
});

describe('LongTaskLog', () => {
  it('counts the long tasks that ended in the last 10 s, and the longest', () => {
    const log = new LongTaskLog();
    log.add(1000, 80);
    log.add(5000, 230.4);
    expect(log.summary(6000)).toEqual({ count: 2, longestMs: 230 });
    expect(log.summary(11_500)).toEqual({ count: 1, longestMs: 230 });
    expect(log.summary(16_000)).toEqual({ count: 0, longestMs: 0 });
  });
});

describe('monitorText', () => {
  it('says nothing before the first report', () => {
    expect(monitorText(null)).toEqual({ fps: '', slow: '', longTasks: '' });
  });

  it('gives the frame rate, slow rendering and the long tasks', () => {
    expect(monitorText({ fps: 60, slow: false, longTasks: null })).toEqual({ fps: '60 fps', slow: '', longTasks: '' });
    expect(monitorText({ fps: 12, slow: true, longTasks: { count: 1, longestMs: 230 } })).toEqual({
      fps: '12 fps',
      slow: 'slow rendering',
      longTasks: '1 long task in the last 10 s, longest 230 ms',
    });
    expect(monitorText({ fps: 60, slow: false, longTasks: { count: 3, longestMs: 90 } }).longTasks).toBe('3 long tasks in the last 10 s, longest 90 ms');
  });
});

const GOOD: Capabilities = {
  webgl: true,
  missingExtensions: [],
  renderer: 'ANGLE (Intel, Intel(R) UHD Graphics 620)',
  software: false,
  maxTextureSize: 16384,
  cores: 8,
  memoryGB: 8,
};

describe('capabilityNotices', () => {
  it('says nothing for a capable device, or one that reports neither cores nor memory', () => {
    expect(capabilityNotices(GOOD)).toEqual([]);
    expect(capabilityNotices({ ...GOOD, cores: null, memoryGB: null, software: null })).toEqual([]);
  });

  it('says only that the plot cannot be drawn when WebGL does not start', () => {
    const notices = capabilityNotices({ ...GOOD, webgl: false, missingExtensions: [...SCATTER_EXTENSIONS], software: null, memoryGB: 2 });
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatch(/could not start WebGL, so the plot cannot be drawn/);
  });

  it('names missing extensions, software rendering, one worker and little memory', () => {
    const notices = capabilityNotices({ ...GOOD, missingExtensions: ['EXT_float_blend'], software: true, cores: 2, memoryGB: 4 });
    expect(notices).toHaveLength(4);
    expect(notices[0]).toMatch(/lacks EXT_float_blend/);
    expect(notices[1]).toMatch(/software rendering/);
    expect(notices[2]).toMatch(/2 processor cores, so averages run on one background worker/);
    expect(notices[3]).toMatch(/about 4 GB of memory/);
  });

  it('does not warn about 3 cores (two workers) or 8 GB', () => {
    expect(capabilityNotices({ ...GOOD, cores: 3 })).toEqual([]);
    expect(capabilityNotices({ ...GOOD, cores: 1 })[0]).toMatch(/1 processor core,/);
  });
});

describe('describeDevice', () => {
  it('describes the device in one line', () => {
    expect(describeDevice(GOOD)).toBe('WebGL: ANGLE (Intel, Intel(R) UHD Graphics 620); largest texture 16384 px; 8 cores; 8 GB memory');
    expect(describeDevice({ ...GOOD, webgl: false, maxTextureSize: null, cores: null, memoryGB: null })).toBe(
      'WebGL: could not start; cores not reported; memory not reported',
    );
    expect(describeDevice({ ...GOOD, software: true, renderer: 'SwiftShader', cores: 1 })).toMatch(/^WebGL: SwiftShader \(software\);.*; 1 core;/);
  });
});
