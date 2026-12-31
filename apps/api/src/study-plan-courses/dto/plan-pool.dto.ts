import { ArrayMaxSize, ArrayMinSize, IsArray, IsEnum, IsOptional, IsUUID } from 'class-validator';

import { CourseRequirement, CurriculumCategory } from '../../generated/prisma/enums.js';

// إضافة مقررات إلى الخطة قبل توزيعها على الفصول.
export class AddPlanCoursesDto {
  @IsUUID()
  studyPlanId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true })
  courseIds!: string[];

  @IsOptional()
  @IsEnum(CurriculumCategory)
  category?: CurriculumCategory;

  // الفارغ = طبيعة المقرر كما هي في سجل المقررات.
  @IsOptional()
  @IsEnum(CourseRequirement)
  requirement?: CourseRequirement;
}

// توزيع مقررات على فصل، أو إعادتها إلى غير الموزَّع عندما يكون الفصل فارغاً.
export class PlacePlanCoursesDto {
  @IsUUID()
  studyPlanId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true })
  planCourseIds!: string[];

  @IsOptional()
  @IsUUID()
  semesterId?: string | null;
}
