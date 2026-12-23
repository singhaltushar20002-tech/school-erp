import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Learning, Phase A: study material teachers share with sections
 * (`study_materials`, RLS and app-role grants) and online homework
 * hand-in with teacher feedback (new `homework_submissions` columns).
 */
const ORG_EXPR = `NULLIF(current_setting('app.org_id', true), '')::uuid`;

const quoteIdent = (name: string) => `"${name.replace(/"/g, '""')}"`;

function appRole(): string | null {
  const name = process.env.DB_APP_USERNAME?.trim();
  return name ? quoteIdent(name) : null;
}

export class StudyMaterialsAndHandIn1792530000000 implements MigrationInterface {
  name = 'StudyMaterialsAndHandIn1792530000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "homework_submissions"
         ADD "source" character varying(16) NOT NULL DEFAULT 'teacher',
         ADD "file_ids" uuid array NOT NULL DEFAULT '{}',
         ADD "note" text,
         ADD "late" boolean NOT NULL DEFAULT false,
         ADD "feedback" text,
         ADD "grade" character varying(20),
         ADD "checked_by" uuid,
         ADD "checked_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `CREATE TABLE "study_materials" ("org_id" uuid NOT NULL, "id" uuid NOT NULL DEFAULT uuid_generate_v4(), "section_id" uuid NOT NULL, "class_subject_id" uuid NOT NULL, "kind" character varying(16) NOT NULL, "title" character varying(200) NOT NULL, "description" text, "file_ids" uuid array NOT NULL DEFAULT '{}', "created_by" uuid, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "pk_study_materials" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_study_materials_section" ON "study_materials" ("org_id", "section_id", "created_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_study_materials_org" ON "study_materials" ("org_id")`,
    );
    await queryRunner.query(
      `ALTER TABLE "study_materials" ADD CONSTRAINT "fk_study_materials_org" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "study_materials" ADD CONSTRAINT "fk_study_materials_section" FOREIGN KEY ("section_id") REFERENCES "sections"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "study_materials" ADD CONSTRAINT "fk_study_materials_class_subject" FOREIGN KEY ("class_subject_id") REFERENCES "class_subjects"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "study_materials" ENABLE ROW LEVEL SECURITY`,
    );
    await queryRunner.query(
      `CREATE POLICY org_isolation ON "study_materials" USING (org_id = ${ORG_EXPR}) WITH CHECK (org_id = ${ORG_EXPR})`,
    );
    const role = appRole();
    if (role) {
      await queryRunner.query(
        `GRANT SELECT, INSERT, UPDATE, DELETE ON "study_materials" TO ${role}`,
      );
    } else {
      console.warn(
        'StudyMaterials: DB_APP_USERNAME is not set, skipping grants.',
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "study_materials"`);
    await queryRunner.query(
      `ALTER TABLE "homework_submissions"
         DROP COLUMN "source", DROP COLUMN "file_ids", DROP COLUMN "note",
         DROP COLUMN "late", DROP COLUMN "feedback", DROP COLUMN "grade",
         DROP COLUMN "checked_by", DROP COLUMN "checked_at"`,
    );
  }
}
