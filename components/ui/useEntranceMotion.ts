'use client';
import { useEffect, type RefObject } from 'react';
import { playEntrance } from '../../lib/visual-motion';

export function useEntranceMotion(target: RefObject<HTMLElement | null>, route: string | number) {
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    return playEntrance(target.current, window.matchMedia('(prefers-reduced-motion: reduce), print'));
  }, [target, route]);
}
