const test = require('node:test');
const assert = require('node:assert/strict');
const { acquireScrollLock, isOutsideDialog, openModal } = require('../.test-dist/modal-lifecycle');

function documentFixture(value = '', priority = '') {
  const entries = new Map(value ? [['overflow', { value, priority }]] : []);
  return { body: { style: {
    getPropertyValue: name => entries.get(name)?.value ?? '',
    getPropertyPriority: name => entries.get(name)?.priority ?? '',
    setProperty: (name, value, priority = '') => entries.set(name, { value, priority }),
    removeProperty: name => entries.delete(name),
  } } };
}

class DialogFixture extends EventTarget {
  constructor(document) {
    super();
    this.ownerDocument = document;
    this.open = false;
    this.opens = 0;
    this.closes = 0;
  }
  showModal() { this.open = true; this.opens++; }
  close() {
    if (!this.open) return;
    this.open = false;
    this.closes++;
    // Native close events are queued. This exposes cleanup/reopen races.
    queueMicrotask(() => this.dispatchEvent(new Event('close')));
  }
}

const overflow = document => document.body.style.getPropertyValue('overflow');

test('overlay restores absent or explicit inline scrolling exactly once', () => {
  for (const [original, priority] of [['', ''], ['auto', 'important'], ['scroll', '']]) {
    const document = documentFixture(original, priority);
    const release = acquireScrollLock(document);
    assert.equal(overflow(document), 'hidden');
    release(); release();
    assert.equal(overflow(document), original);
    assert.equal(document.body.style.getPropertyPriority('overflow'), priority);
  }
});

test('drawer and nested dialogs keep scrolling locked until the last owner closes in any order', () => {
  for (const order of [[0, 1, 2], [2, 1, 0], [1, 0, 2]]) {
    const document = documentFixture();
    const owners = [acquireScrollLock(document), acquireScrollLock(document), acquireScrollLock(document)];
    owners[order[0]]();
    assert.equal(overflow(document), 'hidden');
    owners[order[0]]();
    owners[order[1]]();
    assert.equal(overflow(document), 'hidden');
    owners[order[2]]();
    assert.equal(overflow(document), '');
  }
});

test('closing an overlay cannot undo a later unrelated scroll-style change', () => {
  const document = documentFixture('scroll');
  const release = acquireScrollLock(document);
  document.body.style.setProperty('overflow', 'auto');
  release();
  assert.equal(overflow(document), 'auto');
});

test('overlay locks in separate documents are independent', () => {
  const first = documentFixture();
  const second = documentFixture('auto');
  const releaseFirst = acquireScrollLock(first);
  const releaseSecond = acquireScrollLock(second);
  releaseFirst();
  assert.equal(overflow(first), '');
  assert.equal(overflow(second), 'hidden');
  releaseSecond();
  assert.equal(overflow(second), 'auto');
});

test('native dialog close releases scrolling and notifies state without waiting for unmount', async () => {
  const document = documentFixture();
  const dialog = new DialogFixture(document);
  let closed = 0;
  const cleanup = openModal(dialog, () => closed++);
  assert.equal(dialog.open, true);
  assert.equal(overflow(document), 'hidden');
  dialog.close();
  await Promise.resolve();
  assert.equal(overflow(document), '');
  assert.equal(closed, 1);
  cleanup(); cleanup();
  assert.equal(closed, 1);
  assert.equal(dialog.closes, 1);
});

test('cleanup and immediate reopen ignore the old queued close event and preserve the new scroll lock', async () => {
  const document = documentFixture();
  const dialog = new DialogFixture(document);
  let closed = 0;
  const firstCleanup = openModal(dialog, () => closed++);
  firstCleanup();
  const secondCleanup = openModal(dialog, () => closed++);
  await Promise.resolve();
  assert.equal(dialog.open, true);
  assert.equal(overflow(document), 'hidden');
  assert.equal(closed, 0);
  secondCleanup();
  await Promise.resolve();
  assert.equal(dialog.open, false);
  assert.equal(overflow(document), '');
  assert.equal(closed, 0, 'Unmount cleanup must not fire the closed state callback.');
});

test('closing one native dialog leaves a concurrent drawer or dialog locked', async () => {
  const document = documentFixture();
  const releaseDrawer = acquireScrollLock(document);
  const first = new DialogFixture(document);
  const second = new DialogFixture(document);
  const cleanFirst = openModal(first);
  const cleanSecond = openModal(second);
  first.close();
  await Promise.resolve();
  cleanFirst();
  assert.equal(overflow(document), 'hidden');
  releaseDrawer();
  assert.equal(overflow(document), 'hidden');
  cleanSecond();
  assert.equal(overflow(document), '');
});

test('a failed native open does not take a scroll lock; failed close still releases it', () => {
  const document = documentFixture('auto');
  const dialog = new DialogFixture(document);
  dialog.showModal = () => { throw new Error('Cannot open'); };
  assert.throws(() => openModal(dialog), /Cannot open/);
  assert.equal(overflow(document), 'auto');
  dialog.showModal = DialogFixture.prototype.showModal;
  const cleanup = openModal(dialog);
  dialog.close = () => { throw new Error('Cannot close'); };
  assert.throws(cleanup, /Cannot close/);
  assert.equal(overflow(document), 'auto');
});

test('dialog content, its scrollbar and borders are not backdrop clicks', () => {
  const rect = { left: 30, right: 430, top: 80, bottom: 680 };
  for (const [x, y] of [[30, 80], [430, 680], [429, 300], [230, 400]]) {
    assert.equal(isOutsideDialog(rect, x, y), false);
  }
  for (const [x, y] of [[29, 300], [431, 300], [230, 79], [230, 681]]) {
    assert.equal(isOutsideDialog(rect, x, y), true);
  }
});
