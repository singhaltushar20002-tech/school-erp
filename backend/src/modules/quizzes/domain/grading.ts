import type {
  AnswerKey,
  GivenAnswer,
  QuestionType,
} from '../entities/quiz.entity';

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * Marks for one answer, or null when the teacher has to mark it (a short
 * answer with no accepted answers given). Choice questions are all or
 * nothing; a blank answer scores 0. Pure: no Nest, no database.
 */
export function markAnswer(
  question: {
    type: QuestionType | `${QuestionType}`;
    answerKey: AnswerKey;
    marks: number;
  },
  given: GivenAnswer | undefined,
): number | null {
  const key = question.answerKey;
  const full = question.marks;
  // A blank answer is simply wrong, whatever the question type.
  if (given === undefined || given === null || given === '') return 0;
  switch (question.type) {
    case 'single':
    case 'multiple': {
      if (!Array.isArray(given)) return 0;
      const want = new Set(key.optionIds ?? []);
      const got = new Set(given);
      return want.size === got.size && [...want].every((id) => got.has(id))
        ? full
        : 0;
    }
    case 'true_false':
      return given === key.truth ? full : 0;
    case 'number': {
      const n = typeof given === 'number' ? given : Number(given);
      if (!Number.isFinite(n) || key.value === undefined) return 0;
      return Math.abs(n - key.value) <= (key.tolerance ?? 0) ? full : 0;
    }
    case 'short': {
      if (!key.accepted?.length) return null;
      const answer = norm(String(given));
      return key.accepted.some((a) => norm(a) === answer) ? full : 0;
    }
  }
  return 0;
}
