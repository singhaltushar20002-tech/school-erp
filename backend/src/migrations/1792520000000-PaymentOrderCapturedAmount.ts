import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * What Razorpay actually captured, when it does not match the order.
 * Those orders stay `needs_review` until the school refunds them.
 */
export class PaymentOrderCapturedAmount1792520000000 implements MigrationInterface {
  name = 'PaymentOrderCapturedAmount1792520000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "payment_orders" ADD "captured_amount" bigint`,
    );
    await queryRunner.query(
      `ALTER TABLE "payment_orders" ADD "captured_currency" character varying(3)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "payment_orders" DROP COLUMN "captured_currency"`,
    );
    await queryRunner.query(
      `ALTER TABLE "payment_orders" DROP COLUMN "captured_amount"`,
    );
  }
}
