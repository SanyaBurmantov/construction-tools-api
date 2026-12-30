import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto';

/**
 * Пароли ящиков лежат в базе, а база уезжает в бэкапы: в них пароль не должен
 * читаться. Ключ — из ADMIN_TOKEN: на проде он обязателен. Сменили токен —
 * пароли ящиков вводятся заново.
 */
const key = () =>
  createHash('sha256')
    .update(`mailbox:${process.env.ADMIN_TOKEN ?? ''}`)
    .digest();

export function encryptPassword(password: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([cipher.update(password, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
}

/** null — ключ сменился или строка испорчена. */
export function decryptPassword(value: string): string | null {
  try {
    const raw = Buffer.from(value, 'base64');
    const decipher = createDecipheriv(
      'aes-256-gcm',
      key(),
      raw.subarray(0, 12),
    );
    decipher.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([
      decipher.update(raw.subarray(28)),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    return null;
  }
}
