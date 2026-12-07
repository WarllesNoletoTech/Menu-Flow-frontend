'use client';
import { useEffect } from 'react';

/** Keep dialog height within the visible viewport when a mobile keyboard opens. */
export function ViewportObserver() {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const root = document.documentElement;
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        // Do not interfere with pinch zoom or accessibility magnification.
        if (Math.abs(viewport.scale - 1) < .01) root.style.setProperty('--mf-visible-height', `${Math.round(viewport.height)}px`);
        else root.style.removeProperty('--mf-visible-height');
      });
    };
    update();
    viewport.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      cancelAnimationFrame(frame);
      viewport.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      root.style.removeProperty('--mf-visible-height');
    };
  }, []);
  return null;
}
