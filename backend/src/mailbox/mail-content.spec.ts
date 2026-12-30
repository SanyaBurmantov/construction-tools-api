import type { MessageStructureObject } from 'imapflow';
import {
  buildMailHtml,
  cleanMailHtml,
  mailParts,
  textToHtml,
} from './mail-content';

const node = (
  part: string,
  type: string,
  rest: Partial<MessageStructureObject> = {},
): MessageStructureObject => ({ part, type, ...rest });

describe('mailParts', () => {
  it('письмо из одной части', () => {
    expect(mailParts({ type: 'text/plain' })).toEqual({
      html: null,
      text: '1',
      attachments: [],
    });
  });

  it('текст, вёрстка, картинка внутри и вложение', () => {
    const parts = mailParts({
      type: 'multipart/mixed',
      childNodes: [
        node('1', 'multipart/alternative', {
          childNodes: [node('1.1', 'text/plain'), node('1.2', 'text/html')],
        }),
        node('2', 'image/png', { id: '<logo>', size: 10 }),
        node('3', 'application/pdf', {
          disposition: 'attachment',
          dispositionParameters: { filename: 'счёт.pdf' },
          size: 20,
        }),
      ],
    });
    expect(parts.text).toBe('1.1');
    expect(parts.html).toBe('1.2');
    expect(parts.attachments).toEqual([
      { part: '2', name: 'вложение', type: 'image/png', size: 10, cid: 'logo' },
      {
        part: '3',
        name: 'счёт.pdf',
        type: 'application/pdf',
        size: 20,
        cid: null,
      },
    ]);
  });

  it('приложенный .txt и вложенное письмо — вложения, а не текст', () => {
    const parts = mailParts({
      type: 'multipart/mixed',
      childNodes: [
        node('1', 'text/plain', { disposition: 'attachment' }),
        node('2', 'message/rfc822', { childNodes: [node('2.1', 'text/html')] }),
      ],
    });
    expect(parts.text).toBeNull();
    expect(parts.html).toBeNull();
    expect(parts.attachments.map((item) => item.name)).toEqual([
      'вложение',
      'письмо.eml',
    ]);
  });
});

describe('cleanMailHtml', () => {
  const clean = (html: string, images = new Map<string, string>()) =>
    cleanMailHtml(html, images);

  it('убирает скрипты, формы, переадресацию и обработчики', () => {
    const html = clean(
      '<meta http-equiv="refresh" content="0;url=https://x.by"><base href="https://x.by"><script>1</script><form action="/x"><p onclick="x()">Текст</p></form><p ONMOUSEOVER="x()">Ещё</p><iframe src="//x"></iframe>',
    );
    expect(html).not.toMatch(/meta|base|script|form|iframe|onclick|mouseover/i);
    expect(html).toContain('Ещё');
  });

  it('ссылки — только обычные и в новой вкладке', () => {
    expect(clean('<a href=" JavaScript:alert(1)">x</a>')).not.toMatch(/href/);
    expect(clean('<a href="https://zavod.by">x</a>')).toContain(
      'target="_blank" rel="noopener noreferrer"',
    );
  });

  it('картинки письма встают на место cid', () => {
    const images = new Map([['logo@x', 'data:image/png;base64,AA']]);
    expect(clean('<img src="cid:logo%40x">', images)).toContain(
      'data:image/png;base64,AA',
    );
  });
});

describe('письмо из админки', () => {
  it('текст экранируется, ссылка кликается, точка в неё не входит', () => {
    expect(textToHtml('<b> https://gost.by/a.\nда')).toBe(
      '&lt;b&gt; <a href="https://gost.by/a" style="color:#1d4ed8">https://gost.by/a</a>.<br>\nда',
    );
  });

  it('оформление сайта — по галочке', () => {
    const mail = { subject: 'Счёт', body: 'Текст', branded: false };
    expect(buildMailHtml(mail, {})).not.toContain('<html');
    expect(buildMailHtml({ ...mail, branded: true }, {})).toContain('<html');
  });
});
