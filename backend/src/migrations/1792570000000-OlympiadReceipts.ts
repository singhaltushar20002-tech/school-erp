import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Olympiad registrations record when their fee was paid and the receipt
 * that settled it (set in the payment's transaction). Backfills paid
 * registrations from their invoices' latest valid receipt.
 */
export class OlympiadReceipts1792570000000 implements MigrationInterface {
  name = 'OlympiadReceipts1792570000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "olympiad_registrations" ADD "paid_at" TIMESTAMP WITH TIME ZONE, ADD "receipt_id" uuid, ADD "receipt_number" character varying(64)`,
    );
    await queryRunner.query(`
      UPDATE "olympiad_registrations" r
      SET "paid_at" = x."issued_at", "receipt_id" = x."id", "receipt_number" = x."number"
      FROM (
        SELECT DISTINCT ON (l."invoice_id") l."invoice_id", rc."id", rc."number", rc."issued_at"
        FROM "invoice_lines" l
        JOIN "payment_allocations" a ON a."invoice_line_id" = l."id" AND a."reversed_at" IS NULL
        JOIN "receipts" rc ON rc."payment_id" = a."payment_id" AND rc."status" = 'valid'
        ORDER BY l."invoice_id", rc."issued_at" DESC
      ) x, "invoices" i
      WHERE r."invoice_id" = x."invoice_id" AND i."id" = r."invoice_id"
        AND r."status" = 'registered' AND i."status" = 'paid'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "olympiad_registrations" DROP COLUMN "receipt_number", DROP COLUMN "receipt_id", DROP COLUMN "paid_at"`,
    );
  }
}
