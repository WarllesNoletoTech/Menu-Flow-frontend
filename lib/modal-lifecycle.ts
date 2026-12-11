type ScrollLock = {
  owners: number;
  body: HTMLElement;
  overflow: string;
  priority: string;
};

const scrollLocks = new WeakMap<Document, ScrollLock>();

/** One shared lock for drawers and dialogs, regardless of their closing order. */
export function acquireScrollLock(document: Document): () => void {
  let lock = scrollLocks.get(document);
  if (!lock) {
    lock = {
      owners: 0,
      body: document.body,
      overflow: document.body.style.getPropertyValue('overflow'),
      priority: document.body.style.getPropertyPriority('overflow'),
    };
    scrollLocks.set(document, lock);
    lock.body.style.setProperty('overflow', 'hidden', lock.priority);
  }
  lock.owners += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    lock.owners -= 1;
    if (lock.owners > 0) return;
    scrollLocks.delete(document);
    // Another owner outside this helper may have deliberately changed the
    // inline style while the overlay was open; do not undo that newer change.
    if (lock.body.style.getPropertyValue('overflow') !== 'hidden') return;
    if (lock.overflow) lock.body.style.setProperty('overflow', lock.overflow, lock.priority);
    else lock.body.style.removeProperty('overflow');
  };
}

/**
 * Native dialogs supply focus trapping, inert background and focus restoration.
 * Tie the scroll lock to their actual lifetime, including native close events,
 * cleanup after navigation, and React's setup/cleanup/setup development cycle.
 */
export function openModal(dialog: HTMLDialogElement, onNativeClose?: () => void): () => void {
  if (!dialog.open) dialog.showModal();
  const releaseScroll = acquireScrollLock(dialog.ownerDocument);
  let active = true;
  const onClose = () => {
    // close() queues its event. An older cycle can dispatch after this dialog
    // has reopened; that event must not close the new modal or release its lock.
    if (!active || dialog.open) return;
    releaseScroll();
    onNativeClose?.();
  };
  dialog.addEventListener('close', onClose);
  return () => {
    if (!active) return;
    active = false;
    dialog.removeEventListener('close', onClose);
    try { if (dialog.open) dialog.close(); }
    finally { releaseScroll(); }
  };
}

export function isOutsideDialog(rect: Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>, x: number, y: number): boolean {
  return x < rect.left || x > rect.right || y < rect.top || y > rect.bottom;
}
