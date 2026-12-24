import { ArrayMaxSize, ArrayNotEmpty, IsArray, IsString } from 'class-validator';

export class UserIdsDto {
  @IsArray() @ArrayNotEmpty() @ArrayMaxSize(100, { message: 'اختر 100 حساب كحد أقصى في المرة.' }) @IsString({ each: true })
  ids!: string[];
}
