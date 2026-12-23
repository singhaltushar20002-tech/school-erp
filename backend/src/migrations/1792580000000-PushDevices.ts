import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Mobile app push: the phones signed in to a school (`push_devices`), with
 * RLS and app-role grants.
 */
const ORG_EXPR = `NULLIF(current_setting('app.org_id', true), '')::uuid`;

const quoteIdent = (name: string) => `"${name.replace(/"/g, '""')}"`;

function appRole(): string | null {
  const name = process.env.DB_APP_USERNAME?.trim();
  return name ? quoteIdent(name) : null;
}

export class PushDevices1792580000000 implements MigrationInterface {
  name = 'PushDevices1792580000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const q = (sql: string) => queryRunner.query(sql);
    await q(
      `CREATE TABLE "push_devices" ("org_id" uuid NOT NULL, "id" uuid NOT NULL DEFAULT uuid_generate_v4(), "user_id" uuid NOT NULL, "token" character varying(200) NOT NULL, "platform" character varying(10) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "last_seen_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "pk_push_devices" PRIMARY KEY ("id"))`,
    );
    await q(
      `CREATE UNIQUE INDEX "uq_push_devices_token" ON "push_devices" ("org_id", "token")`,
    );
    await q(
      `CREATE INDEX "idx_push_devices_user" ON "push_devices" ("org_id", "user_id")`,
    );
    await q(`CREATE INDEX "idx_push_devices_org" ON "push_devices" ("org_id")`);
    await q(
      `ALTER TABLE "push_devices" ADD CONSTRAINT "fk_push_devices_org" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await q(
      `ALTER TABLE "push_devices" ADD CONSTRAINT "fk_push_devices_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await q(`ALTER TABLE "push_devices" ENABLE ROW LEVEL SECURITY`);
    await q(
      `CREATE POLICY org_isolation ON "push_devices" USING (org_id = ${ORG_EXPR}) WITH CHECK (org_id = ${ORG_EXPR})`,
    );
    const role = appRole();
    if (role) {
      await q(
        `GRANT SELECT, INSERT, UPDATE, DELETE ON "push_devices" TO ${role}`,
      );
    } else {
      console.warn('PushDevices: DB_APP_USERNAME is not set, skipping grants.');
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "push_devices"`);
  }
}
