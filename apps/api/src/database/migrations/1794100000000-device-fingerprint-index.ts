import { MigrationInterface, QueryRunner } from "typeorm";

// Chan diem danh ho: moi luot diem danh vao tra cuu "cung fingerprint trong su kien" nen can index.
// Viet tay.
export class DeviceFingerprintIndex1794100000000 implements MigrationInterface {
    name = 'DeviceFingerprintIndex1794100000000'

    public async up(q: QueryRunner): Promise<void> {
        await q.query("CREATE INDEX `IDX_devices_fingerprint` ON `devices` (`fingerprint_hash`)");
    }

    public async down(q: QueryRunner): Promise<void> {
        await q.query("DROP INDEX `IDX_devices_fingerprint` ON `devices`");
    }
}
