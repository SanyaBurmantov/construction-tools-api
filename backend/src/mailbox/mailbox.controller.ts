import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AdminGuard } from '../admin/admin.guard';
import {
  AttachFromDto,
  CreateMailboxDto,
  FolderQueryDto,
  MessageActionDto,
  MessagesQueryDto,
  SaveMailDto,
  SaveTemplateDto,
  ScheduleMailDto,
  UpdateMailboxDto,
} from './dto/mailbox.dto';
import { MailboxService } from './mailbox.service';
import { MAX_ATTACHMENTS_BYTES, OutgoingMailService } from './outgoing.service';

type UploadedAttachment = {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
};

/** Переписка с клиентами — только ADMIN, без `@SeoAccess()`. */
@Controller('admin/mail')
@UseGuards(AdminGuard)
export class MailboxController {
  constructor(
    private readonly mailboxes: MailboxService,
    private readonly outgoing: OutgoingMailService,
  ) {}

  @Get('boxes')
  boxes() {
    return this.mailboxes.list();
  }

  @Post('boxes')
  addBox(@Body() dto: CreateMailboxDto) {
    return this.mailboxes.create(dto);
  }

  @Patch('boxes/:id')
  updateBox(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMailboxDto,
  ) {
    return this.mailboxes.update(id, dto);
  }

  @Delete('boxes/:id')
  removeBox(@Param('id', ParseUUIDPipe) id: string) {
    return this.mailboxes.remove(id);
  }

  @Get('boxes/:id/folders')
  folders(@Param('id', ParseUUIDPipe) id: string) {
    return this.mailboxes.folders(id);
  }

  @Get('boxes/:id/messages')
  messages(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: MessagesQueryDto,
  ) {
    return this.mailboxes.messages(id, query);
  }

  @Post('boxes/:id/messages/actions')
  act(@Param('id', ParseUUIDPipe) id: string, @Body() dto: MessageActionDto) {
    return this.mailboxes.act(id, dto);
  }

  @Get('boxes/:id/messages/:uid')
  message(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('uid', ParseIntPipe) uid: number,
    @Query() query: FolderQueryDto,
  ) {
    return this.mailboxes.message(id, query.folder, uid);
  }

  /** Всегда скачиванием: чужой HTML не должен открыться на нашем адресе. */
  @Get('boxes/:id/messages/:uid/files/:part')
  async file(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('uid', ParseIntPipe) uid: number,
    @Param('part') part: string,
    @Query() query: FolderQueryDto,
  ) {
    const file = await this.mailboxes.file(id, query.folder, uid, part);
    return new StreamableFile(file.content, {
      type: 'application/octet-stream',
      disposition: `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      length: file.content.length,
    });
  }

  @Get('outgoing')
  outgoingList() {
    return this.outgoing.list();
  }

  @Get('outgoing/:id')
  outgoingOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.outgoing.get(id);
  }

  @Post('outgoing')
  createMail(@Body() dto: SaveMailDto) {
    return this.outgoing.create(dto);
  }

  @Put('outgoing/:id')
  updateMail(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SaveMailDto) {
    return this.outgoing.update(id, dto);
  }

  @Delete('outgoing/:id')
  removeMail(@Param('id', ParseUUIDPipe) id: string) {
    return this.outgoing.remove(id);
  }

  @Post('outgoing/:id/attachments')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_ATTACHMENTS_BYTES, files: 1 },
    }),
  )
  attach(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: UploadedAttachment | undefined,
  ) {
    if (!file?.buffer) throw new BadRequestException('Файл не передан');
    return this.outgoing.attach(id, [
      {
        // multer читает имя файла как latin1.
        name: Buffer.from(file.originalname, 'latin1').toString('utf8'),
        type: file.mimetype,
        content: file.buffer,
      },
    ]);
  }

  @Post('outgoing/:id/attachments/from-message')
  attachFrom(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AttachFromDto,
  ) {
    return this.outgoing.attachFrom(id, dto);
  }

  @Delete('outgoing/:id/attachments/:attachmentId')
  detach(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
  ) {
    return this.outgoing.detach(id, attachmentId);
  }

  @Post('outgoing/:id/send')
  send(@Param('id', ParseUUIDPipe) id: string) {
    return this.outgoing.sendNow(id);
  }

  @Post('outgoing/:id/schedule')
  schedule(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ScheduleMailDto,
  ) {
    return this.outgoing.schedule(id, dto.at);
  }

  @Post('outgoing/:id/cancel')
  cancel(@Param('id', ParseUUIDPipe) id: string) {
    return this.outgoing.cancel(id);
  }

  @Get('templates')
  templates() {
    return this.outgoing.templates();
  }

  @Post('templates')
  createTemplate(@Body() dto: SaveTemplateDto) {
    return this.outgoing.createTemplate(dto);
  }

  @Put('templates/:id')
  updateTemplate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveTemplateDto,
  ) {
    return this.outgoing.updateTemplate(id, dto);
  }

  @Delete('templates/:id')
  removeTemplate(@Param('id', ParseUUIDPipe) id: string) {
    return this.outgoing.removeTemplate(id);
  }
}
