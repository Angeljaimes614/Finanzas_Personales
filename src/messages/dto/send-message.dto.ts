import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class SendMessageDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  text?: string;

  @IsOptional()
  @IsUUID()
  userId?: string;

  /** Si el mensaje pertenece a un grupo familiar/compartido, su id */
  @IsOptional()
  @IsUUID()
  groupId?: string;
}
