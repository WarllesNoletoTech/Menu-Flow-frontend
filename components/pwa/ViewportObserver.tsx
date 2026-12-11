'use client';
import { useEffect } from 'react';
import { visibleViewportLayout } from '../../lib/viewport-layout';

/** Keep dialog height within the visible viewport when a mobile keyboard opens. */
export function ViewportObserver() {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const root = document.documentElement;
    let frame = 0;
    const clear = () => {
      for (const property of ['--mf-visible-height', '--mf-visible-top', '--mf-visible-bottom']) root.style.removeProperty(property);
      root.removeAttribute('data-mf-compact-viewport');
    };
    const update = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        // Do not interfere with pinch zoom or accessibility magnification.
        const layout = visibleViewportLayout(viewport, window.innerHeight);
        if (!layout) { clear(); return; }
        root.style.setProperty('--mf-visible-height', `${layout.height}px`);
        root.style.setProperty('--mf-visible-top', `${layout.top}px`);
        root.style.setProperty('--mf-visible-bottom', `${layout.bottom}px`);
        root.toggleAttribute('data-mf-compact-viewport', layout.compact);
      });
    };
    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      cancelAnimationFrame(frame);
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      clear();
    };
  }, []);
  return null;
}
