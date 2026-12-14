import { IsOptional, IsString, IsUrl } from 'class-validator';

export class UpdateOAuthSettingsDto {
  @IsOptional()
  @IsUrl({ require_tld: false, require_protocol: true })
  siteUrl?: string;

  @IsOptional()
  @IsString()
  googleClientId?: string;

  @IsOptional()
  @IsString()
  googleClientSecret?: string;

  @IsOptional()
  @IsString()
  githubClientId?: string;

  @IsOptional()
  @IsString()
  githubClientSecret?: string;
}
