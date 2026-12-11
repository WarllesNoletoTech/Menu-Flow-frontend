const test = require('node:test');
const assert = require('node:assert/strict');
const { learningDecisionPayload, replaceLearningCandidate } = require('../.test-dist/whatsapp-learning');

const candidate = (patch = {}) => ({
  id: 'knowledge-a', revision: 3, status: 'pending', question: 'Tem estacionamento?',
  answer: 'Temos estacionamento próprio.', occurrences: 2, createdAt: '2026-12-11T00:00:00Z',
  lastSeenAt: '2026-12-11T01:00:00Z', reason: 'Resposta humana capturada para revisão.', ...patch,
});
const overview = (row = candidate()) => ({
  mode: 'observe', collectionEnabled: true, liveLearningEnabled: false,
  counts: { pending: 5, approved: 7, rejected: 2 }, lastAnalyzedAt: null,
  candidates: [row], signals: [],
});

test('a review submits the edited content with the version the operator read', () => {
  assert.deepEqual(learningDecisionPayload(candidate(), {
    revision: 3, question: ' Há estacionamento? ', answer: ' Temos vagas próprias. ',
  }, 'approve'), {
    decision: 'approve', revision: 3, question: 'Há estacionamento?', answer: 'Temos vagas próprias.',
  });
});

test('a refresh revealing another review cannot silently approve or reject an older draft', () => {
  const stale = { revision: 2, question: 'Tem estacionamento?', answer: 'Resposta antiga.' };
  for (const decision of ['approve', 'reject']) {
    assert.throws(() => learningDecisionPayload(candidate(), stale, decision), /atualizada/);
  }
  assert.equal(stale.answer, 'Resposta antiga.');
});

test('rejection does not send edited question or answer to the knowledge base', () => {
  const draft = { revision: 3, question: 'Não salvar este texto', answer: 'Nem esta resposta.' };
  assert.deepEqual(learningDecisionPayload(candidate(), draft, 'reject'), { decision: 'reject', revision: 3 });
});

test('blank or oversized edited answers cannot be approved from the interface', () => {
  const current = candidate();
  assert.throws(() => learningDecisionPayload(current, { revision: 3, question: ' ', answer: current.answer }, 'approve'), /Preencha/);
  assert.throws(() => learningDecisionPayload(current, { revision: 3, question: current.question, answer: 'a'.repeat(401) }, 'approve'), /400/);
  assert.throws(() => learningDecisionPayload(current, { revision: 3, question: 'a'.repeat(151), answer: current.answer }, 'approve'), /150/);
});

test('a confirmed review updates counts without changing other knowledge or live mode', () => {
  const before = overview();
  const updated = candidate({ revision: 4, status: 'approved', answer: 'Temos vagas próprias.' });
  const after = replaceLearningCandidate(before, updated);
  assert.deepEqual(after.counts, { pending: 4, approved: 8, rejected: 2 });
  assert.equal(after.candidates[0].answer, updated.answer);
  assert.equal(after.liveLearningEnabled, false);
  assert.equal(after.mode, 'observe');
  assert.equal(before.candidates[0].status, 'pending');
});

test('duplicated and stale review responses cannot double-count or undo a newer decision', () => {
  const current = overview(candidate({ revision: 4, status: 'approved' }));
  assert.equal(replaceLearningCandidate(current, candidate({ revision: 3, status: 'rejected' })), current);
  assert.equal(replaceLearningCandidate(current, candidate({ revision: 4, status: 'approved' })), current);
  assert.equal(replaceLearningCandidate(current, candidate({ id: 'another-store', revision: 8 })), current);
});

test('editing already approved knowledge preserves the aggregate status counts', () => {
  const current = overview(candidate({ revision: 4, status: 'approved' }));
  const updated = replaceLearningCandidate(current, candidate({ revision: 5, status: 'approved', answer: 'Nova resposta revisada.' }));
  assert.deepEqual(updated.counts, current.counts);
  assert.equal(updated.candidates[0].answer, 'Nova resposta revisada.');
});
