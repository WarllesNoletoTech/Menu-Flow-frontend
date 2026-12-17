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

const { verifyPause, pausePeriod } = require('../.test-dist/ifood-brasilia');
const sent = {
  id: 'recente',
  description: 'Cozinha sobrecarregada',
  start: '2026-12-17T01:09:54.000Z',
  end: '2026-12-17T01:24:54.000Z',
};
test('pausa de 15 minutos distingue o horário pedido do agendamento três horas depois', () => {
  const wrong = { ...sent, start: '2026-12-17T01:09:54-03:00', end: '2026-12-17T01:24:54-03:00' };
  const other = { ...sent, id: 'outra' };
  assert.equal(verifyPause(sent, [other]).state, 'pending');
  assert.deepEqual(verifyPause(sent, [other, wrong]), { state: 'different', saved: wrong });
  assert.equal(pausePeriod(sent), '16/12/2026, 22:09:54 até 16/12/2026, 22:24:54');
  assert.equal(pausePeriod(wrong), '17/12/2026, 01:09:54 até 17/12/2026, 01:24:54');
  const right = { ...sent, start: '2026-12-16T22:09:54-03:00', end: '2026-12-16T22:24:54-03:00' };
  assert.equal(verifyPause(sent, [right]).state, 'confirmed');
  assert.equal(verifyPause(sent, [{ ...right, end: '2026-12-16T22:25:00-03:00' }]).state, 'different');
});
test('sem identificador, exige motivo e período iguais', () => {
  const input = { ...sent, id: undefined };
  assert.equal(verifyPause(input, [{ ...sent, description: 'Intervalo' }]).state, 'pending');
  assert.equal(verifyPause(input, [sent]).state, 'confirmed');
});
