import { Module } from '@nestjs/common';
import { B2bModule } from '../b2b/b2b.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ImapService } from './imap.service';
import { MailboxController } from './mailbox.controller';
import { MailboxService } from './mailbox.service';
import { OutgoingMailService } from './outgoing.service';

/** Почтовые ящики в админке (`/admin/mail`). */
@Module({
  imports: [NotificationsModule, B2bModule],
  controllers: [MailboxController],
  providers: [ImapService, MailboxService, OutgoingMailService],
})
export class MailboxModule {}
