'use client';

import { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ifoodLauncher } from '../../lib/ifood-widget';

function isIfoodFrame(frame: HTMLIFrameElement) {
  try {
    const url = new URL(frame.src);
    return url.protocol === 'https:' && url.hostname.endsWith('.ifood.com.br');
  } catch { return false; }
}

export function IfoodLauncherMark() {
  const mark = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = mark.current;
    if (!node || !window.ResizeObserver) return;
    let pending = 0;
    const frames = new Set<HTMLIFrameElement>();
    function visibleFrameAt(x: number, y: number) {
      const target = document.elementFromPoint(x, y);
      if (!(target instanceof HTMLIFrameElement) || !frames.has(target)) return null;
      const visible = target.checkVisibility
        ? target.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
        : getComputedStyle(target).opacity !== '0';
      return visible ? target : null;
    }
    const position = () => {
      pending = 0;
      // The app reserves a stable scrollbar gutter, which clientWidth can include.
      const root = document.documentElement;
      const launcher = ifoodLauncher(root.getBoundingClientRect().right, root.clientHeight, visibleFrameAt);
      if (!launcher) {
        node.hidden = true;
        return;
      }
      const { frame, left, top } = launcher;
      // Keep our non-interactive mark above a replacement frame at the same z-index.
      if (node.compareDocumentPosition(frame) & Node.DOCUMENT_POSITION_FOLLOWING) document.body.appendChild(node);
      node.style.left = left + 'px';
      node.style.top = top + 'px';
      node.hidden = false;
    };
    const schedule = () => {
      if (!pending) pending = requestAnimationFrame(position);
    };
    const size = new ResizeObserver(schedule);
    const visibility = new MutationObserver(schedule);
    function locate() {
      size.disconnect();
      visibility.disconnect();
      size.observe(document.documentElement);
      frames.clear();
      // The SDK can keep the authorization frame mounted alongside the launcher.
      for (const frame of document.querySelectorAll<HTMLIFrameElement>('iframe[src]')) {
        if (!isIfoodFrame(frame)) continue;
        frames.add(frame);
        size.observe(frame);
        const options = { attributes: true, attributeFilter: ['hidden', 'style', 'class'] };
        visibility.observe(frame, options);
        if (frame.parentElement) visibility.observe(frame.parentElement, options);
      }
      schedule();
    }
    const hasFrame = (item: Node) => item instanceof Element && (item.matches('iframe') || item.querySelector('iframe'));
    const changes = new MutationObserver(records => {
      if (records.some(r => r.type === 'attributes' ? r.target instanceof HTMLIFrameElement
        : [...r.addedNodes, ...r.removedNodes].some(hasFrame))) locate();
      else if (frames.size) schedule();
    });
    changes.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
    window.addEventListener('resize', schedule);
    document.addEventListener('transitionend', schedule, true);
    document.addEventListener('animationend', schedule, true);
    locate();
    return () => {
      window.removeEventListener('resize', schedule);
      document.removeEventListener('transitionend', schedule, true);
      document.removeEventListener('animationend', schedule, true);
      cancelAnimationFrame(pending);
      changes.disconnect();
      size.disconnect();
      visibility.disconnect();
    };
  }, []);
  return createPortal(
    <div ref={mark} hidden aria-hidden="true" className="pointer-events-none fixed z-[2147483647] size-[60px] rounded-full bg-[#ea1d2c] p-[13px]">
      {/* iFood symbol from Simple Icons v13, CC0. */}
      <svg viewBox="0 0 24 24" fill="white" focusable="false"><path d="M8.428 1.67c-4.65 0-7.184 4.149-7.184 6.998 0 2.294 2.2 3.299 4.25 3.299l-.006-.006c4.244 0 7.184-3.854 7.184-6.998 0-2.29-2.175-3.293-4.244-3.293zm11.328 0c-4.65 0-7.184 4.149-7.184 6.998 0 2.294 2.2 3.299 4.25 3.299l-.006-.006C21.061 11.96 24 8.107 24 4.963c0-2.29-2.18-3.293-4.244-3.293zM14.172 14.52l2.435 1.834c-2.17 2.07-6.124 3.525-9.353 3.17A8.913 8.913 0 01.23 14.541H0a9.598 9.598 0 008.828 7.758c3.814.24 7.323-.905 9.947-3.13l-.004.007 1.08 2.988 1.555-7.623-7.234-.02Z" /></svg>
    </div>, document.body,
  );
}
