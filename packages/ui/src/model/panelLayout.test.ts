import { describe, expect, it } from 'vitest';
import {
  CHAT_MIN,
  clampWidth,
  computePanelLayout,
  DETAIL_DEFAULT,
  DETAIL_OVERLAY_WIDTH,
  DETAIL_RANGE,
  PREVIEW_DEFAULT,
  PREVIEW_RANGE,
  panelMaxWidth,
} from './panelLayout';

describe('clampWidth', () => {
  it('clamps into the range and rejects nonsense', () => {
    expect(clampWidth(500, DETAIL_RANGE)).toBe(DETAIL_RANGE.max);
    expect(clampWidth(100, DETAIL_RANGE)).toBe(DETAIL_RANGE.min);
    expect(clampWidth(260.6, DETAIL_RANGE)).toBe(261);
    expect(clampWidth(Number.NaN, DETAIL_RANGE)).toBe(DETAIL_RANGE.min);
  });
});

describe('computePanelLayout', () => {
  const layout = (
    rowWidth: number,
    opts: Partial<{
      detailOpen: boolean;
      detailWidth: number;
      previewOpen: boolean;
      previewWidth: number;
    }> = {},
  ) =>
    computePanelLayout({
      rowWidth,
      detailOpen: opts.detailOpen ?? true,
      detailWidth: opts.detailWidth ?? DETAIL_DEFAULT,
      previewOpen: opts.previewOpen ?? false,
      previewWidth: opts.previewWidth ?? PREVIEW_DEFAULT,
    });

  it('keeps the desired width inline when there is plenty of room', () => {
    expect(layout(1200)).toEqual({
      detail: { mode: 'inline', width: DETAIL_DEFAULT },
      preview: { mode: 'closed' },
    });
  });

  it('shrinks a panel toward its minimum before falling back to overlay', () => {
    const { detail } = layout(CHAT_MIN + 230);
    expect(detail).toEqual({ mode: 'inline', width: 230 });
  });

  it('overlays the detail panel only when even its minimum no longer fits', () => {
    const { detail } = layout(CHAT_MIN + DETAIL_RANGE.min - 1);
    expect(detail).toEqual({ mode: 'overlay', width: DETAIL_OVERLAY_WIDTH });
  });

  it('overlays the preview instead of letting it overflow the window', () => {
    const { preview } = layout(CHAT_MIN + PREVIEW_RANGE.min - 1, {
      detailOpen: false,
      previewOpen: true,
    });
    expect(preview.mode).toBe('overlay');
  });

  it('fits both panels inline once their minimums fit, splitting the slack', () => {
    const { detail, preview } = layout(CHAT_MIN + DETAIL_DEFAULT + PREVIEW_DEFAULT + 116, {
      previewOpen: true,
    });
    expect(detail).toEqual({ mode: 'inline', width: DETAIL_DEFAULT });
    expect(preview).toEqual({
      mode: 'inline',
      // preview gets what detail leaves behind, capped by its own desire
      width: Math.min(PREVIEW_DEFAULT, 776 - DETAIL_DEFAULT),
    });
  });

  it('when only one panel fits inline, the preview stays and the inspector floats', () => {
    const { detail, preview } = layout(CHAT_MIN + PREVIEW_RANGE.min + 50, { previewOpen: true });
    expect(preview).toEqual({ mode: 'inline', width: PREVIEW_RANGE.min + 50 });
    expect(detail.mode).toBe('overlay');
  });

  it('an overlay never spans the whole row, leaving a chat sliver visible', () => {
    const row = CHAT_MIN + 100;
    const { detail } = layout(row);
    expect(detail.mode).toBe('overlay');
    if (detail.mode === 'overlay') expect(detail.width).toBeLessThan(row);
  });

  it('an unmeasured row renders panels inline at their clamped desired widths', () => {
    expect(layout(0, { previewOpen: true })).toEqual({
      detail: { mode: 'inline', width: DETAIL_DEFAULT },
      preview: { mode: 'inline', width: PREVIEW_DEFAULT },
    });
  });
});

describe('panelMaxWidth', () => {
  it('is the row minus what everyone else needs, capped by the range', () => {
    expect(panelMaxWidth(2000, CHAT_MIN + DETAIL_DEFAULT, PREVIEW_RANGE)).toBe(PREVIEW_RANGE.max);
    expect(panelMaxWidth(1000, CHAT_MIN + DETAIL_DEFAULT, PREVIEW_RANGE)).toBe(300);
  });

  it('never drops below the range minimum even when the row is tiny', () => {
    expect(panelMaxWidth(500, CHAT_MIN + DETAIL_DEFAULT, PREVIEW_RANGE)).toBe(PREVIEW_RANGE.min);
  });
});
