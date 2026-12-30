import * as cheerio from 'cheerio';
import type { MessageStructureObject } from 'imapflow';
import { escapeHtml } from '../notifications/mail.service';
import { mailLayout, type MailBrand } from '../notifications/mail-layout';

export type MailPart = {
  part: string;
  name: string;
  type: string;
  size: number;
  /** Content-ID без скобок: на него ссылаются картинки внутри письма. */
  cid: string | null;
};

export type MailParts = {
  html: string | null;
  text: string | null;
  attachments: MailPart[];
};

/** Что в письме показывать как текст, а что — вложением. */
export function mailParts(root: MessageStructureObject): MailParts {
  const found: MailParts = { html: null, text: null, attachments: [] };
  const visit = (node: MessageStructureObject) => {
    if (node.childNodes?.length && !node.type.startsWith('message/')) {
      node.childNodes.forEach(visit);
      return;
    }
    // У письма из одной части номера в структуре нет.
    const part = node.part || '1';
    const name =
      node.dispositionParameters?.filename || node.parameters?.name || '';
    const attached = node.disposition === 'attachment' || Boolean(name);
    if (!attached && node.type === 'text/html' && !found.html) {
      found.html = part;
    } else if (!attached && node.type === 'text/plain' && !found.text) {
      found.text = part;
    } else {
      found.attachments.push({
        part,
        name: name || defaultName(node.type),
        type: node.type,
        size: node.size ?? 0,
        cid: node.id?.replace(/^<|>$/g, '') || null,
      });
    }
  };
  visit(root);
  return found;
}

const defaultName = (type: string) =>
  type === 'message/rfc822' ? 'письмо.eml' : 'вложение';

/**
 * Чужая вёрстка для показа в админке. Главная защита — `sandbox` и CSP
 * фрейма (`components/admin/mail/messageView.vue`); здесь убирается то, что
 * может увести фрейм на другой адрес или подменить ссылки.
 */
export function cleanMailHtml(
  html: string,
  inlineImages: Map<string, string>,
): string {
  const $ = cheerio.load(html);
  $(
    'script, meta, base, link, iframe, frame, object, embed, form, input, button, svg',
  ).remove();
  $('*').each((_, element) => {
    if (!('attribs' in element)) return;
    for (const name of Object.keys(element.attribs))
      if (/^on/i.test(name) || name === 'srcdoc') $(element).removeAttr(name);
  });
  $('a, area').each((_, element) => {
    const href = ($(element).attr('href') ?? '').trim();
    if (!/^(?:https?:|mailto:|tel:)/i.test(href)) $(element).removeAttr('href');
    $(element).attr({ target: '_blank', rel: 'noopener noreferrer' });
  });
  $('img').each((_, element) => {
    const cid = /^cid:(.+)$/i.exec($(element).attr('src') ?? '')?.[1];
    if (!cid) return;
    const data = inlineImages.get(cid) ?? inlineImages.get(safeDecode(cid));
    if (data) $(element).attr('src', data);
  });
  const styles = $('style')
    .map((_, element) => $.html(element))
    .get()
    .join('');
  $('style').remove();
  return styles + ($('body').html() ?? '');
}

function safeDecode(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** Текст письма → HTML: переносы и ссылки, цитата серым. */
export function textToHtml(text: string): string {
  return text
    .split('\n')
    .map((line) => {
      const html = escapeHtml(line).replace(
        /https?:\/\/[^\s<]+[^\s<.,;:!?)]/g,
        (url) => `<a href="${url}" style="color:#1d4ed8">${url}</a>`,
      );
      return line.startsWith('>')
        ? `<span style="color:#667085">${html}</span>`
        : html;
    })
    .join('<br>\n');
}

export function buildMailHtml(
  mail: { subject: string; body: string; branded: boolean },
  brand: MailBrand,
): string {
  const body = textToHtml(mail.body);
  if (mail.branded)
    return mailLayout({
      brand,
      preheader: mail.body.replace(/\s+/g, ' ').slice(0, 120),
      title: mail.subject,
      body: `<div style="font-size:15px;line-height:1.6">${body}</div>`,
    });
  return `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5;color:#1d2939">${body}</div>`;
}
