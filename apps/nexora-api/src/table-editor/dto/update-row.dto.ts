import { IsNotEmpty, IsObject, IsString } from 'class-validator';

export class UpdateRowDto {
  @IsString()
  @IsNotEmpty()
  pkColumn!: string;

  @IsObject()
  updates!: Record<string, unknown>;
}
