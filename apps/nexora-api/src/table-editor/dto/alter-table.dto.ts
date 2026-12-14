import { IsIn, IsOptional, IsString } from 'class-validator';
import { COLUMN_TYPES } from '@nexora/constants';
import type { ColumnType } from '@nexora/types';

export class AddColumnDto {
  @IsString()
  name!: string;

  @IsIn(COLUMN_TYPES)
  type!: ColumnType;

  @IsOptional()
  @IsString()
  defaultValue?: string;
}