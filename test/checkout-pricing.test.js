const test = require('node:test');
const assert = require('node:assert/strict');
const { isCheckoutQuote, parseCashTenderedCents, updatedCheckoutQuote } = require('../.test-dist/checkout-pricing');

const quote = {
  subtotalCents: 2900,
  deliveryFeeCents: 600,
  discountCents: 0,
  customerServiceFeeCents: 0,
  developmentFeeCents: 275,
  totalCents: 3775,
};

test('aceita o resumo do checkout em centavos inteiros seguros', () => {
  assert.equal(isCheckoutQuote(quote), true);
  assert.equal(isCheckoutQuote({ ...quote, developmentFeeCents: 0, totalCents: 3500 }), true);
  assert.equal(isCheckoutQuote({ ...quote, developmentFeeCents: undefined }), false);
  assert.equal(isCheckoutQuote({ ...quote, developmentFeeCents: 2.75 }), false);
  assert.equal(isCheckoutQuote({ ...quote, totalCents: Number.MAX_SAFE_INTEGER + 1 }), false);
});

test('oferece reconfirmação somente para um conflito de preço com resumo válido', () => {
  const response = { code: 'CHECKOUT_QUOTE_CHANGED', quote };
  assert.deepEqual(updatedCheckoutQuote(409, response), quote);
  assert.equal(updatedCheckoutQuote(400, response), undefined);
  assert.equal(updatedCheckoutQuote(409, { code: 'OTHER_CONFLICT', quote }), undefined);
  assert.equal(updatedCheckoutQuote(409, { ...response, quote: { developmentFeeCents: 100 } }), undefined);
});

test('interpreta dinheiro para troco sem perder centavos no limite de precisão', () => {
  assert.equal(parseCashTenderedCents('R$ 1.050,50'), 105050);
  assert.equal(parseCashTenderedCents('2,035'), 204);
  assert.equal(parseCashTenderedCents('90071992547409,90'), Number.MAX_SAFE_INTEGER - 1);
  assert.equal(parseCashTenderedCents('90071992547409,91'), Number.MAX_SAFE_INTEGER);
  assert.equal(parseCashTenderedCents('90071992547409,92'), undefined);
  assert.equal(parseCashTenderedCents('R$'), undefined);
});
