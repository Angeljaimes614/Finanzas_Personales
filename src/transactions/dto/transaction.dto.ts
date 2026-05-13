import { Type } from 'class-transformer';
import { IsDateString, IsEnum, IsInt, IsNumber, IsOptional, IsPositive, IsString, IsUUID, MaxLength, Min } from 'class-validator';
import { MessageSource, TransactionKind } from '@prisma/client';

export class TransactionListDto {
  @IsOptional() @IsDateString() from?: string;
  @IsOptional() @IsDateString() to?: string;
  @IsOptional() @IsEnum(TransactionKind) kind?: TransactionKind;
  @IsOptional() @IsString() @MaxLength(40) category?: string;
  @IsOptional() @IsUUID() accountId?: string;
  @IsOptional() @IsUUID() groupId?: string;
  @IsOptional() @IsString() @MaxLength(80) merchant?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) limit?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) offset?: number;
}

export class CreateTransactionDto {
  @IsEnum(TransactionKind) kind!: TransactionKind;
  @IsNumber() @IsPositive() amount!: number;
  @IsOptional() @IsString() @MaxLength(8) currency?: string;
  @IsOptional() @IsString() @MaxLength(40) category?: string;
  @IsOptional() @IsString() @MaxLength(80) merchant?: string;
  @IsOptional() @IsString() @MaxLength(280) description?: string;
  @IsOptional() @IsDateString() occurredAt?: string;
  @IsOptional() @IsUUID() accountId?: string;
  @IsOptional() @IsUUID() categoryId?: string;
  @IsOptional() @IsUUID() groupId?: string;
}

export class UpdateTransactionDto {
  @IsOptional() @IsEnum(TransactionKind) kind?: TransactionKind;
  @IsOptional() @IsNumber() @IsPositive() amount?: number;
  @IsOptional() @IsString() @MaxLength(8) currency?: string;
  @IsOptional() @IsString() @MaxLength(40) category?: string;
  @IsOptional() @IsString() @MaxLength(80) merchant?: string;
  @IsOptional() @IsString() @MaxLength(280) description?: string;
  @IsOptional() @IsDateString() occurredAt?: string;
  @IsOptional() @IsUUID() accountId?: string;
  @IsOptional() @IsUUID() categoryId?: string;
}
