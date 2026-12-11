export type LearningStatus = 'pending' | 'approved' | 'rejected';
export type LearningDecision = 'approve' | 'reject';

export type LearningCandidate = {
  id: string;
  revision: number;
  status: LearningStatus;
  question: string;
  answer: string;
  occurrences: number;
  createdAt: string;
  lastSeenAt: string;
  reason: string;
};

export type LearningOverview = {
  mode: 'observe';
  collectionEnabled: boolean;
  liveLearningEnabled: false;
  counts: Record<LearningStatus, number>;
  lastAnalyzedAt: string | null;
  candidates: LearningCandidate[];
  signals: { code: string; label: string; count: number }[];
  returnedLimit?: number;
  totalCandidates?: number;
};

export type LearningDraft = { revision: number; question: string; answer: string };
export type LearningPreview = {
  matched: boolean;
  answer?: string;
  candidateId?: string;
  message: string;
  liveLearningEnabled: false;
};

/** Bind a review to the exact version the operator read, including after a refresh. */
export function learningDecisionPayload(candidate: LearningCandidate, draft: LearningDraft | undefined, decision: LearningDecision) {
  if (draft && draft.revision !== candidate.revision) {
    throw new Error('Esta sugestão foi atualizada. Confira a versão atual antes de decidir.');
  }
  if (decision === 'reject') return { decision, revision: candidate.revision };
  const question = (draft?.question ?? candidate.question).trim();
  const answer = (draft?.answer ?? candidate.answer).trim();
  if (!question || !answer) throw new Error('Preencha a pergunta e a resposta antes de aprovar.');
  if (question.length > 150 || answer.length > 400) {
    throw new Error('Use até 150 caracteres na pergunta e 400 na resposta.');
  }
  return { decision, revision: candidate.revision, question, answer };
}

/** Apply only a newer server revision; overlapping refreshes must not undo a review. */
export function replaceLearningCandidate(current: LearningOverview, updated: LearningCandidate): LearningOverview {
  const previous = current.candidates.find(candidate => candidate.id === updated.id);
  if (!previous || updated.revision <= previous.revision) return current;
  const counts = { ...current.counts };
  if (previous.status !== updated.status) {
    counts[previous.status] = Math.max(0, counts[previous.status] - 1);
    counts[updated.status] += 1;
  }
  return {
    ...current,
    counts,
    candidates: current.candidates.map(candidate => candidate.id === updated.id ? updated : candidate),
  };
}
