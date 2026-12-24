// Tests for the status strip's activity registry (ticket R2).
// Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-24.
import { describe, expect, it } from 'vitest';
import { activities, activityText, startActivity } from './activity';

describe('startActivity', () => {
  it('lists running jobs oldest first and drops each when it ends, once', () => {
    const a = startActivity('Averaging the selection');
    const b = startActivity('Averaging the strips');
    expect(activities.value.map((x) => x.label)).toEqual(['Averaging the selection', 'Averaging the strips']);
    a();
    a();
    expect(activities.value.map((x) => x.label)).toEqual(['Averaging the strips']);
    b();
    expect(activities.value).toEqual([]);
  });

  it('keeps two jobs with the same label apart', () => {
    const a = startActivity('Computing');
    const b = startActivity('Computing');
    a();
    expect(activities.value).toHaveLength(1);
    b();
    expect(activities.value).toEqual([]);
  });
});

describe('activityText', () => {
  it('says Idle when nothing runs', () => {
    expect(activityText([], [])).toBe('Idle');
  });

  it('names what is loading and what is computing, each label once', () => {
    expect(activityText(['reading the tracks'], [])).toBe('Loading: reading the tracks');
    expect(activityText([], ['Averaging the selection', 'Averaging the selection'])).toBe('Computing: Averaging the selection');
    expect(activityText(['reading Area'], ['Averaging the strips'])).toBe('Loading: reading Area; computing: Averaging the strips');
  });
});
