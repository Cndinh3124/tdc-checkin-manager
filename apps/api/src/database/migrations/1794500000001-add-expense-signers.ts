import { MigrationInterface, QueryRunner } from "typeorm";

// Nguoi ky tren phieu de nghi chi: danh muc (Doan truong them / sua / ngung dung) + ban chup nguoi ky luu theo tung phieu.
// Ban chup de phieu cu khong doi khi co nguoi nghi viec. Khong xoa cung: ngung dung bang active = 0. Viet tay.
export class AddExpenseSigners1794500000001 implements MigrationInterface {
    name = 'AddExpenseSigners1794500000001'

    public async up(q: QueryRunner): Promise<void> {
        const ts = "`created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)";
        await q.query(`CREATE TABLE \`expense_signers\` (\`id\` char(36) NOT NULL, \`title\` varchar(150) NOT NULL, \`name\` varchar(100) NOT NULL, \`sort_order\` int NOT NULL DEFAULT 0, \`active\` tinyint(1) NOT NULL DEFAULT 1, \`created_by\` varchar(36) NULL, ${ts}, INDEX \`IDX_expense_signers_active\` (\`active\`, \`sort_order\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`);
        await q.query('ALTER TABLE `expense_requests` ADD COLUMN `signers` json NULL');
        // hai nguoi ky co san theo mau phieu cua truong; Doan truong sua lai tren web khi can
        await q.query("INSERT INTO `expense_signers` (`id`, `title`, `name`, `sort_order`) VALUES (UUID(), 'TM. BTV ĐOÀN TRƯỜNG\nBÍ THƯ', 'Tô Thanh My', 1), (UUID(), 'Phụ trách tài chính', 'Lê Thị Kim Thanh', 2)");
    }

    public async down(q: QueryRunner): Promise<void> {
        await q.query('ALTER TABLE `expense_requests` DROP COLUMN `signers`');
        await q.query('DROP TABLE `expense_signers`');
    }
}
