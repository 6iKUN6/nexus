/**
 * Width budget for the workspace's three columns (chat / detail / preview).
 * Pure functions so the drag handles, the overlay fallback and persistence
 * validation all clamp the same way.
 */

/** Below this the chat column stops being readable; panels must yield. */
export const CHAT_MIN = 440;
export const DETAIL_DEFAULT = 260;
export const DETAIL_RANGE = { min: 200, max: 420 } as const;
export const PREVIEW_DEFAULT = 400;
export const PREVIEW_RANGE = { min: 300, max: 760 } as const;
/** Detail panel width when it degrades to a slide-over (not draggable). */
export const DETAIL_OVERLAY_WIDTH = 320;

export function clampWidth(width: number, range: { min: number; max: number }): number {
  if (!Number.isFinite(width)) return range.min;
  return Math.min(range.max, Math.max(range.min, Math.round(width)));
}

export type PanelPlacement =
  | { mode: 'closed' }
  | { mode: 'inline'; width: number }
  | { mode: 'overlay'; width: number };

/**
 * An overlay floats over the timeline instead of taking layout space, so the
 * composer below stays fully visible and clickable. It never covers the whole
 * row: a sliver of chat stays visible as a click-away target.
 */
function overlayWidth(preferred: number, rowWidth: number): number {
  return Math.min(preferred, Math.max(240, rowWidth - 48));
}

/**
 * Where each side panel goes for the current row width. Panels shrink toward
 * their range minimum before degrading to a slide-over, so the overlay is the
 * last resort, not the default at narrow-but-workable widths. When both panels
 * are open but only one fits inline, the preview stays (it is content) and the
 * detail inspector floats (it is chrome) — matching macOS inspectors.
 */
export function computePanelLayout(opts: {
  rowWidth: number;
  detailOpen: boolean;
  detailWidth: number;
  previewOpen: boolean;
  previewWidth: number;
}): { detail: PanelPlacement; preview: PanelPlacement } {
  const { rowWidth, detailOpen, previewOpen } = opts;
  // Unmeasured first paint: assume plenty of room; the observer corrects it.
  if (rowWidth <= 0) {
    return {
      detail: detailOpen
        ? { mode: 'inline', width: clampWidth(opts.detailWidth, DETAIL_RANGE) }
        : { mode: 'closed' },
      preview: previewOpen
        ? { mode: 'inline', width: clampWidth(opts.previewWidth, PREVIEW_RANGE) }
        : { mode: 'closed' },
    };
  }
  const budget = rowWidth - CHAT_MIN;
  if (detailOpen && previewOpen && budget >= DETAIL_RANGE.min + PREVIEW_RANGE.min) {
    const detailW = clampWidth(
      Math.min(opts.detailWidth, budget - PREVIEW_RANGE.min),
      DETAIL_RANGE,
    );
    const previewW = clampWidth(Math.min(opts.previewWidth, budget - detailW), PREVIEW_RANGE);
    return {
      detail: { mode: 'inline', width: detailW },
      preview: { mode: 'inline', width: previewW },
    };
  }
  let preview: PanelPlacement = { mode: 'closed' };
  let remaining = budget;
  if (previewOpen) {
    if (budget >= PREVIEW_RANGE.min) {
      const width = clampWidth(Math.min(opts.previewWidth, budget), PREVIEW_RANGE);
      preview = { mode: 'inline', width };
      remaining = budget - width;
    } else {
      preview = { mode: 'overlay', width: overlayWidth(PREVIEW_DEFAULT, rowWidth) };
    }
  }
  let detail: PanelPlacement = { mode: 'closed' };
  if (detailOpen) {
    detail =
      remaining >= DETAIL_RANGE.min
        ? {
            mode: 'inline',
            width: clampWidth(Math.min(opts.detailWidth, remaining), DETAIL_RANGE),
          }
        : { mode: 'overlay', width: overlayWidth(DETAIL_OVERLAY_WIDTH, rowWidth) };
  }
  return { detail, preview };
}

/**
 * Largest width a panel may take right now: the row minus the space everyone
 * else needs. When even the range minimum doesn't fit, the minimum is
 * returned and the overlay fallback takes over instead of overflowing.
 */
export function panelMaxWidth(
  rowWidth: number,
  reserved: number,
  range: { min: number; max: number },
): number {
  return Math.max(range.min, Math.min(range.max, rowWidth - reserved));
}
