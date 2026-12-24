/**
 * Tests for the Track Viewer's frame state (ticket U4): stepping, play and pause, and the end of a
 * track, with a fake clock.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-24 (ticket U4).
 */
import { describe, expect, it } from 'vitest';
import { FramePlayer, frameLabel, PLAY_INTERVAL_MS, type Clock } from './frames';

/** A clock whose intervals run only when told. */
function fakeClock(): Clock & { tick: (times?: number) => void; running: number } {
  const timers = new Map<number, () => void>();
  let next = 1;
  return {
    setInterval: (run, ms) => {
      expect(ms).toBe(PLAY_INTERVAL_MS);
      timers.set(next, run);
      return next++;
    },
    clearInterval: (id) => void timers.delete(id),
    tick(times = 1) {
      for (let k = 0; k < times; k++) for (const run of [...timers.values()]) run();
    },
    get running() {
      return timers.size;
    },
  };
}

describe('FramePlayer', () => {
  it('steps inside the track, and labels frames 1-based', () => {
    const seen: number[] = [];
    const p = new FramePlayer((f) => seen.push(f), fakeClock());
    expect(frameLabel(p.state.value)).toBe('no track');
    p.load(41, 11);
    expect(frameLabel(p.state.value)).toBe('frame 12 of 41');
    p.step(1);
    p.step(-1);
    p.step(-1);
    expect(p.state.value.frame).toBe(10);
    p.go(0);
    p.step(-1); // nothing before the first
    expect(p.state.value.frame).toBe(0);
    p.go(99); // clamped
    p.step(1); // nothing after the last
    expect(frameLabel(p.state.value)).toBe('frame 41 of 41');
    expect(seen).toEqual([12, 11, 10, 0, 40]); // not on load: the frame came from the settings
  });

  it('plays one frame per tick and stops at the end of the track', () => {
    const clock = fakeClock();
    const p = new FramePlayer(undefined, clock);
    p.load(5, 1);
    p.play();
    expect(p.state.value).toEqual({ n: 5, frame: 1, playing: true });
    clock.tick();
    expect(p.state.value.frame).toBe(2);
    clock.tick(2);
    expect(p.state.value).toEqual({ n: 5, frame: 4, playing: false });
    expect(clock.running).toBe(0);
    clock.tick(3);
    expect(p.state.value.frame).toBe(4);
  });

  it('plays from the first frame when at the end, and pauses on a step, a jump or a new track', () => {
    const clock = fakeClock();
    const p = new FramePlayer(undefined, clock);
    p.load(3, 2);
    p.toggle();
    expect(p.state.value).toEqual({ n: 3, frame: 0, playing: true });
    p.step(1);
    expect(p.state.value).toEqual({ n: 3, frame: 1, playing: false });
    expect(clock.running).toBe(0);
    p.play();
    p.go(0);
    expect(p.state.value.playing).toBe(false);
    p.play();
    p.load(7);
    expect(p.state.value).toEqual({ n: 7, frame: 0, playing: false });
    expect(clock.running).toBe(0);
    p.play();
    p.toggle();
    expect(p.state.value.playing).toBe(false);
    p.play();
    p.dispose();
    expect(clock.running).toBe(0);
  });

  it('does not play a one-frame track', () => {
    const clock = fakeClock();
    const p = new FramePlayer(undefined, clock);
    p.load(1);
    p.play();
    expect(p.state.value.playing).toBe(false);
    expect(clock.running).toBe(0);
  });
});
