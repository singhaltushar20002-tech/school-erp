import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Collections, Phase 2 of doc/online-payments.md: money for trips, events
 * and activities (`collections`) and who is part of each
 * (`collection_members`). RLS and app-role grants like every tenanted
 * table.
 */
const ORG_EXPR = `NULLIF(current_setting('app.org_id', true), '')::uuid`;

const quoteIdent = (name: string) => `"${name.replace(/"/g, '""')}"`;

function appRole(): string | null {
  const name = process.env.DB_APP_USERNAME?.trim();
  return name ? quoteIdent(name) : null;
}

const TABLES = ['collections', 'collection_members'];

const TS = `"created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()`;

const CREATE = [
  `CREATE TABLE "collections" ("org_id" uuid NOT NULL, "id" uuid NOT NULL DEFAULT uuid_generate_v4(), "title" character varying(120) NOT NULL, "description" text, "amount" bigint NOT NULL, "due_date" date NOT NULL, "mode" character varying(16) NOT NULL, "status" character varying(16) NOT NULL DEFAULT 'draft', "section_ids" uuid array NOT NULL DEFAULT '{}', "created_by" uuid, "opened_at" TIMESTAMP WITH TIME ZONE, "closed_at" TIMESTAMP WITH TIME ZONE, "cancelled_at" TIMESTAMP WITH TIME ZONE, ${TS}, CONSTRAINT "pk_collections" PRIMARY KEY ("id"))`,
  `CREATE INDEX "idx_collections_status" ON "collections" ("org_id", "status")`,
  `CREATE TABLE "collection_members" ("org_id" uuid NOT NULL, "id" uuid NOT NULL DEFAULT uuid_generate_v4(), "collection_id" uuid NOT NULL, "student_id" uuid NOT NULL, "enrollment_id" uuid, "status" character varying(16) NOT NULL, "invoice_id" uuid, "responded_by" uuid, "responded_at" TIMESTAMP WITH TIME ZONE, ${TS}, CONSTRAINT "pk_collection_members" PRIMARY KEY ("id"))`,
  `CREATE UNIQUE INDEX "uq_collection_members" ON "collection_members" ("org_id", "collection_id", "student_id")`,
  `CREATE INDEX "idx_collection_members_student" ON "collection_members" ("org_id", "student_id")`,
  `ALTER TABLE "collection_members" ADD CONSTRAINT "fk_collection_members_collection" FOREIGN KEY ("collection_id") REFERENCES "collections"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  `ALTER TABLE "collection_members" ADD CONSTRAINT "fk_collection_members_student" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  `ALTER TABLE "collection_members" ADD CONSTRAINT "fk_collection_members_invoice" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
];

export class Collections1792500000000 implements MigrationInterface {
  name = 'Collections1792500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const sql of CREATE) await queryRunner.query(sql);
    const role = appRole();
    for (const table of TABLES) {
      const t = `public.${quoteIdent(table)}`;
      await queryRunner.query(
        `CREATE INDEX "idx_${table}_org" ON ${t} ("org_id")`,
      );
      await queryRunner.query(
        `ALTER TABLE ${t} ADD CONSTRAINT "fk_${table}_org" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
      );
      await queryRunner.query(`ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY`);
      await queryRunner.query(
        `CREATE POLICY org_isolation ON ${t} USING (org_id = ${ORG_EXPR}) WITH CHECK (org_id = ${ORG_EXPR})`,
      );
      if (role) {
        await queryRunner.query(
          `GRANT SELECT, INSERT, UPDATE, DELETE ON ${t} TO ${role}`,
        );
      }
    }
    if (!role) {
      console.warn('Collections: DB_APP_USERNAME is not set, skipping grants.');
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "collection_members"`);
    await queryRunner.query(`DROP TABLE "collections"`);
  }
}
