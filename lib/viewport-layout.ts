export type VisibleViewport = { height: number; offsetTop: number; scale: number };

/** Fixed overlays must fit the visual viewport, including keyboards that pan it. */
export function visibleViewportLayout(viewport: VisibleViewport, layoutHeight: number) {
  if (![viewport.height, viewport.offsetTop, viewport.scale, layoutHeight].every(Number.isFinite)
    || viewport.height <= 0 || layoutHeight <= 0 || Math.abs(viewport.scale - 1) >= .01) return null;
  const height = Math.round(Math.min(viewport.height, layoutHeight));
  const top = Math.max(0, Math.min(Math.round(viewport.offsetTop), layoutHeight - height));
  return { height, top, bottom: Math.max(0, Math.round(layoutHeight - height - top)), compact: height < 500 };
}
