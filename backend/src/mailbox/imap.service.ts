import {
  UnprocessableEntityException,
  Injectable,
  Logger,
  OnModuleDestroy,
} from '@nestjs/common';
import type { Mailbox } from '@prisma/client';
import { ImapFlow } from 'imapflow';
import { decryptPassword } from './mailbox-crypto';

const TIMEOUT_MS = 20_000;
/** Открытое соединение ждёт следующего клика; закрытая вкладка его не держит. */
const IDLE_CLOSE_MS = 60_000;

export type MailboxLogin = { address: string; password: string };

type Connection = {
  client: ImapFlow;
  password: string;
  timer?: NodeJS.Timeout;
};

/** Понятная причина вместо «Command failed». */
export function mailErrorText(error: unknown): string {
  const e = error as {
    message?: string;
    responseText?: string;
    authenticationFailed?: boolean;
  };
  if (e?.authenticationFailed) return 'Сервер почты не принял адрес или пароль';
  return e?.responseText || e?.message || String(error);
}

/** Соединения с почтовым сервером: одно на ящик, закрывается без дела. */
@Injectable()
export class ImapService implements OnModuleDestroy {
  private readonly logger = new Logger(ImapService.name);
  private readonly open = new Map<string, Promise<Connection>>();

  /** Почта у того же хостера, что и SMTP сайта. */
  get host() {
    return process.env.IMAP_HOST?.trim() || process.env.SMTP_HOST?.trim() || '';
  }

  login(mailbox: Pick<Mailbox, 'address' | 'passwordEnc'>): MailboxLogin {
    const password = mailbox.passwordEnc
      ? decryptPassword(mailbox.passwordEnc)
      : process.env.SMTP_PASSWORD;
    if (!password)
      throw new UnprocessableEntityException(
        'Пароль ящика не читается — введите его заново в настройках ящика',
      );
    return { address: mailbox.address, password };
  }

  /** Проверка адреса и пароля до сохранения ящика. */
  async verify(login: MailboxLogin): Promise<void> {
    const client = await this.connect(login).catch((error) => {
      throw new UnprocessableEntityException(mailErrorText(error));
    });
    await client.logout().catch(() => client.close());
  }

  /** Работа с ящиком; ошибка почты — 422 с её причиной: сбой чужого сервера не наша 5xx, в тревоги он не идёт. */
  async run<T>(
    mailbox: Pick<Mailbox, 'id' | 'address' | 'passwordEnc'>,
    work: (client: ImapFlow) => Promise<T>,
  ): Promise<T> {
    const login = this.login(mailbox);
    try {
      const connection = await this.connection(mailbox.id, login);
      clearTimeout(connection.timer);
      try {
        return await work(connection.client);
      } finally {
        clearTimeout(connection.timer);
        connection.timer = setTimeout(
          () => this.drop(mailbox.id, connection),
          IDLE_CLOSE_MS,
        );
        connection.timer.unref();
      }
    } catch (error) {
      if (error instanceof Error && 'getStatus' in error) throw error;
      this.logger.warn(`${mailbox.address}: ${mailErrorText(error)}`);
      throw new UnprocessableEntityException(`Почта: ${mailErrorText(error)}`);
    }
  }

  /** То же внутри одной папки. */
  inFolder<T>(
    mailbox: Pick<Mailbox, 'id' | 'address' | 'passwordEnc'>,
    folder: string,
    work: (client: ImapFlow) => Promise<T>,
  ): Promise<T> {
    return this.run(mailbox, async (client) => {
      const lock = await client.getMailboxLock(folder);
      try {
        return await work(client);
      } finally {
        lock.release();
      }
    });
  }

  async onModuleDestroy() {
    const all = [...this.open.values()];
    this.open.clear();
    for (const pending of all)
      await pending.then(({ client }) => client.close()).catch(() => undefined);
  }

  private async connection(
    id: string,
    login: MailboxLogin,
  ): Promise<Connection> {
    const current = this.open.get(id);
    if (current) {
      const connection = await current.catch(() => null);
      if (connection?.client.usable && connection.password === login.password)
        return connection;
      if (connection) this.drop(id, connection);
      else if (this.open.get(id) === current) this.open.delete(id);
      // Пока ждали, соединение мог открыть соседний запрос.
      if (this.open.has(id)) return this.connection(id, login);
    }
    const next = this.connect(login).then((client) => ({
      client,
      password: login.password,
    }));
    this.open.set(id, next);
    next.catch(() => {
      if (this.open.get(id) === next) this.open.delete(id);
    });
    return next;
  }

  private drop(id: string, connection: Connection) {
    clearTimeout(connection.timer);
    this.open.delete(id);
    connection.client.close();
  }

  private async connect(login: MailboxLogin): Promise<ImapFlow> {
    if (!this.host)
      throw new UnprocessableEntityException(
        'Не задан почтовый сервер (IMAP_HOST)',
      );
    const port = Number(process.env.IMAP_PORT) || 993;
    const client = new ImapFlow({
      host: this.host,
      port,
      secure: port === 993,
      auth: { user: login.address, pass: login.password },
      logger: false,
      connectionTimeout: TIMEOUT_MS,
      greetingTimeout: TIMEOUT_MS,
      socketTimeout: 2 * IDLE_CLOSE_MS,
    });
    // Без слушателя обрыв соединения уронил бы процесс.
    client.on('error', (error: unknown) =>
      this.logger.warn(`${login.address}: ${mailErrorText(error)}`),
    );
    await client.connect();
    return client;
  }
}
