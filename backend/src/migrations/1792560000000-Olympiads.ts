import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Learning, Phase D: olympiads (`olympiads`, `olympiad_registrations`),
 * with RLS and app-role grants.
 */
const ORG_EXPR = `NULLIF(current_setting('app.org_id', true), '')::uuid`;

const quoteIdent = (name: string) => `"${name.replace(/"/g, '""')}"`;

function appRole(): string | null {
  const name = process.env.DB_APP_USERNAME?.trim();
  return name ? quoteIdent(name) : null;
}

const TABLES = ['olympiads', 'olympiad_registrations'] as const;

export class Olympiads1792560000000 implements MigrationInterface {
  name = 'Olympiads1792560000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const q = (sql: string) => queryRunner.query(sql);
    await q(
      `CREATE TABLE "olympiads" ("org_id" uuid NOT NULL, "id" uuid NOT NULL DEFAULT uuid_generate_v4(), "title" character varying(200) NOT NULL, "organiser" character varying(200) NOT NULL, "subject" character varying(120) NOT NULL DEFAULT '', "description" text NOT NULL DEFAULT '', "website" character varying(500), "exam_date" date NOT NULL, "registration_deadline" date NOT NULL, "fee" bigint NOT NULL DEFAULT 0, "section_ids" uuid array NOT NULL DEFAULT '{}', "file_ids" uuid array NOT NULL DEFAULT '{}', "status" character varying(16) NOT NULL DEFAULT 'draft', "created_by" uuid, "published_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "pk_olympiads" PRIMARY KEY ("id"))`,
    );
    await q(
      `CREATE INDEX "idx_olympiads_status" ON "olympiads" ("org_id", "status")`,
    );
    await q(
      `CREATE TABLE "olympiad_registrations" ("org_id" uuid NOT NULL, "id" uuid NOT NULL DEFAULT uuid_generate_v4(), "olympiad_id" uuid NOT NULL, "student_id" uuid NOT NULL, "section_id" uuid NOT NULL, "status" character varying(16) NOT NULL, "invoice_id" uuid, "registered_by" uuid, "registered_at" TIMESTAMP WITH TIME ZONE NOT NULL, "withdrawn_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "pk_olympiad_registrations" PRIMARY KEY ("id"))`,
    );
    await q(
      `CREATE UNIQUE INDEX "uq_olympiad_registrations" ON "olympiad_registrations" ("org_id", "olympiad_id", "student_id")`,
    );
    await q(
      `CREATE INDEX "idx_olympiad_registrations_student" ON "olympiad_registrations" ("org_id", "student_id")`,
    );
    const fk = (
      table: string,
      col: string,
      ref: string,
      name: string,
      onDelete = 'CASCADE',
    ) =>
      q(
        `ALTER TABLE "${table}" ADD CONSTRAINT "${name}" FOREIGN KEY ("${col}") REFERENCES "${ref}"("id") ON DELETE ${onDelete} ON UPDATE NO ACTION`,
      );
    for (const t of TABLES) {
      await q(`CREATE INDEX "idx_${t}_org" ON "${t}" ("org_id")`);
      await fk(t, 'org_id', 'organizations', `fk_${t}_org`);
    }
    const r = 'olympiad_registrations';
    await fk(
      r,
      'olympiad_id',
      'olympiads',
      'fk_olympiad_registrations_olympiad',
    );
    await fk(r, 'student_id', 'students', 'fk_olympiad_registrations_student');
    await fk(
      r,
      'invoice_id',
      'invoices',
      'fk_olympiad_registrations_invoice',
      'SET NULL',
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
    if (!role) {
      console.warn('Olympiads: DB_APP_USERNAME is not set, skipping grants.');
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "olympiad_registrations"`);
    await queryRunner.query(`DROP TABLE "olympiads"`);
  }
}
