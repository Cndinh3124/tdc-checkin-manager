import { MigrationInterface, QueryRunner } from "typeorm";

// Su kien: ma SAM + ten danh muc (nhan de biet su kien thuoc ID nao trong phan mem diem ren luyen). Viet tay.
export class EventSam1794400000000 implements MigrationInterface {
    name = 'EventSam1794400000000'

    public async up(q: QueryRunner): Promise<void> {
        await q.query("ALTER TABLE `events` ADD `sam_code` varchar(40) NULL, ADD `sam_name` varchar(300) NULL");
    }

    public async down(q: QueryRunner): Promise<void> {
        await q.query("ALTER TABLE `events` DROP COLUMN `sam_name`, DROP COLUMN `sam_code`");
    }
}
