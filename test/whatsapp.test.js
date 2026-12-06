const test = require('node:test');
const assert = require('node:assert/strict');
const { buildWhatsAppUrl, normalizeWhatsAppText } = require('../.test-dist/whatsapp');

test('mensagem do WhatsApp mantém UTF-8 pt-BR e remove espaços Unicode problemáticos', () => {
  const text = normalizeWhatsAppText('Relatório - Redenção\nTaxa: R$ 1,00');
  assert.equal(text, 'Relatório - Redenção\nTaxa: R$ 1,00');
  const url = buildWhatsAppUrl('(94) 99999-9999', text);
  assert.equal(decodeURIComponent(url.split('text=')[1]), text);
  assert.doesNotMatch(text, /�/);
});

const { commercialWhatsAppUrl, DEMO_WHATSAPP_MESSAGE, COMMERCIAL_WHATSAPP_MESSAGE } = require('../.test-dist/whatsapp');
test('CTA de demonstração usa contato comercial e mensagem predefinida',()=>{
  const url = new URL(commercialWhatsAppUrl('+55 (94) 99999-9999'));
  assert.equal(url.origin,'https://wa.me');assert.equal(url.pathname,'/5594999999999');assert.equal(url.searchParams.get('text'),DEMO_WHATSAPP_MESSAGE);
});
test('CTA de contato tem mensagem própria e não inventa telefone',()=>{
  assert.equal(new URL(commercialWhatsAppUrl('5594999999999',COMMERCIAL_WHATSAPP_MESSAGE)).searchParams.get('text'),COMMERCIAL_WHATSAPP_MESSAGE);
  assert.equal(commercialWhatsAppUrl(undefined),undefined);assert.equal(commercialWhatsAppUrl('123'),undefined);
});
