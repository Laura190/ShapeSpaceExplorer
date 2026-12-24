/**
 * The status strip and the capability notice (ticket R2; architecture plan §3.5).
 *
 * @remarks
 * - **The strip**, one line at the foot of the page: what the viewer is doing (idle, loading, computing,
 *   and the task), the frame rate, and warnings: "slow rendering" from the frame-time monitor, and long
 *   tasks where the browser reports them (Chromium). Its height is fixed and its text does not wrap, so a
 *   changing frame rate never resizes the plot above it. Its tooltip describes the device.
 * - **The notice**, in the header: what the capability check on load found that matters (no WebGL,
 *   missing extensions, software rendering, one background worker, little memory). Nothing when all is
 *   well.
 *
 * The logic is in `status/monitor.ts` and `status/activity.ts`.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-24 (ticket R2).
 */
import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { activities, activityText } from '../status/activity';
import { capabilityNotices, describeDevice, monitorText, readCapabilities, startMonitoring, type Capabilities, type MonitorState } from '../status/monitor';
import { bundle, featureColumn, ready } from '../store/store';
import { trackIndex } from '../tracks/store';

let capabilities: Capabilities | null = null;

/** The capability check, run once, on first use. */
export function deviceCapabilities(): Capabilities {
  capabilities ??= readCapabilities();
  return capabilities;
}

/** The capability check's notices, if any. */
export function CapabilityNotice() {
  const notices = capabilityNotices(deviceCapabilities());
  if (notices.length === 0) return null;
  return (
    // No role="note": that is the view note's (`viewNote`), which tests find by role. CI's browsers show
    // this notice (Firefox has no WebGL there; Chromium renders in software), so the two must not clash.
    <p class="note" data-testid="capability-notice">
      {notices.join(' ')}
    </p>
  );
}

/** What is being read now, from the store. */
function loading(): string[] {
  const out: string[] = [];
  const b = bundle.value;
  if (b.kind === 'loading') out.push(`reading ${b.folder}`);
  const open = ready.value;
  const tracks = trackIndex.value;
  if (open !== null && tracks !== null && tracks.of === open && tracks.kind === 'loading') out.push('reading the tracks');
  const column = featureColumn.value;
  if (open !== null && column !== null && column.of === open && column.state === 'loading') out.push(`reading ${column.name}`);
  return out;
}

/** The strip at the foot of the page. */
export function StatusStrip() {
  const monitor = useSignal<MonitorState | null>(null);
  useEffect(() => startMonitoring((state) => (monitor.value = state)), []);

  const activity = activityText(
    loading(),
    activities.value.map((a) => a.label),
  );
  const { fps, slow, longTasks } = monitorText(monitor.value);
  return (
    <footer class="status-strip" data-testid="status-strip" title={describeDevice(deviceCapabilities())}>
      <span data-testid="activity">{activity}</span>
      {fps !== '' && <span data-testid="fps">{fps}</span>}
      {/* Announced: it changes rarely. The long-task count can change every half second, so it isn't. */}
      <span class="warning" data-testid="slow-rendering" aria-live="polite">
        {slow}
      </span>
      {longTasks !== '' && (
        <span class="warning" data-testid="long-tasks">
          {longTasks}
        </span>
      )}
    </footer>
  );
}
