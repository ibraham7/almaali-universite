import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class MfaTokenDto {
  @IsString() @IsNotEmpty() @MaxLength(2000)
  mfa_token!: string;
}

export class MfaTokenCodeDto extends MfaTokenDto {
  @IsString() @IsNotEmpty() @MaxLength(32)
  code!: string;
}

export class MfaCodeDto {
  @IsString() @IsNotEmpty() @MaxLength(32)
  code!: string;
}

export class MfaPasswordCodeDto extends MfaCodeDto {
  @IsString() @IsNotEmpty() @MaxLength(255)
  password!: string;
}
