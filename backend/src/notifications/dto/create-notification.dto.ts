import { IsIn, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

/** The notification types the UI knows how to render. */
export const NOTIFICATION_TYPES = ['info', 'success', 'warning', 'emergency'] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

/** A link is the id of the module the notification opens (e.g. "pharmacy"), not a URL. */
const MODULE_LINK = /^[a-z][a-z0-9-]{0,49}$/;
const MODULE_LINK_MESSAGE = 'link must be a module id such as "pharmacy" (lowercase letters, digits, dashes)';

export class CreateNotificationDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  message: string;

  @IsOptional()
  @IsIn(NOTIFICATION_TYPES as unknown as string[], {
    message: `type must be one of: ${NOTIFICATION_TYPES.join(', ')}`,
  })
  type?: string;

  @IsString()
  @IsOptional()
  userId?: string;

  @IsString()
  @IsOptional()
  recipientUserId?: string;

  @IsString()
  @IsOptional()
  @Matches(MODULE_LINK, { message: MODULE_LINK_MESSAGE })
  link?: string;

  @IsString()
  @IsOptional()
  @Matches(MODULE_LINK, { message: MODULE_LINK_MESSAGE })
  linkModule?: string;

  @IsString()
  @IsOptional()
  hospitalId?: string;
}
