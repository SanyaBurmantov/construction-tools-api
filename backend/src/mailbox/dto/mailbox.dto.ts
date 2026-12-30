import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDate,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/** Письмо людям, а не рассылка: больше адресов форма не примет. */
export const MAX_RECIPIENTS = 20;
const TOO_MANY = `Не больше ${MAX_RECIPIENTS} адресов в письме`;

export const MESSAGE_ACTIONS = [
  'seen',
  'unseen',
  'flag',
  'unflag',
  'delete',
  'junk',
  'move',
] as const;
export type MessageAction = (typeof MESSAGE_ACTIONS)[number];

export class CreateMailboxDto {
  @IsEmail({}, { message: 'Неверный адрес ящика' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  address: string;

  @IsString()
  @Length(1, 200)
  password: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;
}

export class UpdateMailboxDto {
  @IsOptional()
  @IsString()
  @Length(1, 200)
  password?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  signature?: string;
}

export class FolderQueryDto {
  @IsString()
  @Length(1, 300)
  folder: string;
}

export class MessagesQueryDto extends FolderQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10_000)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  @IsOptional()
  @IsIn(['true', 'false'])
  unseen?: string;
}

export class MessageActionDto extends FolderQueryDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @IsInt({ each: true })
  uids: number[];

  @IsIn(MESSAGE_ACTIONS)
  action: MessageAction;

  /** Папка для `move`. */
  @IsOptional()
  @IsString()
  @Length(1, 300)
  target?: string;
}

export class SaveMailDto {
  @IsUUID()
  mailboxId: string;

  @IsArray()
  @ArrayMaxSize(MAX_RECIPIENTS, { message: TOO_MANY })
  @IsEmail({}, { each: true, message: 'В «Кому» есть неверный адрес' })
  to: string[];

  @IsArray()
  @ArrayMaxSize(MAX_RECIPIENTS, { message: TOO_MANY })
  @IsEmail({}, { each: true, message: 'В «Копии» есть неверный адрес' })
  cc: string[];

  @IsString()
  @MaxLength(300)
  subject: string;

  @IsString()
  @MaxLength(100_000)
  body: string;

  @IsBoolean()
  branded: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  inReplyTo?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  references?: string;
}

export class ScheduleMailDto {
  @Type(() => Date)
  @IsDate()
  at: Date;
}

export class AttachFromDto extends FolderQueryDto {
  @IsUUID()
  mailboxId: string;

  @IsInt()
  @Min(1)
  uid: number;
}

export class SaveTemplateDto {
  @IsString()
  @Length(1, 100)
  name: string;

  @IsString()
  @MaxLength(300)
  subject: string;

  @IsString()
  @MaxLength(20_000)
  body: string;
}
