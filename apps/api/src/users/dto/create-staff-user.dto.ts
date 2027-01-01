import { tr } from '../../i18n/index.js';
import { IsIn, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { STAFF_ACCOUNT_TYPES, type AccountType } from '../../access-control/account-types.js';

export class CreateStaffUserDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  displayName!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(40)
  @Matches(/^[a-zA-Z0-9._-]+$/, { message: () => tr('system:theUsernameMayContainOnlyLatinLetters') })
  username!: string;

  @IsString()
  @MinLength(12)
  @MaxLength(128)
  password!: string;

  // نوع الحساب الأساسي فقط؛ الدور الوظيفي (مسجّل، مشرف، مالية...) يُسند بعد الإنشاء.
  @IsIn(STAFF_ACCOUNT_TYPES, { message: () => tr('system:chooseAValidAccountType') })
  roleCode!: AccountType;
}
