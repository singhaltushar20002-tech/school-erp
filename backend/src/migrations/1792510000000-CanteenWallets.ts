import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Canteen wallets, Phase 3 of doc/online-payments.md: `wallets`,
 * `wallet_transactions`, `canteen_items` (RLS and app-role grants), the
 * `payment_orders.student_id` column for online top-ups, and the
 * `canteen:sell` / `canteen:manage` keys on the accountant system role
 * (admins hold every staff key already).
 */
const ORG_EXPR = `NULLIF(current_setting('app.org_id', true), '')::uuid`;

const quoteIdent = (name: string) => `"${name.replace(/"/g, '""')}"`;

function appRole(): string | null {
  const name = process.env.DB_APP_USERNAME?.trim();
  return name ? quoteIdent(name) : null;
}

const TABLES = ['wallets', 'wallet_transactions', 'canteen_items'];
const NEW_KEYS = ['canteen:sell', 'canteen:manage'];
const ROLE_KEYS: Record<string, string[]> = {
  admin: NEW_KEYS,
  accountant: NEW_KEYS,
};

const TS = `"created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()`;

const CREATE = [
  `CREATE TABLE "wallets" ("org_id" uuid NOT NULL, "id" uuid NOT NULL DEFAULT uuid_generate_v4(), "student_id" uuid NOT NULL, "balance" bigint NOT NULL DEFAULT '0', "daily_limit" bigint, "status" character varying(16) NOT NULL DEFAULT 'active', "low_alert_at" TIMESTAMP WITH TIME ZONE, ${TS}, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "pk_wallets" PRIMARY KEY ("id"), CONSTRAINT "chk_wallets_balance" CHECK ("balance" >= 0))`,
  `CREATE UNIQUE INDEX "uq_wallets_student" ON "wallets" ("org_id", "student_id")`,
  `ALTER TABLE "wallets" ADD CONSTRAINT "fk_wallets_student" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  `CREATE TABLE "wallet_transactions" ("org_id" uuid NOT NULL, "id" uuid NOT NULL DEFAULT uuid_generate_v4(), "wallet_id" uuid NOT NULL, "student_id" uuid NOT NULL, "kind" character varying(16) NOT NULL, "amount" bigint NOT NULL, "balance_after" bigint NOT NULL, "description" character varying(300) NOT NULL, "channel" character varying(16), "reference" character varying(100), "reverses_id" uuid, "business_date" date NOT NULL, "created_by" uuid, ${TS}, CONSTRAINT "pk_wallet_transactions" PRIMARY KEY ("id"))`,
  `CREATE INDEX "idx_wallet_transactions_wallet" ON "wallet_transactions" ("org_id", "wallet_id", "created_at")`,
  `CREATE INDEX "idx_wallet_transactions_day" ON "wallet_transactions" ("org_id", "kind", "business_date")`,
  `CREATE UNIQUE INDEX "uq_wallet_transactions_reverses" ON "wallet_transactions" ("reverses_id") WHERE "reverses_id" IS NOT NULL`,
  `ALTER TABLE "wallet_transactions" ADD CONSTRAINT "fk_wallet_transactions_wallet" FOREIGN KEY ("wallet_id") REFERENCES "wallets"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  `CREATE TABLE "canteen_items" ("org_id" uuid NOT NULL, "id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying(80) NOT NULL, "price" bigint NOT NULL, "is_active" boolean NOT NULL DEFAULT true, "sort_order" integer NOT NULL DEFAULT 0, ${TS}, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "pk_canteen_items" PRIMARY KEY ("id"))`,
  `CREATE UNIQUE INDEX "uq_canteen_items_name" ON "canteen_items" ("org_id", "name")`,
  `ALTER TABLE "payment_orders" ADD "student_id" uuid`,
];

export class CanteenWallets1792510000000 implements MigrationInterface {
  name = 'CanteenWallets1792510000000';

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
      console.warn('Canteen: DB_APP_USERNAME is not set, skipping grants.');
    }
    for (const [name, keys] of Object.entries(ROLE_KEYS)) {
      await queryRunner.query(
        `UPDATE "roles"
         SET "permissions" = "permissions" || ARRAY(
               SELECT k FROM unnest($2::text[]) AS k
               WHERE NOT (k = ANY("permissions"))
             ),
             "updated_at" = now()
         WHERE "is_system" AND "name" = $1`,
        [name, keys],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "roles" SET "permissions" = ARRAY(
         SELECT k FROM unnest("permissions") AS k WHERE NOT (k = ANY($1::text[]))
       )`,
      [NEW_KEYS],
    );
    await queryRunner.query(
      `ALTER TABLE "payment_orders" DROP COLUMN "student_id"`,
    );
    for (const table of [...TABLES].reverse()) {
      await queryRunner.query(`DROP TABLE "${table}"`);
    }
  }
}
