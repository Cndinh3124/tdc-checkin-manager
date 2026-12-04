import { MigrationInterface, QueryRunner } from "typeorm";

// 2FA (TOTP) cho tai khoan quan tri: secret ma hoa + thoi diem bat + buoc thoi gian da dung; bang ma khoi phuc. Viet tay.
export class TwoFactor1794700000000 implements MigrationInterface {
    name = 'TwoFactor1794700000000'

    public async up(q: QueryRunner): Promise<void> {
        await q.query('ALTER TABLE `admin_users` ADD COLUMN `totp_secret_enc` varchar(255) NULL, ADD COLUMN `totp_enabled_at` datetime NULL, ADD COLUMN `totp_last_step` int unsigned NULL');
        await q.query('CREATE TABLE `admin_recovery_codes` (`id` varchar(36) NOT NULL, `user_id` varchar(36) NOT NULL, `code_hash` char(64) NOT NULL, `used_at` datetime NULL, `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), INDEX `IDX_admin_recovery_codes_user` (`user_id`), UNIQUE INDEX `IDX_admin_recovery_codes_hash` (`code_hash`), PRIMARY KEY (`id`)) ENGINE=InnoDB');
        await q.query('ALTER TABLE `admin_recovery_codes` ADD CONSTRAINT `FK_admin_recovery_codes_user` FOREIGN KEY (`user_id`) REFERENCES `admin_users`(`id`) ON DELETE CASCADE ON UPDATE NO ACTION');
    }

    public async down(q: QueryRunner): Promise<void> {
        await q.query('ALTER TABLE `admin_recovery_codes` DROP FOREIGN KEY `FK_admin_recovery_codes_user`');
        await q.query('DROP TABLE `admin_recovery_codes`');
        await q.query('ALTER TABLE `admin_users` DROP COLUMN `totp_last_step`, DROP COLUMN `totp_enabled_at`, DROP COLUMN `totp_secret_enc`');
    }
}
