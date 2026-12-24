/**
 * What the viewer is computing now, for the status strip (ticket R2).
 *
 * @remarks
 * A job calls {@link startActivity} when it starts and the function it returns when it ends, however
 * it ends. Every engine job does this through `store/engine.ts`'s `coalescer`, so a view gets it by
 * naming its jobs there. Loading states (the bundle, the tracks, a feature column) are already in the
 * store; the strip reads them there and joins them with these in {@link activityText}.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-24 (ticket R2).
 */
import { signal, type ReadonlySignal } from '@preact/signals';

/** One running job. */
export interface Activity {
  id: number;
  /** What it is doing, as the strip says it: "Averaging the selection". */
  label: string;
}

const running = signal<readonly Activity[]>([]);
/** The jobs running now, oldest first. */
export const activities: ReadonlySignal<readonly Activity[]> = running;

let nextId = 1;

/**
 * Records that a job has started.
 *
 * @param label - What it is doing.
 * @returns Call it when the job ends (calling it again does nothing).
 */
export function startActivity(label: string): () => void {
  const id = nextId++;
  running.value = [...running.value, { id, label }];
  return () => {
    if (running.value.some((a) => a.id === id)) running.value = running.value.filter((a) => a.id !== id);
  };
}

/**
 * The strip's first words.
 *
 * @param loading - What is being read ("the tracks"), in order.
 * @param computing - What is being computed ("Averaging the selection"), in order. Repeats are shown once.
 * @returns "Idle", "Loading: …", "Computing: …", or "Loading: …; computing: …".
 */
export function activityText(loading: readonly string[], computing: readonly string[]): string {
  const once = (labels: readonly string[]) => [...new Set(labels)].join(', ');
  const parts: string[] = [];
  if (loading.length > 0) parts.push(`Loading: ${once(loading)}`);
  if (computing.length > 0) parts.push(`${parts.length > 0 ? 'computing' : 'Computing'}: ${once(computing)}`);
  return parts.length > 0 ? parts.join('; ') : 'Idle';
}
