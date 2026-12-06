const test = require('node:test');
const assert = require('node:assert/strict');
const { formatDevelopmentFee, parseDevelopmentFeeCents } = require('../.test-dist/development-fee');

test('converte reais com vírgula ou ponto em centavos inteiros', () => {
  assert.equal(parseDevelopmentFeeCents('1,00'), 100);
  assert.equal(parseDevelopmentFeeCents('0.01'), 1);
  assert.equal(parseDevelopmentFeeCents(' 2,5 '), 250);
  assert.equal(parseDevelopmentFeeCents('0'), 0);
  assert.equal(parseDevelopmentFeeCents('90071992547409,91'), Number.MAX_SAFE_INTEGER);
});

test('rejeita taxas negativas, imprecisas ou acima do intervalo seguro', () => {
  for (const input of ['', '-1', '1,001', '1e2', '1.234,56', '1,', '90071992547409,92']) {
    assert.equal(parseDevelopmentFeeCents(input), null, input);
  }
});

test('formata o valor padrão e preserva centavos no limite de precisão', () => {
  assert.equal(formatDevelopmentFee(100).replace(/\s/g, ' '), 'R$ 1,00');
  assert.equal(formatDevelopmentFee(Number.MAX_SAFE_INTEGER).replace(/\s/g, ' '), 'R$ 90.071.992.547.409,91');
  assert.equal(formatDevelopmentFee(Number.MAX_SAFE_INTEGER, 'input'), '90071992547409,91');
});
