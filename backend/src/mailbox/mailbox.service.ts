import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import type { Mailbox } from '@prisma/client';
import type {
  FetchMessageObject,
  ImapFlow,
  MessageAddressObject,
  SearchObject,
} from 'imapflow';
import { buffer } from 'node:stream/consumers';
import { escapeHtml } from '../notifications/mail.service';
import { TelegramService } from '../notifications/telegram.service';
import { PrismaService } from '../prisma/prisma.service';
import type {
  CreateMailboxDto,
  MessageActionDto,
  MessagesQueryDto,
  UpdateMailboxDto,
} from './dto/mailbox.dto';
import { ImapService, mailErrorText } from './imap.service';
import { cleanMailHtml, mailParts } from './mail-content';
import { encryptPassword } from './mailbox-crypto';

const MAX_TEXT_BYTES = 2 * 1024 * 1024;
const MAX_INLINE_IMAGES_BYTES = 5 * 1024 * 1024;
/** Писем подряд в Telegram; остальные — одной строкой. */
const NOTIFY_LETTERS = 5;

const person = (list: MessageAddressObject[] | undefined) =>
  (list ?? []).map(({ name, address }) => ({
    name: name ?? '',
    address: address ?? '',
  }));

function summary(message: FetchMessageObject) {
  const { envelope, flags } = message;
  return {
    uid: message.uid,
    subject: envelope?.subject ?? '',
    from: person(envelope?.from),
    to: person(envelope?.to),
    date: envelope?.date ?? message.internalDate ?? null,
    seen: Boolean(flags?.has('\\Seen')),
    flagged: Boolean(flags?.has('\\Flagged')),
    answered: Boolean(flags?.has('\\Answered')),
    attachments: message.bodyStructure
      ? mailParts(message.bodyStructure).attachments.length
      : 0,
  };
}

/** Что искать: слова — по всему письму, адрес ещё и в «От» и «Кому». */
export function searchQuery(query: {
  search?: string;
  unseen?: string;
}): SearchObject | null {
  const text = query.search?.trim();
  const unseen = query.unseen === 'true';
  if (!text && !unseen) return null;
  return {
    ...(unseen ? { seen: false } : {}),
    ...(text
      ? {
          or: [{ from: text }, { to: text }, { subject: text }, { body: text }],
        }
      : {}),
  };
}

/** Ящики админки: папки, письма, действия с ними и оповещение о новых. */
@Injectable()
export class MailboxService {
  private readonly logger = new Logger(MailboxService.name);
  private checking = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly imap: ImapService,
    private readonly telegram: TelegramService,
  ) {}

  // ─── ящики ───────────────────────────────────────────────────────────────

  async list() {
    await this.ensureSiteMailbox();
    const rows = await this.prisma.mailbox.findMany({
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((row) => this.publicMailbox(row));
  }

  async create(dto: CreateMailboxDto) {
    if (
      await this.prisma.mailbox.findUnique({ where: { address: dto.address } })
    )
      throw new ConflictException('Этот ящик уже добавлен');
    await this.imap.verify(dto);
    const row = await this.prisma.mailbox.create({
      data: {
        address: dto.address,
        name: dto.name?.trim() ?? '',
        passwordEnc: encryptPassword(dto.password),
      },
    });
    return this.publicMailbox(row);
  }

  async update(id: string, dto: UpdateMailboxDto) {
    const row = await this.get(id);
    if (dto.password) {
      if (!row.passwordEnc)
        throw new BadRequestException(
          'Пароль ящика сайта задаётся на сервере (SMTP_PASSWORD)',
        );
      await this.imap.verify({ address: row.address, password: dto.password });
    }
    const updated = await this.prisma.mailbox.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        signature: dto.signature,
        ...(dto.password
          ? { passwordEnc: encryptPassword(dto.password), lastError: null }
          : {}),
      },
    });
    return this.publicMailbox(updated);
  }

  async remove(id: string) {
    const row = await this.get(id);
    if (!row.passwordEnc)
      throw new BadRequestException('Ящик сайта убрать нельзя');
    await this.prisma.mailbox.delete({ where: { id } });
    return { ok: true };
  }

  async get(id: string): Promise<Mailbox> {
    const row = await this.prisma.mailbox.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Ящик не найден');
    return row;
  }

  /** Ящик, с которого пишет сайт, появляется сам. */
  private async ensureSiteMailbox() {
    const address = process.env.SMTP_USER?.trim().toLowerCase();
    if (!address || !process.env.SMTP_PASSWORD) return;
    await this.prisma.mailbox.createMany({
      data: [{ address, name: 'gost.by' }],
      skipDuplicates: true,
    });
  }

  private publicMailbox(row: Mailbox) {
    return {
      id: row.id,
      address: row.address,
      name: row.name,
      signature: row.signature,
      unseen: row.unseen,
      checkedAt: row.checkedAt,
      lastError: row.lastError,
      isSite: !row.passwordEnc,
    };
  }

  // ─── письма ──────────────────────────────────────────────────────────────

  async folders(id: string) {
    const mailbox = await this.get(id);
    const list = await this.imap.run(mailbox, (client) =>
      client.list({ statusQuery: { messages: true, unseen: true } }),
    );
    const inbox = list.find((folder) => folder.specialUse === '\\Inbox');
    if (inbox?.status?.unseen !== undefined)
      await this.prisma.mailbox.update({
        where: { id },
        data: {
          unseen: inbox.status.unseen,
          checkedAt: new Date(),
          lastError: null,
        },
      });
    return list
      .filter((folder) => !folder.flags.has('\\Noselect'))
      .map((folder) => ({
        path: folder.path,
        name: folder.name,
        use: folder.specialUse?.slice(1).toLowerCase() ?? null,
        messages: folder.status?.messages ?? 0,
        unseen: folder.status?.unseen ?? 0,
      }));
  }

  async messages(id: string, query: MessagesQueryDto) {
    const mailbox = await this.get(id);
    const { page = 1, limit = 25 } = query;
    const fields = {
      uid: true,
      envelope: true,
      flags: true,
      internalDate: true,
      bodyStructure: true,
    };
    return this.imap.inFolder(mailbox, query.folder, async (client) => {
      const search = searchQuery(query);
      let total: number;
      let rows: FetchMessageObject[] = [];
      if (search) {
        const uids = (await client.search(search, { uid: true })) || [];
        total = uids.length;
        const slice = [...uids]
          .sort((a, b) => b - a)
          .slice((page - 1) * limit, page * limit);
        if (slice.length)
          rows = await client.fetchAll(slice, fields, { uid: true });
      } else {
        total = client.mailbox ? client.mailbox.exists : 0;
        const last = total - (page - 1) * limit;
        if (last > 0)
          rows = await client.fetchAll(
            `${Math.max(1, last - limit + 1)}:${last}`,
            fields,
          );
      }
      return {
        data: rows.sort((a, b) => b.uid - a.uid).map(summary),
        pagination: {
          page,
          limit,
          total,
          pages: Math.max(1, Math.ceil(total / limit)),
        },
      };
    });
  }

  /** Письмо целиком; открытое становится прочитанным. */
  async message(id: string, folder: string, uid: number) {
    const mailbox = await this.get(id);
    return this.imap.inFolder(mailbox, folder, async (client) => {
      const message = await client.fetchOne(
        String(uid),
        {
          uid: true,
          envelope: true,
          flags: true,
          internalDate: true,
          bodyStructure: true,
          headers: ['references'],
        },
        { uid: true },
      );
      if (!message || !message.bodyStructure)
        throw new NotFoundException('Письма здесь уже нет');
      const parts = mailParts(message.bodyStructure);
      const text = parts.text
        ? (await this.part(client, uid, parts.text)).toString('utf8')
        : '';
      let html = '';
      const shownInline = new Set<string>();
      if (parts.html) {
        const raw = (await this.part(client, uid, parts.html)).toString('utf8');
        const images = new Map<string, string>();
        let budget = MAX_INLINE_IMAGES_BYTES;
        for (const item of parts.attachments) {
          if (!item.cid || !/^image\/(?:png|jpe?g|gif|webp)$/.test(item.type))
            continue;
          if (!raw.includes(item.cid) || item.size > budget) continue;
          budget -= item.size;
          const data = await this.part(client, uid, item.part);
          images.set(
            item.cid,
            `data:${item.type};base64,${data.toString('base64')}`,
          );
          shownInline.add(item.part);
        }
        html = cleanMailHtml(raw, images);
      }
      if (!message.flags?.has('\\Seen'))
        await client.messageFlagsAdd([uid], ['\\Seen'], { uid: true });
      return {
        ...summary(message),
        seen: true,
        cc: person(message.envelope?.cc),
        replyTo: person(message.envelope?.replyTo),
        messageId: message.envelope?.messageId ?? null,
        references: (message.headers?.toString('utf8') ?? '')
          .replace(/^references:/i, '')
          .replace(/\s+/g, ' ')
          .trim(),
        html,
        text,
        files: parts.attachments.filter((item) => !shownInline.has(item.part)),
      };
    });
  }

  /** Одно вложение. Номер части сверяется со структурой письма. */
  async file(id: string, folder: string, uid: number, part: string) {
    const [file] = await this.files(id, folder, uid, part);
    if (!file) throw new NotFoundException('Вложение не найдено');
    return file;
  }

  /** Вложения письма (или одно) вместе с содержимым. */
  async files(
    id: string,
    folder: string,
    uid: number,
    only?: string,
    maxBytes = 30 * 1024 * 1024,
  ) {
    const mailbox = await this.get(id);
    return this.imap.inFolder(mailbox, folder, async (client) => {
      const message = await client.fetchOne(
        String(uid),
        { bodyStructure: true },
        { uid: true },
      );
      if (!message || !message.bodyStructure)
        throw new NotFoundException('Письма здесь уже нет');
      const wanted = mailParts(message.bodyStructure).attachments.filter(
        (item) => !only || item.part === only,
      );
      // Размер в структуре — до раскодирования, то есть с запасом.
      if (wanted.reduce((sum, item) => sum + item.size, 0) > maxBytes * 1.4)
        throw new BadRequestException('Вложения слишком большие');
      const files: Array<{ name: string; type: string; content: Buffer }> = [];
      for (const item of wanted)
        files.push({
          name: item.name,
          type: item.type,
          content: await this.part(client, uid, item.part, null),
        });
      return files;
    });
  }

  async act(id: string, dto: MessageActionDto) {
    const mailbox = await this.get(id);
    const flags = {
      seen: ['\\Seen', true],
      unseen: ['\\Seen', false],
      flag: ['\\Flagged', true],
      unflag: ['\\Flagged', false],
    } as const;
    const { action, uids, folder } = dto;
    if (action === 'move' && !dto.target)
      throw new BadRequestException('Не указана папка');
    await this.imap.run(mailbox, async (client) => {
      const target =
        action === 'move'
          ? dto.target!
          : action === 'delete' || action === 'junk'
            ? await specialFolder(
                client,
                action === 'delete' ? '\\Trash' : '\\Junk',
              )
            : null;
      if (action === 'junk' && !target)
        throw new BadRequestException('В ящике нет папки «Спам»');
      const lock = await client.getMailboxLock(folder);
      try {
        if (action in flags) {
          const [flag, on] = flags[action as keyof typeof flags];
          await (on
            ? client.messageFlagsAdd(uids, [flag], { uid: true })
            : client.messageFlagsRemove(uids, [flag], { uid: true }));
        } else if (target && target !== folder) {
          await client.messageMove(uids, target, { uid: true });
        } else if (action === 'delete') {
          // Уже в корзине (или корзины нет) — насовсем; экран переспрашивает.
          await client.messageDelete(uids, { uid: true });
        }
      } finally {
        lock.release();
      }
    });
    return { ok: true };
  }

  private async part(
    client: ImapFlow,
    uid: number,
    part: string,
    maxBytes: number | null = MAX_TEXT_BYTES,
  ): Promise<Buffer> {
    const { content } = await client.download(String(uid), part, {
      uid: true,
      ...(maxBytes ? { maxBytes } : { decodeText: false }),
    });
    return content ? buffer(content) : Buffer.alloc(0);
  }

  // ─── новые письма ────────────────────────────────────────────────────────

  /** Только в воркере: счётчик непрочитанных и сообщение в Telegram. */
  @Interval(120_000)
  async checkNew(): Promise<void> {
    if (this.checking || !this.imap.host) return;
    this.checking = true;
    try {
      await this.ensureSiteMailbox();
      for (const mailbox of await this.prisma.mailbox.findMany())
        await this.checkMailbox(mailbox).catch((error) =>
          this.prisma.mailbox.updateMany({
            where: { id: mailbox.id },
            data: {
              lastError: mailErrorText(error).slice(0, 500),
              checkedAt: new Date(),
            },
          }),
        );
    } catch (error) {
      this.logger.error(`Mailbox check failed: ${String(error)}`);
    } finally {
      this.checking = false;
    }
  }

  private async checkMailbox(mailbox: Mailbox) {
    const { status, fresh } = await this.imap.inFolder(
      mailbox,
      'INBOX',
      async (client) => {
        const status = await client.status('INBOX', {
          unseen: true,
          uidNext: true,
          uidValidity: true,
        });
        if (!status) throw new Error('Сервер не ответил о папке INBOX');
        const known =
          mailbox.lastUid !== null &&
          mailbox.uidValidity === String(status.uidValidity);
        const fresh =
          known && (status.uidNext ?? 1) - 1 > mailbox.lastUid!
            ? await client.fetchAll(
                `${mailbox.lastUid! + 1}:*`,
                { uid: true, envelope: true, flags: true },
                { uid: true },
              )
            : [];
        return { status, fresh };
      },
    );
    // Сначала отметка, потом сообщение: лучше промолчать, чем слать по кругу.
    await this.prisma.mailbox.update({
      where: { id: mailbox.id },
      data: {
        unseen: status.unseen ?? 0,
        lastUid: (status.uidNext ?? 1) - 1,
        uidValidity: String(status.uidValidity),
        checkedAt: new Date(),
        lastError: null,
      },
    });
    // Письма самого сайта (заказ, заявка) уже приходят в Telegram отдельно.
    const site = process.env.SMTP_USER?.trim().toLowerCase();
    const letters = fresh.filter(
      (message) =>
        message.uid > (mailbox.lastUid ?? 0) &&
        !message.flags?.has('\\Seen') &&
        message.envelope?.from?.[0]?.address?.toLowerCase() !== site,
    );
    if (!letters.length) return;
    const lines = letters.slice(0, NOTIFY_LETTERS).map(({ envelope }) => {
      const from = envelope?.from?.[0];
      const sender = [from?.name, from?.address].filter(Boolean).join(' · ');
      return `<b>${escapeHtml(sender || 'без отправителя')}</b>\n${escapeHtml((envelope?.subject || 'без темы').slice(0, 200))}`;
    });
    const rest = letters.length - NOTIFY_LETTERS;
    const origin = process.env.PUBLIC_ORIGIN?.replace(/\/$/, '');
    await this.telegram.notifyLead(
      [
        `📨 <b>Новая почта</b> — ${escapeHtml(mailbox.address)}`,
        ...lines,
        ...(rest > 0 ? [`и ещё ${rest}`] : []),
        ...(origin ? [`${origin}/admin/mail`] : []),
      ].join('\n\n'),
      `new mail ${mailbox.address}`,
    );
  }
}

/** Папка по назначению («Корзина», «Спам»), как её назвал сервер. */
export async function specialFolder(
  client: ImapFlow,
  use: string,
): Promise<string | null> {
  const list = await client.list();
  return list.find((folder) => folder.specialUse === use)?.path ?? null;
}
