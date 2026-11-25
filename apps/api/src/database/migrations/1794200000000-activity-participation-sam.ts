import { MigrationInterface, QueryRunner } from "typeorm";

// Ho so hoat dong: hinh thuc tham gia chon nhieu (thay cho "mode" chon mot) + hai ma SAM do Doan truong nhap khi duyet.
// Viet tay. Cot "mode" giu lai (suy ra tu participation) de bao cao / lich cu van chay.
export class ActivityParticipationSam1794200000000 implements MigrationInterface {
    name = 'ActivityParticipationSam1794200000000'

    public async up(q: QueryRunner): Promise<void> {
        await q.query("ALTER TABLE `activities` ADD `participation` varchar(120) NOT NULL DEFAULT 'ONSITE_ATTEND', ADD `sam_activity_code` varchar(40) NULL, ADD `sam_support_code` varchar(40) NULL");
        // ho so cu: suy ra tu hinh thuc cu (khong co thong tin "co sinh vien ho tro" nen chi gan "co sinh vien tham gia")
        await q.query("UPDATE `activities` SET `participation` = CASE `mode` WHEN 'ONLINE' THEN 'ONLINE_ATTEND' WHEN 'HYBRID' THEN 'ONSITE_ATTEND,ONLINE_ATTEND' ELSE 'ONSITE_ATTEND' END");
    }

    public async down(q: QueryRunner): Promise<void> {
        await q.query("ALTER TABLE `activities` DROP COLUMN `sam_support_code`, DROP COLUMN `sam_activity_code`, DROP COLUMN `participation`");
    }
}
