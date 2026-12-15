const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { playEntrance } = require('../.test-dist/visual-motion');
function fixture(reduced = false) {
  let calls = 0, cancels = 0, frames, options;
  const listeners = new Set();
  const media = { matches: reduced, addEventListener: (type, fn) => listeners.add(fn), removeEventListener: (type, fn) => listeners.delete(fn) };
  const target = { animate: (f, o) => { calls++; frames = f; options = o; return {cancel: () => cancels++}; } };
  return { target, media, listeners, info: () => ({ calls, cancels, frames, options }) };
}
test('entrance is brief and only changes opacity, not geometry or interaction', () => {
  const f = fixture();
  const cleanup = playEntrance(f.target, f.media);
  assert.equal(f.info().calls, 1);
  assert.ok(f.info().options.duration <= 200);
  assert.deepEqual(f.info().frames, [{opacity: .94}, {opacity: 1}]);
  assert.equal(f.info().options.fill, 'none');
  assert.equal(f.listeners.size, 1);
  cleanup();
  assert.equal(f.info().cancels, 1);
  assert.equal(f.listeners.size, 0);
});
test('reduced motion, printing and unavailable animation support are safe', () => {
  const f = fixture(true);
  playEntrance(f.target, f.media)();
  assert.equal(f.info().calls, 0);
  assert.doesNotThrow(() => playEntrance(null, f.media)());
  assert.doesNotThrow(() => playEntrance({}, {matches: false})());
});
test('preference changes stop ongoing animation and navigation removes the listener', () => {
  const f = fixture();
  const cleanup = playEntrance(f.target, f.media);
  for (const fn of f.listeners) fn();
  assert.equal(f.info().cancels, 1);
  cleanup();
  assert.equal(f.listeners.size, 0);
});
test('shared visual stylesheet covers all app shells and respects motion and print preferences', () => {
  const root = path.join(__dirname, '..');
  const css = fs.readFileSync(path.join(root, 'app/visual-polish.css'), 'utf8');
  const layout = fs.readFileSync(path.join(root, 'app/layout.tsx'), 'utf8');
  assert.ok(layout.includes("import './visual-polish.css'"));
  for (const name of ['mf-dashboard','mf-courier-shell','mf-public-menu','mf-auth-shell','mf-portal','mf-card','mf-panel','mf-dialog','mf-chart-series'])
    assert.ok(css.includes('.'+name), name);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /@media print/);
  assert.doesNotMatch(css, /transition:\s*all|will-change:|backdrop-filter:/);
});
