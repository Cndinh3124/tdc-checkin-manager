import { MigrationInterface, QueryRunner } from "typeorm";

// Du tru kinh phi nam hoc + de nghi chi (duyet, xuat Word) + chi ngoai ke hoach (tinh luc duyet). Viet tay.
// So tien la dong VND nguyen (bigint). Khong xoa cung: du tru bi huy bang voided_at, de nghi chi bang status CANCELLED.
export class AddBudget1794500000000 implements MigrationInterface {
    name = 'AddBudget1794500000000'

    public async up(q: QueryRunner): Promise<void> {
        const ts = "`created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)";
        await q.query(`CREATE TABLE \`budget_plans\` (\`id\` char(36) NOT NULL, \`academic_year_id\` char(36) NOT NULL, \`unit_id\` varchar(36) NOT NULL, \`content\` varchar(500) NOT NULL, \`amount\` bigint unsigned NOT NULL, \`voided_at\` datetime(3) NULL, \`void_reason\` varchar(500) NULL, \`created_by\` varchar(36) NULL, ${ts}, INDEX \`IDX_budget_plans_year_unit\` (\`academic_year_id\`, \`unit_id\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`);
        await q.query('ALTER TABLE `budget_plans` ADD CONSTRAINT `FK_budget_plans_year` FOREIGN KEY (`academic_year_id`) REFERENCES `academic_years`(`id`) ON DELETE RESTRICT');
        await q.query('ALTER TABLE `budget_plans` ADD CONSTRAINT `FK_budget_plans_unit` FOREIGN KEY (`unit_id`) REFERENCES `units`(`id`) ON DELETE RESTRICT');
        await q.query('ALTER TABLE `budget_plans` ADD CONSTRAINT `CHK_budget_plans_amount` CHECK (`amount` > 0)');

        await q.query(`CREATE TABLE \`expense_requests\` (\`id\` char(36) NOT NULL, \`no\` bigint unsigned NOT NULL AUTO_INCREMENT, \`academic_year_id\` char(36) NOT NULL, \`unit_id\` varchar(36) NOT NULL, \`plan_id\` char(36) NULL, \`content\` varchar(500) NOT NULL, \`amount\` bigint unsigned NOT NULL, \`requester_name\` varchar(150) NOT NULL, \`status\` varchar(12) NOT NULL DEFAULT 'PENDING', \`out_of_plan\` varchar(12) NULL, \`approved_by\` varchar(36) NULL, \`approved_at\` datetime(3) NULL, \`cancel_reason\` varchar(500) NULL, \`cancelled_at\` datetime(3) NULL, \`created_by\` varchar(36) NULL, ${ts}, UNIQUE INDEX \`UQ_expense_requests_no\` (\`no\`), INDEX \`IDX_expense_requests_year_unit\` (\`academic_year_id\`, \`unit_id\`, \`status\`), INDEX \`IDX_expense_requests_plan\` (\`plan_id\`, \`status\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`);
        await q.query('ALTER TABLE `expense_requests` ADD CONSTRAINT `FK_expense_requests_year` FOREIGN KEY (`academic_year_id`) REFERENCES `academic_years`(`id`) ON DELETE RESTRICT');
        await q.query('ALTER TABLE `expense_requests` ADD CONSTRAINT `FK_expense_requests_unit` FOREIGN KEY (`unit_id`) REFERENCES `units`(`id`) ON DELETE RESTRICT');
        await q.query('ALTER TABLE `expense_requests` ADD CONSTRAINT `FK_expense_requests_plan` FOREIGN KEY (`plan_id`) REFERENCES `budget_plans`(`id`) ON DELETE RESTRICT');
        await q.query('ALTER TABLE `expense_requests` ADD CONSTRAINT `CHK_expense_requests_amount` CHECK (`amount` > 0)');
        await q.query("ALTER TABLE `expense_requests` ADD CONSTRAINT `CHK_expense_requests_status` CHECK (`status` IN ('PENDING','APPROVED','CANCELLED'))");
        await q.query("ALTER TABLE `expense_requests` ADD CONSTRAINT `CHK_expense_requests_oop` CHECK (`out_of_plan` IS NULL OR `out_of_plan` IN ('NO_PLAN','OVER_AMOUNT'))");
    }

    public async down(q: QueryRunner): Promise<void> {
        await q.query('DROP TABLE `expense_requests`');
        await q.query('DROP TABLE `budget_plans`');
    }
}
