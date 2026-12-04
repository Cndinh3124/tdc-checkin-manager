import { MigrationInterface, QueryRunner } from "typeorm";

// Khieu nai: email lien he bat buoc o API cong khai. Cot cho phep NULL de giu khieu nai cu. Viet tay.
export class AppealContactEmail1794600000000 implements MigrationInterface {
    name = 'AppealContactEmail1794600000000'

    public async up(q: QueryRunner): Promise<void> {
        await q.query("ALTER TABLE `appeals` ADD `contact_email` varchar(120) NULL AFTER `faculty_unit_id`");
    }

    public async down(q: QueryRunner): Promise<void> {
        await q.query("ALTER TABLE `appeals` DROP COLUMN `contact_email`");
    }
}
