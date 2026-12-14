import { IsIn, IsInt, IsNotEmpty, IsString, MaxLength, Min } from 'class-validator';
import type { BucketAccess, CreateBucketInput } from '@nexora/types';

export class CreateBucketDto implements CreateBucketInput {
  @IsString()
  @IsNotEmpty()
  @MaxLength(63)
  name!: string;

  @IsIn(['public', 'private'])
  access!: BucketAccess;
}

export class SaveObjectDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsInt()
  @Min(0)
  size!: number;

  @IsString()
  type!: string;

  @IsString()
  @IsNotEmpty()
  utKey!: string;

  @IsString()
  url!: string;
}
