import { IsEmail } from 'class-validator';
import type { MagicLinkInput } from '@nexora/types';

export class MagicLinkDto implements MagicLinkInput {
  @IsEmail()
  email!: string;
}