'use client';

import { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

// Only decorate the compact, visible iFood launcher. The official surface
// remains the sole pointer/keyboard target and owns all interactions.
export function IfoodLauncherMark() {
  const mark = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = mark.current;
    if (!node || !window.ResizeObserver) return;
    let frame: HTMLIFrameElement | undefined;
    function position() {
      if (!node) return;
      node.hidden = true;
      if (!frame?.isConnected) return;
      const { width, height, right, bottom } = frame.getBoundingClientRect();
      // The screenshot's launcher is 60px with 16px of outer spacing.
      // Allow transparent margins, but leave open panels and unknown layouts alone.
      if (width < 60 || height < 60 || width > 120 || height > 120 ||
          innerWidth - right > 80 || innerHeight - bottom > 80) return;
      const x = right - Math.min(width / 2, 46);
      const y = bottom - Math.min(height / 2, 46);
      if (document.elementFromPoint(x, y) !== frame || getComputedStyle(frame).opacity === '0') return;
      // The SDK may append its frame after React mounts, at the same z-index.
      // Move only our decorative portal within body, never the SDK node.
      if (node.compareDocumentPosition(frame) & Node.DOCUMENT_POSITION_FOLLOWING) document.body.appendChild(node);
      node.style.left = (x - 30) + 'px';
      node.style.top = (y - 30) + 'px';
      node.hidden = false;
    }
    const size = new ResizeObserver(position);
    const visibility = new MutationObserver(position);
    function locate() {
      const next = Array.from(document.querySelectorAll<HTMLIFrameElement>('iframe[src]')).find(item => {
        try {
          const url = new URL(item.src);
          return url.protocol === 'https:' && url.hostname.endsWith('.ifood.com.br');
        } catch { return false; }
      });
      if (frame !== next) {
        size.disconnect();
        visibility.disconnect();
        frame = next;
        if (frame) {
          size.observe(frame);
          const options = { attributes: true, attributeFilter: ['hidden', 'style', 'class'] };
          visibility.observe(frame, options);
          if (frame.parentElement) visibility.observe(frame.parentElement, options);
        }
      }
      position();
    }
    const changes = new MutationObserver(records => {
      if (!frame?.isConnected || records.some(r => r.type === 'attributes')) locate();
    });
    changes.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
    window.addEventListener('resize', position);
    locate();
    return () => {
      window.removeEventListener('resize', position);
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
