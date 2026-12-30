import { decryptPassword, encryptPassword } from './mailbox-crypto';

describe('пароль ящика', () => {
  const token = process.env.ADMIN_TOKEN;
  beforeEach(() => (process.env.ADMIN_TOKEN = 'one'));
  afterAll(() => {
    if (token === undefined) delete process.env.ADMIN_TOKEN;
    else process.env.ADMIN_TOKEN = token;
  });

  it('читается обратно и каждый раз зашифрован по-новому', () => {
    const value = encryptPassword('пароль');
    expect(value).not.toBe(encryptPassword('пароль'));
    expect(decryptPassword(value)).toBe('пароль');
  });

  it('с другим токеном и из порченой строки не читается', () => {
    const value = encryptPassword('пароль');
    process.env.ADMIN_TOKEN = 'two';
    expect(decryptPassword(value)).toBeNull();
    expect(decryptPassword('AAAA')).toBeNull();
  });
});
