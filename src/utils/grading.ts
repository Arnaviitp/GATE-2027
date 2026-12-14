import type { AttemptRecord, AttemptSummary, Question, UserAnswer } from '../types';

export function isAnswerProvided(q: Question, ans: UserAnswer | undefined): boolean {
  if (ans === undefined || ans === null) return false;
  if (q.type === 'MSQ') {
    return Array.isArray(ans) && ans.length > 0;
  }
  return typeof ans === 'string' && ans.trim().length > 0;
}

export function checkAnswer(q: Question, ans: UserAnswer | undefined): boolean {
  if (!isAnswerProvided(q, ans)) return false;

  if (q.type === 'MCQ') {
    const userStr = Array.isArray(ans) ? ans[0] : String(ans).trim().toUpperCase();
    return userStr === String(q.correctAnswer).trim().toUpperCase();
  }

  if (q.type === 'MSQ') {
    const userArr = Array.isArray(ans) ? [...ans].map((x) => x.trim().toUpperCase()).sort() : [];
    const correctArr = Array.isArray(q.correctAnswer)
      ? [...q.correctAnswer].map((x) => String(x).trim().toUpperCase()).sort()
      : [];
    if (userArr.length === 0 || userArr.length !== correctArr.length) return false;
    return userArr.every((val, idx) => val === correctArr[idx]);
  }

  if (q.type === 'NAT') {
    const raw = typeof ans === 'string' ? ans.trim() : '';
    if (!raw) return false;
    const num = Number(raw);
    if (!Number.isFinite(num)) return false;

    if (q.natRange) {
      const eps = 1e-6;
      return num >= q.natRange.min - eps && num <= q.natRange.max + eps;
    }

    const expected = Number(String(q.correctAnswer).trim());
    if (!Number.isFinite(expected)) return false;
    return Math.abs(num - expected) <= 1e-6;
  }

  return false;
}

export function getQuestionEarnedMarks(q: Question, ans: UserAnswer | undefined): number {
  if (!isAnswerProvided(q, ans)) return 0;
  const correct = checkAnswer(q, ans);
  if (correct) return q.marks;
  // GATE official negative marking applies ONLY to MCQ
  if (q.type === 'MCQ') {
    return -(q.marks / 3);
  }
  return 0;
}

export function formatCorrectAnswer(q: Question): string {
  if (Array.isArray(q.correctAnswer)) {
    return q.correctAnswer.join(', ');
  }
  if (q.type === 'NAT' && q.natRange) {
    if (q.natRange.min === q.natRange.max) {
      return String(q.correctAnswer);
    }
    return `${q.correctAnswer} (Range: ${q.natRange.min} to ${q.natRange.max})`;
  }
  return String(q.correctAnswer);
}

export function formatUserAnswer(q: Question, ans: UserAnswer | undefined): string {
  if (!isAnswerProvided(q, ans)) return 'Not Attempted';
  if (q.type === 'MSQ' && Array.isArray(ans)) {
    return [...ans].sort().join(', ');
  }
  return String(ans);
}

export function formatMarksValue(val: number): string {
  const rounded = Math.round(val * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

export function calculateAttemptSummary(
  attempt: Pick<AttemptRecord, 'questionIds' | 'answers' | 'submitted' | 'mode' | 'status'>,
  questionMap: Record<string, Question>
): AttemptSummary {
  const totalQuestions = attempt.questionIds.length;
  let attemptedCount = 0;
  let correctCount = 0;
  let incorrectCount = 0;
  let unansweredCount = 0;
  let score = 0;
  let maxMarks = 0;

  const canEvaluate = attempt.status === 'submitted' || attempt.mode !== 'test';

  for (const qid of attempt.questionIds) {
    const q = questionMap[qid];
    if (!q) continue;
    maxMarks += q.marks;
    const ans = attempt.answers[qid];
    const hasAns = isAnswerProvided(q, ans);

    if (hasAns) {
      attemptedCount++;
      if (canEvaluate && (attempt.status === 'submitted' || attempt.submitted[qid])) {
        const ok = checkAnswer(q, ans);
        score += getQuestionEarnedMarks(q, ans);
        if (ok) correctCount++;
        else incorrectCount++;
      }
    } else {
      unansweredCount++;
    }
  }

  const evaluatedCount = correctCount + incorrectCount;
  const accuracy = evaluatedCount > 0 ? Math.round((correctCount / evaluatedCount) * 100) : 0;

  return {
    totalQuestions,
    attemptedCount,
    correctCount,
    incorrectCount,
    unansweredCount,
    score: canEvaluate ? Math.round(score * 100) / 100 : null,
    maxMarks: Math.round(maxMarks * 100) / 100,
    accuracy,
  };
}
