/**
 * The scatter plot's drawing settings that cost time on the graphics chip, and the viewer's choice
 * (X0 decision 2).
 *
 * @remarks
 * All three are regl-scatterplot settings fixed when the plot is made, so changing one redraws the
 * plot. `performanceMode` is the same as square points without blending, so it is not listed.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-23 (week 4, X0 decision 2).
 */

/** How the points are drawn. */
export interface DrawingSettings {
  /** Point size, CSS pixels. */
  readonly pointSize: number;
  /** Square points instead of round, anti-aliased ones. */
  readonly renderPointsAsSquares: boolean;
  /** No alpha blending of overlapping points. */
  readonly disableAlphaBlending: boolean;
}

/** The viewer's settings: 3 px round points, blended (V1 bake-off). */
export const VIEWER_DRAWING: DrawingSettings = Object.freeze({
  pointSize: 3,
  renderPointsAsSquares: false,
  disableAlphaBlending: false,
});
