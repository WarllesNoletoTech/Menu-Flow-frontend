// Navigation-only entrance. No remount, layout animation or blocking timer.
export function playEntrance(target: HTMLElement | null, preference: MediaQueryList) {
  const noop = () => undefined;
  if (!target || preference.matches || typeof target.animate !== 'function') return noop;
  const animation = target.animate([{ opacity: .94 }, { opacity: 1 }], {
    duration: 180, easing: 'cubic-bezier(.2,.75,.25,1)', fill: 'none',
  });
  const stop = () => animation.cancel();
  preference.addEventListener?.('change', stop);
  return () => {
    preference.removeEventListener?.('change', stop);
    stop();
  };
}
