import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Online payments, Phase 1 (doc/online-payments.md): `payment_orders`, one
 * row per attempt to pay through the gateway, with RLS and app-role
 * grants like every tenanted table.
 */
const ORG_EXPR = `NULLIF(current_setting('app.org_id', true), '')::uuid`;

const quoteIdent = (name: string) => `"${name.replace(/"/g, '""')}"`;

function appRole(): string | null {
  const name = process.env.DB_APP_USERNAME?.trim();
  return name ? quoteIdent(name) : null;
}

export class OnlinePayments1792490000000 implements MigrationInterface {
  name = 'OnlinePayments1792490000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "payment_orders" ("org_id" uuid NOT NULL, "id" uuid NOT NULL DEFAULT uuid_generate_v4(), "purpose" character varying(24) NOT NULL DEFAULT 'fees', "status" character varying(16) NOT NULL DEFAULT 'created', "amount" bigint NOT NULL, "currency" character varying(3) NOT NULL, "gateway" character varying(24) NOT NULL, "gateway_order_id" character varying(100), "gateway_payment_id" character varying(100), "payer_user_id" uuid NOT NULL, "lines" jsonb NOT NULL, "payment_ids" uuid array NOT NULL DEFAULT '{}', "excess" bigint NOT NULL DEFAULT '0', "failure_reason" character varying(300), "paid_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "pk_payment_orders" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_payment_orders_status" ON "payment_orders" ("org_id", "status", "created_at")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_payment_orders_gateway_order" ON "payment_orders" ("gateway", "gateway_order_id") WHERE "gateway_order_id" IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_payment_orders_org" ON "payment_orders" ("org_id")`,
    );
    await queryRunner.query(
      `ALTER TABLE "payment_orders" ADD CONSTRAINT "fk_payment_orders_org" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "payment_orders" ENABLE ROW LEVEL SECURITY`,
    );
    await queryRunner.query(
      `CREATE POLICY org_isolation ON "payment_orders" USING (org_id = ${ORG_EXPR}) WITH CHECK (org_id = ${ORG_EXPR})`,
    );
    const role = appRole();
    if (role) {
      await queryRunner.query(
        `GRANT SELECT, INSERT, UPDATE, DELETE ON "payment_orders" TO ${role}`,
      );
    } else {
      console.warn(
        'OnlinePayments: DB_APP_USERNAME is not set, skipping grants.',
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "payment_orders"`);
  }
}
