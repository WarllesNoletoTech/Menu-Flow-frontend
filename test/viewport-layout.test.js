const test = require('node:test');
const assert = require('node:assert/strict');
const { visibleViewportLayout } = require('../.test-dist/viewport-layout');

test('desktop and mobile without an on-screen keyboard keep the ordinary overlay bounds', () => {
  assert.deepEqual(visibleViewportLayout({ height: 900, offsetTop: 0, scale: 1 }, 900), { height: 900, top: 0, bottom: 0, compact: false });
  assert.deepEqual(visibleViewportLayout({ height: 844, offsetTop: 0, scale: 1 }, 844), { height: 844, top: 0, bottom: 0, compact: false });
});
test('a keyboard that does not resize the layout viewport moves a bottom sheet above the covered region', () => {
  assert.deepEqual(visibleViewportLayout({ height: 380, offsetTop: 0, scale: 1 }, 844), { height: 380, top: 0, bottom: 464, compact: true });
});
test('keyboard panning preserves a visible rectangle and resized layout does not add a second offset', () => {
  assert.deepEqual(visibleViewportLayout({ height: 380, offsetTop: 90, scale: 1 }, 844), { height: 380, top: 90, bottom: 374, compact: true });
  assert.deepEqual(visibleViewportLayout({ height: 380, offsetTop: 0, scale: 1 }, 380), { height: 380, top: 0, bottom: 0, compact: true });
});
test('pinch zoom and invalid geometry never force the overlay into a different accessible viewport', () => {
  for (const viewport of [{ height: 300, offsetTop: 0, scale: 2 }, { height: NaN, offsetTop: 0, scale: 1 }, { height: 0, offsetTop: 0, scale: 1 }]) assert.equal(visibleViewportLayout(viewport, 844), null);
  assert.deepEqual(visibleViewportLayout({ height: 400, offsetTop: -50, scale: 1 }, 844), { height: 400, top: 0, bottom: 444, compact: true });
});
