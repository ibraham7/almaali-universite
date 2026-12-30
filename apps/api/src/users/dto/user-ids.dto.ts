import { tr } from '../../i18n/index.js';
import { ArrayMaxSize, ArrayNotEmpty, IsArray, IsString } from 'class-validator';

export class UserIdsDto {
  @IsArray() @ArrayNotEmpty() @ArrayMaxSize(100, { message: () => tr('system:choose100AccountsAtMostAtA') }) @IsString({ each: true })
  ids!: string[];
}
