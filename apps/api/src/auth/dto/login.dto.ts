import {
  IsNotEmpty,
  IsString,
  MaxLength,
  MinLength,
  IsOptional,
  IsIn,
} from 'class-validator';

export class LoginDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  username!: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(1)
  @MaxLength(255)
  password!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  device_token?: string;

  // البوابة التي جاء منها الطلب: يرفض الخادم الحساب إن لم يطابق نوعه (طالب/موظف). اختياري للتوافق مع عملاء آخرين.
  @IsOptional()
  @IsIn(['student', 'staff'])
  portal?: 'student' | 'staff';
}
