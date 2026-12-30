import { tr } from '../../i18n/index.js';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class RemoveStudyPlanCourseDto {
  @IsString()
  @IsNotEmpty({ message: () => tr('academic:aRemovalReasonIsRequired') })
  @MaxLength(500)
  reason!: string;
}
