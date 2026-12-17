const test = require('node:test');
const assert = require('node:assert/strict');
const {
  brasiliaInput,
  brasiliaInstant,
  brasiliaDate,
  pauseInstant,
} = require('../.test-dist/ifood-brasilia');
test('entrada e exibição usam horário de Brasília independentemente do dispositivo', () => {
  const when = Date.parse('2026-12-17T00:03:00Z');
  assert.equal(brasiliaInput(when), '2026-12-16T21:03');
  assert.equal(brasiliaInstant('2026-12-16T21:03'), '2026-12-17T00:03:00.000Z');
  assert.equal(brasiliaDate('2026-12-17T00:03:00Z'), '16/12/2026, 21:03:00');
  assert.equal(brasiliaDate('2026-12-16T21:03:00'), '16/12/2026, 21:03:00');
  assert.equal(pauseInstant('2026-12-16T21:03:00'), when);
  assert.equal(pauseInstant('2026-12-16T21:03:00-03:00'), when);
  assert.throws(() => brasiliaInstant('2026-02-31T21:03'));
});
