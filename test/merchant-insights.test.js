const assert = require('node:assert/strict');
const test = require('node:test');
const { dateAtShop, numberOfDays, precedingRange, presetRange, salesTrend, timeAtShop } = require('../.test-dist/merchant-insights');

test('datas e horários do painel usam o fuso do estabelecimento', () => {
  const instant = new Date('2026-12-07T01:30:00Z');
  assert.equal(dateAtShop('America/Sao_Paulo', instant), '2026-12-06');
  assert.equal(dateAtShop('UTC', instant), '2026-12-07');
  assert.equal(dateAtShop('invalid', instant), '2026-12-06');
  assert.equal(timeAtShop(instant.toISOString(), 'America/Sao_Paulo'), '22:30');
});

test('semana comercial começa na terça e compara o mesmo número de dias', () => {
  assert.deepEqual(presetRange('week', '2026-12-07'), { start: '2026-12-01', end: '2026-12-07' });
  const week = presetRange('week', '2026-12-08');
  assert.deepEqual(week, { start: '2026-12-08', end: '2026-12-08' });
  assert.deepEqual(presetRange('lastWeek', '2026-12-08'), { start: '2026-12-01', end: '2026-12-07' });
  assert.deepEqual(precedingRange(week), { start: '2026-12-07', end: '2026-12-07' });
  const month = presetRange('lastMonth', '2024-03-01');
  assert.deepEqual(month, { start: '2024-02-01', end: '2024-02-29' });
  assert.equal(numberOfDays(precedingRange(month)), numberOfDays(month));
});

test('agrega os valores observados em dias, semanas e meses e mantém período sem vendas vazio', () => {
  const range = { start: '2026-11-30', end: '2026-12-03' };
  const sales = [{ date: '2026-11-30', salesCents: 5000 }, { date: '2026-12-02', salesCents: 3000 }];
  assert.deepEqual(salesTrend(sales, range, 'day').map(item => item.value), [5000, 0, 3000, 0]);
  assert.deepEqual(salesTrend(sales, range, 'week'), [{ label: '24/11', value: 5000 }, { label: '01/12', value: 3000 }]);
  assert.deepEqual(salesTrend(sales, range, 'month'), [{ label: '11/2026', value: 5000 }, { label: '12/2026', value: 3000 }]);
  assert.deepEqual(salesTrend([], range, 'day'), []);
});
