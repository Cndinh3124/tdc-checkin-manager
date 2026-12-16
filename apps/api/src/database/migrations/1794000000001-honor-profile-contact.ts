import { MigrationInterface, QueryRunner } from 'typeorm';

// Ho so xet danh hieu (CN 1): them thong tin lien he tuy chon. Chi sua bang moi honor_profiles.
export class HonorProfileContact1794000000001 implements MigrationInterface {
  name = 'HonorProfileContact1794000000001';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(
      'ALTER TABLE `honor_profiles` ADD `phone` varchar(15) NULL AFTER `faculty_unit_id`, ADD `email` varchar(150) NULL AFTER `phone`',
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query('ALTER TABLE `honor_profiles` DROP COLUMN `email`, DROP COLUMN `phone`');
  }
}
