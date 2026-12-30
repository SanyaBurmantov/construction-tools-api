import {
  UnprocessableEntityException,
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Cron, Interval } from '@nestjs/schedule';
import { OutgoingMailStatus, Prisma } from '@prisma/client';
import { createTransport } from 'nodemailer';
import MailComposer from 'nodemailer/lib/mail-composer';
import { SellerService } from '../b2b/seller.service';
import { TelegramService } from '../notifications/telegram.service';
import { PrismaService } from '../prisma/prisma.service';
import type {
  AttachFromDto,
  SaveMailDto,
  SaveTemplateDto,
} from './dto/mailbox.dto';
import { ImapService } from './imap.service';
import { buildMailHtml } from './mail-content';
import { MailboxService, specialFolder } from './mailbox.service';

/** Крупнее многие почтовые серверы не принимают. */
export const MAX_ATTACHMENTS_BYTES = 15 * 1024 * 1024;
const MAX_ATTACHMENTS = 20;
const SMTP_TIMEOUT_MS = 20_000;
const LEASE_MS = 5 * 60 * 1000;
const RETRY_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 6;
const KEEP_SENT_MS = 30 * 24 * 60 * 60 * 1000;

const EDITABLE: OutgoingMailStatus[] = ['DRAFT', 'FAILED'];

const WITH_FILES = {
  attachments: {
    select: { id: true, name: true, size: true },
    orderBy: { createdAt: 'asc' },
  },
} satisfies Prisma.OutgoingMailInclude;

/**
 * До сервера не дошли — письмо точно не ушло, и повтор безопасен. Обрыв после
 * начала передачи не повторяем: письмо могло уйти, а два одинаковых клиенту
 * хуже, чем вопрос менеджеру.
 */
export function neverReached(error: unknown): boolean {
  const { code, command } = error as { code?: string; command?: string };
  return (
    code === 'EDNS' ||
    ((code === 'ECONNECTION' || code === 'ETIMEDOUT' || code === 'ESOCKET') &&
      command === 'CONN')
  );
}

/** Черновики, отправка сразу и по времени, шаблоны. */
@Injectable()
export class OutgoingMailService {
  private readonly logger = new Logger(OutgoingMailService.name);
  private sweeping = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly mailboxes: MailboxService,
    private readonly imap: ImapService,
    private readonly seller: SellerService,
    private readonly telegram: TelegramService,
  ) {}

  /** Всё, что ещё не ушло. */
  list() {
    return this.prisma.outgoingMail.findMany({
      where: { status: { not: 'SENT' } },
      orderBy: [{ scheduledAt: 'asc' }, { updatedAt: 'desc' }],
      take: 200,
      include: WITH_FILES,
    });
  }

  async get(id: string) {
    const mail = await this.prisma.outgoingMail.findUnique({
      where: { id },
      include: WITH_FILES,
    });
    if (!mail) throw new NotFoundException('Письмо не найдено');
    return mail;
  }

  async create(dto: SaveMailDto) {
    await this.mailboxes.get(dto.mailboxId);
    return this.prisma.outgoingMail.create({
      data: { ...dto },
      include: WITH_FILES,
    });
  }

  async update(id: string, dto: SaveMailDto) {
    await this.mailboxes.get(dto.mailboxId);
    await this.change(id, EDITABLE, { ...dto, status: 'DRAFT' });
    return this.get(id);
  }

  async remove(id: string) {
    const { count } = await this.prisma.outgoingMail.deleteMany({
      where: { id, status: { not: 'SENDING' } },
    });
    if (!count) throw new ConflictException('Письмо уже отправляется');
    return { ok: true };
  }

  async attach(
    id: string,
    files: Array<{ name: string; type: string; content: Buffer }>,
  ) {
    const mail = await this.get(id);
    if (!EDITABLE.includes(mail.status))
      throw new ConflictException('Письмо уже не черновик');
    const total = [
      ...mail.attachments.map((file) => file.size),
      ...files.map((file) => file.content.length),
    ];
    if (total.length > MAX_ATTACHMENTS)
      throw new BadRequestException(`Не больше ${MAX_ATTACHMENTS} вложений`);
    if (total.reduce((sum, size) => sum + size, 0) > MAX_ATTACHMENTS_BYTES)
      throw new BadRequestException('Вложения вместе больше 15 МБ');
    for (const file of files)
      await this.prisma.outgoingAttachment.create({
        data: {
          mailId: id,
          name: file.name.slice(0, 200),
          contentType: file.type.slice(0, 100),
          size: file.content.length,
          content: file.content,
        },
      });
    return this.get(id);
  }

  /** Пересылка: вложения исходного письма переходят в черновик. */
  async attachFrom(id: string, dto: AttachFromDto) {
    const files = await this.mailboxes.files(
      dto.mailboxId,
      dto.folder,
      dto.uid,
      undefined,
      MAX_ATTACHMENTS_BYTES,
    );
    return this.attach(id, files);
  }

  async detach(id: string, attachmentId: string) {
    await this.prisma.outgoingAttachment.deleteMany({
      where: {
        id: attachmentId,
        mailId: id,
        mail: { status: { in: EDITABLE } },
      },
    });
    return this.get(id);
  }

  async schedule(id: string, at: Date) {
    if (at.getTime() < Date.now() + 30_000)
      throw new BadRequestException('Время отправки уже прошло');
    this.assertReady(await this.get(id));
    await this.change(id, EDITABLE, {
      status: 'SCHEDULED',
      scheduledAt: at,
      attempts: 0,
      lockedUntil: null,
      lastError: null,
    });
    return this.get(id);
  }

  async cancel(id: string) {
    await this.change(id, ['SCHEDULED'], {
      status: 'DRAFT',
      scheduledAt: null,
      lockedUntil: null,
    });
    return this.get(id);
  }

  async sendNow(id: string) {
    this.assertReady(await this.get(id));
    await this.claim(id, EDITABLE);
    const error = await this.deliver(id);
    if (error)
      throw new UnprocessableEntityException(`Письмо не ушло: ${error}`);
    return this.get(id);
  }

  // ─── фоновая отправка (воркер) ───────────────────────────────────────────

  @Interval(30_000)
  async sendDue(): Promise<void> {
    if (this.sweeping) return;
    this.sweeping = true;
    try {
      const now = new Date();
      await this.prisma.outgoingMail.updateMany({
        where: { status: 'SENDING', lockedUntil: { lt: now } },
        data: {
          status: 'FAILED',
          lockedUntil: null,
          lastError:
            'Сервер перезапустился во время отправки. Проверьте «Отправленные»: письмо могло уйти',
        },
      });
      const due = await this.prisma.outgoingMail.findMany({
        where: {
          status: 'SCHEDULED',
          scheduledAt: { lte: now },
          OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }],
        },
        orderBy: { scheduledAt: 'asc' },
        take: 20,
        select: { id: true },
      });
      for (const { id } of due) {
        const claimed = await this.claim(id, ['SCHEDULED']).catch(() => false);
        if (claimed) await this.deliver(id);
      }
    } catch (error) {
      this.logger.error(`Scheduled mail: ${String(error)}`);
    } finally {
      this.sweeping = false;
    }
  }

  @Cron('50 4 * * *')
  async purge(): Promise<void> {
    await this.prisma.outgoingMail.deleteMany({
      where: {
        status: 'SENT',
        sentAt: { lt: new Date(Date.now() - KEEP_SENT_MS) },
      },
    });
  }

  /** Отправляет взятое письмо. Возвращает причину, если не ушло. */
  private async deliver(id: string): Promise<string | null> {
    const mail = await this.prisma.outgoingMail.findUniqueOrThrow({
      where: { id },
      include: { mailbox: true, attachments: true },
    });
    let raw: Buffer;
    try {
      const { address, password } = this.imap.login(mail.mailbox);
      const composer = new MailComposer({
        from: { name: mail.mailbox.name || 'gost.by', address },
        to: mail.to,
        cc: mail.cc,
        subject: mail.subject,
        text: mail.body,
        html: buildMailHtml(mail, {
          siteUrl: process.env.PUBLIC_ORIGIN,
          seller: await this.seller.get(),
        }),
        inReplyTo: mail.inReplyTo ?? undefined,
        references: mail.references ?? undefined,
        attachments: mail.attachments.map((file) => ({
          filename: file.name,
          contentType: file.contentType,
          content: file.content,
        })),
      });
      raw = await composer.compile().build();
      const port = Number(process.env.SMTP_PORT) || 465;
      const transport = createTransport({
        host: process.env.SMTP_HOST,
        port,
        secure: process.env.SMTP_SECURE
          ? process.env.SMTP_SECURE === 'true'
          : port === 465,
        auth: { user: address, pass: password },
        connectionTimeout: SMTP_TIMEOUT_MS,
        greetingTimeout: SMTP_TIMEOUT_MS,
        socketTimeout: SMTP_TIMEOUT_MS,
      });
      await transport.sendMail({
        envelope: { from: address, to: [...mail.to, ...mail.cc] },
        raw,
      });
    } catch (error) {
      return this.failed(mail, error);
    }
    await this.prisma.outgoingMail.update({
      where: { id },
      data: {
        status: 'SENT',
        sentAt: new Date(),
        lockedUntil: null,
        lastError: null,
        // Письмо с вложениями лежит в «Отправленных» ящика.
        attachments: { deleteMany: {} },
      },
    });
    await this.imap
      .run(mail.mailbox, async (client) => {
        const sent = (await specialFolder(client, '\\Sent')) ?? 'Sent';
        await client.append(sent, raw, ['\\Seen']);
      })
      .catch((error) =>
        this.prisma.outgoingMail.update({
          where: { id },
          data: {
            lastError: `Ушло, но не сохранилось в «Отправленных»: ${String(error)}`,
          },
        }),
      );
    return null;
  }

  private async failed(
    mail: {
      id: string;
      attempts: number;
      scheduledAt: Date | null;
      subject: string;
      to: string[];
      mailbox: { address: string };
    },
    error: unknown,
  ): Promise<string> {
    const reason = (
      error instanceof Error ? error.message : String(error)
    ).slice(0, 500);
    const retry =
      mail.scheduledAt && mail.attempts < MAX_ATTEMPTS && neverReached(error);
    await this.prisma.outgoingMail.update({
      where: { id: mail.id },
      data: {
        status: retry ? 'SCHEDULED' : 'FAILED',
        lockedUntil: retry ? new Date(Date.now() + RETRY_MS) : null,
        lastError: reason,
      },
    });
    this.logger.warn(`${mail.mailbox.address}: ${reason}`);
    // Отправку по времени никто не ждёт у экрана — о неудаче надо сказать.
    if (mail.scheduledAt && !retry)
      await this.telegram.notifyMailProblem(
        mail.mailbox.address,
        `Отложенное письмо «${mail.subject}» для ${mail.to.join(', ')} не ушло: ${reason}`,
      );
    return reason;
  }

  /** Правка только из ожидаемого состояния: воркер мог забрать письмо. */
  private async change(
    id: string,
    from: OutgoingMailStatus[],
    data: Prisma.OutgoingMailUncheckedUpdateManyInput,
  ) {
    const { count } = await this.prisma.outgoingMail.updateMany({
      where: { id, status: { in: from } },
      data,
    });
    if (count) return;
    await this.get(id);
    throw new ConflictException('Письмо уже отправляется или отправлено');
  }

  private async claim(id: string, from: OutgoingMailStatus[]) {
    await this.change(id, from, {
      status: 'SENDING',
      lockedUntil: new Date(Date.now() + LEASE_MS),
      attempts: { increment: 1 },
      // Нажали «Отправить» — письмо больше не отложенное.
      ...(from.includes('SCHEDULED') ? {} : { scheduledAt: null, attempts: 1 }),
    });
    return true;
  }

  private assertReady(mail: { to: string[]; subject: string; body: string }) {
    if (!mail.to.length) throw new BadRequestException('Укажите получателя');
    if (!mail.subject.trim()) throw new BadRequestException('Укажите тему');
    if (!mail.body.trim())
      throw new BadRequestException('Напишите текст письма');
  }

  // ─── шаблоны ─────────────────────────────────────────────────────────────

  templates() {
    return this.prisma.mailTemplate.findMany({ orderBy: { name: 'asc' } });
  }

  createTemplate(dto: SaveTemplateDto) {
    return this.prisma.mailTemplate.create({ data: { ...dto } });
  }

  async updateTemplate(id: string, dto: SaveTemplateDto) {
    const { count } = await this.prisma.mailTemplate.updateMany({
      where: { id },
      data: { ...dto },
    });
    if (!count) throw new NotFoundException('Шаблон не найден');
    return { ok: true };
  }

  async removeTemplate(id: string) {
    await this.prisma.mailTemplate.deleteMany({ where: { id } });
    return { ok: true };
  }
}
