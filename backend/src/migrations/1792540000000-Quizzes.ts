import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Learning, Phase B: online quizzes and tests (`quizzes`,
 * `quiz_questions`, `quiz_attempts`), with RLS and app-role grants.
 */
const ORG_EXPR = `NULLIF(current_setting('app.org_id', true), '')::uuid`;

const quoteIdent = (name: string) => `"${name.replace(/"/g, '""')}"`;

function appRole(): string | null {
  const name = process.env.DB_APP_USERNAME?.trim();
  return name ? quoteIdent(name) : null;
}

const TABLES = ['quizzes', 'quiz_questions', 'quiz_attempts'] as const;

export class Quizzes1792540000000 implements MigrationInterface {
  name = 'Quizzes1792540000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const q = (sql: string) => queryRunner.query(sql);
    await q(
      `CREATE TABLE "quizzes" ("org_id" uuid NOT NULL, "id" uuid NOT NULL DEFAULT uuid_generate_v4(), "class_subject_id" uuid NOT NULL, "section_ids" uuid array NOT NULL, "kind" character varying(8) NOT NULL DEFAULT 'quiz', "title" character varying(200) NOT NULL, "instructions" text, "opens_at" TIMESTAMP WITH TIME ZONE NOT NULL, "closes_at" TIMESTAMP WITH TIME ZONE NOT NULL, "time_limit_minutes" integer, "shuffle_questions" boolean NOT NULL DEFAULT false, "show_answers" character varying(16) NOT NULL DEFAULT 'after_close', "status" character varying(16) NOT NULL DEFAULT 'draft', "total_marks" integer NOT NULL DEFAULT 0, "published_at" TIMESTAMP WITH TIME ZONE, "created_by" uuid, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "pk_quizzes" PRIMARY KEY ("id"))`,
    );
    await q(
      `CREATE INDEX "idx_quizzes_subject" ON "quizzes" ("org_id", "class_subject_id", "created_at")`,
    );
    await q(
      `CREATE INDEX "idx_quizzes_sections" ON "quizzes" USING GIN ("section_ids")`,
    );
    await q(
      `CREATE TABLE "quiz_questions" ("org_id" uuid NOT NULL, "id" uuid NOT NULL DEFAULT uuid_generate_v4(), "quiz_id" uuid NOT NULL, "position" integer NOT NULL, "type" character varying(16) NOT NULL, "text" text NOT NULL, "options" jsonb NOT NULL DEFAULT '[]', "answer_key" jsonb NOT NULL, "marks" integer NOT NULL DEFAULT 1, "explanation" text, CONSTRAINT "pk_quiz_questions" PRIMARY KEY ("id"))`,
    );
    await q(
      `CREATE INDEX "idx_quiz_questions_quiz" ON "quiz_questions" ("org_id", "quiz_id", "position")`,
    );
    await q(
      `CREATE TABLE "quiz_attempts" ("org_id" uuid NOT NULL, "id" uuid NOT NULL DEFAULT uuid_generate_v4(), "quiz_id" uuid NOT NULL, "enrollment_id" uuid NOT NULL, "student_id" uuid NOT NULL, "started_by" uuid, "started_at" TIMESTAMP WITH TIME ZONE NOT NULL, "deadline_at" TIMESTAMP WITH TIME ZONE NOT NULL, "submitted_at" TIMESTAMP WITH TIME ZONE, "question_order" uuid array NOT NULL, "answers" jsonb NOT NULL DEFAULT '{}', "marks" jsonb NOT NULL DEFAULT '{}', "score" integer NOT NULL DEFAULT 0, "status" character varying(16) NOT NULL DEFAULT 'in_progress', "graded_by" uuid, "graded_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "pk_quiz_attempts" PRIMARY KEY ("id"))`,
    );
    await q(
      `CREATE UNIQUE INDEX "uq_quiz_attempts" ON "quiz_attempts" ("org_id", "quiz_id", "enrollment_id")`,
    );
    const fk = (table: string, col: string, ref: string, name: string) =>
      q(
        `ALTER TABLE "${table}" ADD CONSTRAINT "${name}" FOREIGN KEY ("${col}") REFERENCES "${ref}"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
      );
    for (const t of TABLES) {
      await q(`CREATE INDEX "idx_${t}_org" ON "${t}" ("org_id")`);
      await fk(t, 'org_id', 'organizations', `fk_${t}_org`);
    }
    await fk(
      'quizzes',
      'class_subject_id',
      'class_subjects',
      'fk_quizzes_class_subject',
    );
    await fk('quiz_questions', 'quiz_id', 'quizzes', 'fk_quiz_questions_quiz');
    await fk('quiz_attempts', 'quiz_id', 'quizzes', 'fk_quiz_attempts_quiz');
    await fk(
      'quiz_attempts',
      'enrollment_id',
      'student_enrollments',
      'fk_quiz_attempts_enrollment',
    );
    await fk(
      'quiz_attempts',
      'student_id',
      'students',
      'fk_quiz_attempts_student',
    );

    const role = appRole();
    for (const t of TABLES) {
      await q(`ALTER TABLE "${t}" ENABLE ROW LEVEL SECURITY`);
      await q(
        `CREATE POLICY org_isolation ON "${t}" USING (org_id = ${ORG_EXPR}) WITH CHECK (org_id = ${ORG_EXPR})`,
      );
      if (role) {
        await q(`GRANT SELECT, INSERT, UPDATE, DELETE ON "${t}" TO ${role}`);
      }
    }
    if (!role)
      console.warn('Quizzes: DB_APP_USERNAME is not set, skipping grants.');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "quiz_attempts"`);
    await queryRunner.query(`DROP TABLE "quiz_questions"`);
    await queryRunner.query(`DROP TABLE "quizzes"`);
  }
}
