// Dat lai 2FA cho mot tai khoan bang CLI - dung khi mat dien thoai va khong con QTV Doan truong nao khac de reset tren web.
// Dung: npm run reset-2fa -- --email a@tdc.edu.vn
// [BM] chay tren may chu (can .env); xoa secret + ma khoi phuc, thu hoi moi phien, ghi nhat ky CLI_TWO_FACTOR_RESET.
import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { loadEnv } from '../config/env';
import { buildDbOptions } from '../database/data-source';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const email = (arg('email') || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Thieu hoac sai --email');
  const ds = new DataSource(buildDbOptions(loadEnv()));
  await ds.initialize();
  try {
    const [u] = await ds.query('SELECT id FROM admin_users WHERE email = ?', [email]);
    if (!u) throw new Error('Khong co tai khoan nay.');
    await ds.transaction(async (m) => {
      await m.query('UPDATE admin_users SET totp_secret_enc = NULL, totp_enabled_at = NULL, totp_last_step = NULL WHERE id = ?', [u.id]);
      await m.query('DELETE FROM admin_recovery_codes WHERE user_id = ?', [u.id]);
      await m.query('UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL', [new Date(), u.id]);
      await m.query("INSERT INTO audit_logs (actor_id, action, entity, entity_id) VALUES (NULL, 'CLI_TWO_FACTOR_RESET', 'user', ?)", [u.id]);
    });
    console.log(`Da dat lai 2FA cho ${email}. Tai khoan phai dang nhap va thiet lap lai.`);
  } finally {
    await ds.destroy();
  }
}

main().catch((e) => {
  console.error('Loi:', e.message);
  process.exit(1);
});
