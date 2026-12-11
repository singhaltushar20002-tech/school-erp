import ExcelJS from 'exceljs';
import { QuestionType } from '../entities/quiz.entity';
import { QuizService } from '../services/quiz.service';
import { markAnswer } from './grading';

describe('markAnswer', () => {
  const q = (type: QuestionType, answerKey: object, marks = 2) => ({
    type,
    answerKey,
    marks,
  });

  it('gives full marks only for exactly the right options', () => {
    const multi = q(QuestionType.MULTIPLE, { optionIds: ['A', 'C'] });
    expect(markAnswer(multi, ['C', 'A'])).toBe(2);
    expect(markAnswer(multi, ['A'])).toBe(0);
    expect(markAnswer(multi, ['A', 'B', 'C'])).toBe(0);
    expect(
      markAnswer(q(QuestionType.SINGLE, { optionIds: ['B'] }), ['B']),
    ).toBe(2);
  });

  it('marks true/false and numbers within the tolerance', () => {
    expect(
      markAnswer(q(QuestionType.TRUE_FALSE, { truth: false }), false),
    ).toBe(2);
    expect(markAnswer(q(QuestionType.TRUE_FALSE, { truth: false }), true)).toBe(
      0,
    );
    const num = q(QuestionType.NUMBER, { value: 0.75, tolerance: 0.01 });
    expect(markAnswer(num, 0.751)).toBe(2);
    expect(markAnswer(num, 0.8)).toBe(0);
    expect(markAnswer(num, 'abc' as never)).toBe(0);
  });

  it('matches short answers loosely, or leaves them to the teacher', () => {
    const auto = q(QuestionType.SHORT, { accepted: ['New Delhi', 'Delhi'] });
    expect(markAnswer(auto, '  new   delhi ')).toBe(2);
    expect(markAnswer(auto, 'Mumbai')).toBe(0);
    expect(
      markAnswer(q(QuestionType.SHORT, { accepted: [] }), 'anything'),
    ).toBeNull();
  });

  it('scores a blank answer 0, even one the teacher would mark', () => {
    expect(markAnswer(q(QuestionType.SHORT, {}), undefined)).toBe(0);
    expect(markAnswer(q(QuestionType.SINGLE, { optionIds: ['A'] }), '')).toBe(
      0,
    );
  });
});

describe('QuizService.importQuestions', () => {
  const service = new QuizService(
    ...(Array(9).fill(null) as ConstructorParameters<typeof QuizService>),
  );

  async function sheet(rows: (string | number)[][]) {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Questions');
    ws.addRow([
      'Type',
      'Question',
      'Option A',
      'Option B',
      'Option C',
      'Correct',
      'Marks',
    ]);
    rows.forEach((r) => ws.addRow(r));
    return Buffer.from(await wb.xlsx.writeBuffer());
  }

  it('reads every question type and reports bad rows', async () => {
    const { questions, errors } = await service.importQuestions(
      await sheet([
        ['single choice', '1/2 + 1/4?', '3/4', '2/6', '1/8', 'A', 1],
        ['multiple choice', 'Even numbers?', '2', '3', '4', 'A, C', 2],
        ['true/false', '0.5 = 1/2', '', '', '', 'TRUE', 1],
        ['number', '3 × 0.25', '', '', '', '0.75 ± 0.01', 1],
        [
          'short answer',
          'Capital of India',
          '',
          '',
          '',
          'New Delhi | Delhi',
          1,
        ],
        ['short answer', 'Explain fractions', '', '', '', '', 3],
        ['single choice', 'Broken', 'x', 'y', '', 'D', 1],
      ]),
    );
    expect(questions.map((x) => x.type)).toEqual([
      'single',
      'multiple',
      'true_false',
      'number',
      'short',
      'short',
    ]);
    expect(questions[1].answerKey.optionIds).toEqual(['A', 'C']);
    expect(questions[2].answerKey.truth).toBe(true);
    expect(questions[3].answerKey).toEqual({ value: 0.75, tolerance: 0.01 });
    expect(questions[4].answerKey.accepted).toEqual(['New Delhi', 'Delhi']);
    expect(questions[5].answerKey.accepted).toEqual([]);
    expect(questions[5].marks).toBe(3);
    expect(errors).toEqual([
      expect.objectContaining({ row: 8, code: 'INVALID_QUESTION' }),
    ]);
  });
});
