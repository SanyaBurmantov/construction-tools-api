import { neverReached } from './outgoing.service';

describe('neverReached — повторять отложенное письмо или нет', () => {
  it('до сервера не дошли — повторяем', () => {
    expect(neverReached({ code: 'EDNS' })).toBe(true);
    expect(neverReached({ code: 'ETIMEDOUT', command: 'CONN' })).toBe(true);
    expect(neverReached({ code: 'ESOCKET', command: 'CONN' })).toBe(true);
  });

  it('обрыв на передаче, отказ и неверный пароль — нет', () => {
    expect(neverReached({ code: 'ETIMEDOUT', command: 'DATA' })).toBe(false);
    expect(neverReached({ code: 'EENVELOPE', command: 'RCPT TO' })).toBe(false);
    expect(neverReached({ code: 'EAUTH' })).toBe(false);
    expect(neverReached(new Error('?'))).toBe(false);
  });
});
