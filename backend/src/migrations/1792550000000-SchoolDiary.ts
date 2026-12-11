import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Learning, Phase C: the school diary (`diary_entries`, `diary_acks`),
 * with RLS and app-role grants.
 */
const ORG_EXPR = `NULLIF(current_setting('app.org_id', true), '')::uuid`;

const quoteIdent = (name: string) => `"${name.replace(/"/g, '""')}"`;

function appRole(): string | null {
  const name = process.env.DB_APP_USERNAME?.trim();
  return name ? quoteIdent(name) : null;
}

const TABLES = ['diary_entries', 'diary_acks'] as const;

export class SchoolDiary1792550000000 implements MigrationInterface {
  name = 'SchoolDiary1792550000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const q = (sql: string) => queryRunner.query(sql);
    await q(
      `CREATE TABLE "diary_entries" ("org_id" uuid NOT NULL, "id" uuid NOT NULL DEFAULT uuid_generate_v4(), "section_id" uuid NOT NULL, "student_ids" uuid array NOT NULL DEFAULT '{}', "category" character varying(16) NOT NULL DEFAULT 'note', "title" character varying(200) NOT NULL, "body" text NOT NULL, "entry_date" date NOT NULL, "file_ids" uuid array NOT NULL DEFAULT '{}', "needs_signature" boolean NOT NULL DEFAULT true, "allow_reply" boolean NOT NULL DEFAULT false, "created_by" uuid, "author_name" character varying(200) NOT NULL DEFAULT '', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "pk_diary_entries" PRIMARY KEY ("id"))`,
    );
    await q(
      `CREATE INDEX "idx_diary_entries_section" ON "diary_entries" ("org_id", "section_id", "entry_date")`,
    );
    await q(
      `CREATE TABLE "diary_acks" ("org_id" uuid NOT NULL, "id" uuid NOT NULL DEFAULT uuid_generate_v4(), "entry_id" uuid NOT NULL, "student_id" uuid NOT NULL, "user_id" uuid NOT NULL, "signer_name" character varying(200) NOT NULL DEFAULT '', "seen_at" TIMESTAMP WITH TIME ZONE NOT NULL, "reply" text, "replied_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "pk_diary_acks" PRIMARY KEY ("id"))`,
    );
    await q(
      `CREATE UNIQUE INDEX "uq_diary_acks" ON "diary_acks" ("org_id", "entry_id", "student_id")`,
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
      'diary_entries',
      'section_id',
      'sections',
      'fk_diary_entries_section',
    );
    await fk('diary_acks', 'entry_id', 'diary_entries', 'fk_diary_acks_entry');
    await fk('diary_acks', 'student_id', 'students', 'fk_diary_acks_student');
    await fk('diary_acks', 'user_id', 'users', 'fk_diary_acks_user');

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
    if (!role) {
      console.warn('SchoolDiary: DB_APP_USERNAME is not set, skipping grants.');
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "diary_acks"`);
    await queryRunner.query(`DROP TABLE "diary_entries"`);
  }
}
