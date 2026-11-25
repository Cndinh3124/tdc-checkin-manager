import { MigrationInterface, QueryRunner } from "typeorm";

// Ho so hoat dong: ma + diem cap cho sinh vien (ma tham gia + diem tham gia, diem ho tro), Doan truong nhap tay. Viet tay.
export class ActivitySamPoints1794300000000 implements MigrationInterface {
    name = 'ActivitySamPoints1794300000000'

    public async up(q: QueryRunner): Promise<void> {
        await q.query("ALTER TABLE `activities` ADD `sam_attend_code` varchar(40) NULL, ADD `sam_attend_points` decimal(6,2) NULL, ADD `sam_support_points` decimal(6,2) NULL");
    }

    public async down(q: QueryRunner): Promise<void> {
        await q.query("ALTER TABLE `activities` DROP COLUMN `sam_support_points`, DROP COLUMN `sam_attend_points`, DROP COLUMN `sam_attend_code`");
    }
}
